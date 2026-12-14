// Déploie la version de package.json sur un serveur (le NAS ou le VPS), par SSH :
//   1. construit l'image, sur le PC (comme pnpm docker:image) puis l'envoie compressée au Docker du serveur,
//      ou directement sur le serveur à partir du dernier commit (réglage « build »: "remote") ;
//   2. demande de confirmer que le site est fermé pour la mise à jour (Statistiques → En direct) ;
//   3. recrée seulement le conteneur du site (la base continue de tourner), qui applique les migrations au démarrage ;
//   4. attend qu'il soit « healthy », puis supprime les vieilles images (garde la version précédente).
//
// Réglages dans deploy/<serveur>.json (voir deploy/nas.example.json, deploy/vps.example.json
// et la section Déploiement du README).
//
//   pnpm deploy:nas                     tout, avec confirmation avant le redémarrage
//   pnpm deploy:vps                     pareil pour le VPS
//   pnpm deploy:nas --yes               sans confirmation
//   pnpm deploy:nas --skip-build        renvoie l'image déjà construite (sur le PC, ou déjà sur le serveur)
//   pnpm deploy:nas --rollback 4.0.1    remet une version encore présente sur le serveur
import {execFileSync, spawn, spawnSync} from "node:child_process";
import {existsSync, readFileSync} from "node:fs";
import {createInterface} from "node:readline/promises";
import {createGzip} from "node:zlib";
import {buildImage, requireDocker, tags, version} from "./docker-build.mjs";

const target = process.argv[2];
if (!/^[a-z0-9-]+$/.test(target ?? "")) fail("Usage : node scripts/deploy.mjs <nas|vps> [--yes] [--skip-build] [--rollback 4.0.1]");
const script = `pnpm deploy:${target}`;

const configFile = new URL(`../deploy/${target}.json`, import.meta.url);
if (!existsSync(configFile)) {
    fail(`deploy/${target}.json introuvable : copie deploy/${target}.example.json en deploy/${target}.json et remplis-le.`);
}
const config = {
    name: target.toUpperCase(),
    project: "jokr",
    service: "app",
    docker: "/usr/local/bin/docker",
    build: "local",
    ...JSON.parse(readFileSync(configFile, "utf8")),
};
if (!config.host || !config.dir) fail(`deploy/${target}.json : « host » et « dir » sont obligatoires.`);
if (!["local", "remote"].includes(config.build)) fail(`deploy/${target}.json : « build » vaut "local" ou "remote".`);
const remoteBuild = config.build === "remote";
// Dossier du serveur où le code du dernier commit est déposé pour construire l'image
const buildDir = `${config.dir}/build`;

const args = process.argv.slice(3);
const yes = args.includes("--yes");
const skipBuild = args.includes("--skip-build");
const rollbackIndex = args.indexOf("--rollback");
const rollback = rollbackIndex >= 0 ? args[rollbackIndex + 1] : null;
if (rollbackIndex >= 0 && !/^\d+\.\d+\.\d+$/.test(rollback ?? "")) fail(`Usage : ${script} --rollback 4.0.1`);

const D = `sudo -n ${config.docker}`;
let compose = `${D} compose`;

function fail(message) {
    console.error(`\n✖ ${message}`);
    process.exit(1);
}

function step(message) {
    console.log(`\n▶ ${message}`);
}

/**
 * Lance une commande sur le serveur. Sans `capture`, la sortie s'affiche ; avec, elle est renvoyée.
 * L'entrée n'est jamais transmise (-n, stdin ignoré) : sous Windows, ssh partageant la console
 * restait bloqué après la fin de la commande distante (ex. après « Container … Started »).
 */
function ssh(command, {capture = false, check = true, timeout = 5 * 60 * 1000} = {}) {
    const result = spawnSync("ssh", ["-n", "-T", "-o", "BatchMode=yes", "-o", "ConnectTimeout=10", config.host, command], {
        stdio: capture ? ["ignore", "pipe", "pipe"] : ["ignore", "inherit", "inherit"],
        timeout,
        encoding: "utf8",
    });
    if (check && result.status !== 0) {
        const detail = capture ? `\n${(result.stderr || result.stdout || "").trim()}` : "";
        fail(`Commande refusée sur le ${config.name} : ${command}${detail}`);
    }
    return {ok: result.status === 0, out: (result.stdout ?? "").trim(), err: (result.stderr ?? "").trim()};
}

/** Vérifie SSH, sudo sans mot de passe pour docker, le dossier du projet, et choisit la commande compose. */
function checkServer() {
    step(`Connexion à ${config.host}`);
    const sshTest = ssh("true", {capture: true, check: false});
    if (!sshTest.ok) {
        fail(`Connexion SSH impossible (${sshTest.err || "pas de réponse"}).\n` +
            `  Vérifie que SSH est activé sur le ${config.name} et que ta clé y est installée (README, section Déploiement).`);
    }
    const dockerTest = ssh(`${D} version --format '{{.Server.Version}}'`, {capture: true, check: false});
    if (!dockerTest.ok) {
        fail(`Docker refusé sur le ${config.name} (${dockerTest.err}).\n` +
            `  Il faut autoriser « sudo ${config.docker} » sans mot de passe (README, section Déploiement).`);
    }
    if (!ssh(`${compose} version`, {capture: true, check: false}).ok) {
        const legacy = `sudo -n ${config.docker}-compose`;
        if (!ssh(`${legacy} version`, {capture: true, check: false}).ok) fail(`Ni « docker compose » ni « docker-compose » sur le ${config.name}.`);
        compose = legacy;
    }
    if (!ssh(`test -f '${config.dir}/docker-compose.yml'`, {capture: true, check: false}).ok) {
        fail(`Pas de docker-compose.yml dans ${config.dir} sur le ${config.name} : vérifie « dir » dans deploy/${target}.json.`);
    }
    console.log(`  Docker ${dockerTest.out} sur le ${config.name}, projet ${config.project} dans ${config.dir}`);
}

/**
 * Avertit des changements non commités. Construite sur le PC, l'image les contient ;
 * construite sur le serveur, elle ne prend que le dernier commit.
 */
async function checkGit() {
    const status = execFileSync("git", ["status", "--porcelain", "--untracked-files=no"], {encoding: "utf8"}).trim();
    if (!status || yes) return;
    const question = remoteBuild
        ? "Des fichiers modifiés ne sont pas commités : ils ne seront PAS dans l'image (seul le dernier commit part). Continuer ?"
        : "Des fichiers modifiés ne sont pas commités et seront dans l'image. Continuer ?";
    if (!(await confirm(question))) process.exit(0);
}

async function confirm(question) {
    const rl = createInterface({input: process.stdin, output: process.stdout});
    const answer = await rl.question(`\n? ${question} (o/N) `);
    rl.close();
    return /^(o|oui|y|yes)$/i.test(answer.trim());
}

/** docker save | gzip | ssh « docker load » : l'image arrive dans le Docker du serveur sans fichier intermédiaire. */
function sendImage() {
    step(`Envoi de jokr:${version} au ${config.name}`);
    return new Promise((resolve, reject) => {
        const save = spawn("docker", ["save", ...tags], {stdio: ["ignore", "pipe", "inherit"]});
        const load = spawn("ssh", ["-o", "BatchMode=yes", config.host, `${D} load`], {stdio: ["pipe", "inherit", "inherit"]});
        const gzip = createGzip({level: 1});
        let sent = 0;
        let shown = 0;
        gzip.on("data", chunk => {
            sent += chunk.length;
            if (sent - shown > 10 * 1024 * 1024) {
                shown = sent;
                process.stdout.write(`\r  ${Math.round(sent / 1024 / 1024)} Mo envoyés`);
            }
        });
        save.stdout.pipe(gzip).pipe(load.stdin);
        save.on("exit", code => code !== 0 && reject(new Error(`docker save a échoué (code ${code})`)));
        load.on("exit", code => {
            process.stdout.write("\n");
            return code === 0 ? resolve() : reject(new Error(`docker load a échoué sur le ${config.name} (code ${code})`));
        });
    }).catch(error => fail(error.message));
}

/** git archive HEAD | ssh tar : dépose le code du dernier commit dans buildDir, à la place de l'ancien. */
function sendSources() {
    const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], {encoding: "utf8"}).trim();
    step(`Envoi du code du commit ${commit} au ${config.name}`);
    ssh(`rm -rf '${buildDir}' && mkdir -p '${buildDir}'`);
    return new Promise((resolve, reject) => {
        const archive = spawn("git", ["archive", "--format=tar", "HEAD"], {stdio: ["ignore", "pipe", "inherit"]});
        const untar = spawn("ssh", ["-o", "BatchMode=yes", config.host, `tar -x -C '${buildDir}'`], {stdio: ["pipe", "inherit", "inherit"]});
        archive.stdout.pipe(untar.stdin);
        archive.on("exit", code => code !== 0 && reject(new Error(`git archive a échoué (code ${code})`)));
        untar.on("exit", code => code === 0 ? resolve() : reject(new Error(`tar a échoué sur le ${config.name} (code ${code})`)));
    }).catch(error => fail(error.message));
}

/** Construit l'image sur le serveur, depuis le code déposé par sendSources. */
function buildOnServer() {
    step(`Construction de l'image jokr:${version} sur le ${config.name}`);
    ssh(`cd '${buildDir}' && ${D} build ${tags.map(t => `-t ${t}`).join(" ")} .`, {timeout: 20 * 60 * 1000});
}

/** Recrée le conteneur du site avec jokr:latest, sans toucher à la base. */
function restartApp() {
    step("Redémarrage du site avec la nouvelle image");
    ssh(`cd '${config.dir}' && ${compose} -p ${config.project} up -d --no-deps ${config.service}`);
}

/** Attend le healthcheck de l'image (GET /api/ping), qui passe une fois les migrations appliquées. */
async function waitHealthy() {
    step("Attente du démarrage (migrations, puis /api/ping)");
    const container = ssh(`cd '${config.dir}' && ${compose} -p ${config.project} ps -q ${config.service}`, {capture: true}).out;
    if (!container) fail("Le conteneur du site n'existe pas après le redémarrage.");
    const deadline = Date.now() + 3 * 60 * 1000;
    let status = "";
    while (Date.now() < deadline) {
        status = ssh(`${D} inspect -f '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{end}}' ${container}`, {capture: true}).out;
        if (status.endsWith("healthy") && !status.endsWith("unhealthy")) return;
        if (status.startsWith("exited") || status.endsWith("unhealthy")) break;
        await new Promise(r => setTimeout(r, 3000));
    }
    console.error(`\n  État : ${status || "inconnu"}. Derniers logs :\n`);
    ssh(`${D} logs --tail 40 ${container}`, {check: false});
    fail(`Le site n'a pas démarré correctement. Pour revenir en arrière : ${script} --rollback <version précédente>`);
}

/** Supprime les images jokr:<version> sauf la courante et la précédente (pour un retour arrière). */
function cleanImages(current) {
    const listed = ssh(`${D} images jokr --format '{{.Tag}}'`, {capture: true}).out.split("\n");
    const versions = listed.filter(t => /^\d+\.\d+\.\d+$/.test(t))
        .sort((a, b) => b.localeCompare(a, undefined, {numeric: true}));
    const keep = new Set([current, versions.find(v => v !== current && versions.indexOf(v) > versions.indexOf(current))]);
    const old = versions.filter(v => !keep.has(v));
    if (old.length) {
        step(`Nettoyage des anciennes images : ${old.join(", ")}`);
        ssh(`${D} rmi ${old.map(v => `jokr:${v}`).join(" ")}`, {check: false});
    }
    ssh(`${D} image prune -f`, {capture: true, check: false});
    if (remoteBuild) ssh(`${D} builder prune -f --filter until=168h`, {capture: true, check: false});
}

async function askSiteClosed() {
    if (yes) return;
    console.log("\n  Avant le redémarrage : sur le site, en administrateur, Statistiques → En direct →");
    console.log("  « Fermer le site pour la mise à jour », puis attendre le voyant vert « Plus personne ne joue ».");
    if (!(await confirm("Le site est fermé et plus personne ne joue ?"))) {
        console.log(`  Rien n'a été redémarré. L'image est déjà sur le ${config.name} : relance avec --skip-build quand c'est prêt.`);
        process.exit(0);
    }
}

// --- Déroulé ---

checkServer();

if (rollback) {
    if (!ssh(`${D} image inspect jokr:${rollback}`, {capture: true, check: false}).ok) {
        fail(`jokr:${rollback} n'est plus sur le ${config.name}.`);
    }
    await askSiteClosed();
    step(`Retour à jokr:${rollback}`);
    ssh(`${D} tag jokr:${rollback} jokr:latest`);
    restartApp();
    await waitHealthy();
    console.log(`\n✔ JokR ${rollback} tourne de nouveau sur le ${config.name}.`);
    process.exit(0);
}

await checkGit();
if (remoteBuild) {
    if (skipBuild) {
        if (!ssh(`${D} image inspect jokr:${version}`, {capture: true, check: false}).ok) {
            fail(`jokr:${version} n'est pas sur le ${config.name} : relance sans --skip-build.`);
        }
        ssh(`${D} tag jokr:${version} jokr:latest`);
    } else {
        await sendSources();
        buildOnServer();
    }
} else {
    if (skipBuild) {
        requireDocker();
    } else {
        step(`Construction de l'image jokr:${version}`);
        buildImage();
    }
    await sendImage();
}
await askSiteClosed();
restartApp();
await waitHealthy();
cleanImages(version);
console.log(`\n✔ JokR ${version} est en ligne sur le ${config.name}.`);
process.exit(0);
