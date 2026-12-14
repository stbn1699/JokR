// Construction de l'image Docker de JokR, partagée par docker-image.mjs (export .tar) et deploy.mjs (envoi au NAS ou au VPS).
// L'image porte deux tags : jokr:<version>, pour savoir quelle version tourne, et jokr:latest, celui du docker-compose.yml.
import {execFileSync, spawn} from "node:child_process";
import {existsSync, readFileSync} from "node:fs";
import {join} from "node:path";

export const {version} = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
export const tags = [`jokr:${version}`, "jokr:latest"];

export const docker = (...args) => execFileSync("docker", args, {stdio: "inherit"});

function dockerReady() {
    try {
        execFileSync("docker", ["info"], {stdio: "ignore", timeout: 15_000});
        return true;
    } catch {
        return false;
    }
}

const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Lance Docker Desktop en arrière-plan, sans attendre. Renvoie false s'il est introuvable. */
function launchDockerDesktop() {
    if (process.platform === "darwin") {
        spawn("open", ["-a", "Docker"], {detached: true, stdio: "ignore"}).unref();
        return true;
    }
    if (process.platform === "win32") {
        const exe = [process.env.ProgramFiles, process.env.LOCALAPPDATA]
            .filter(Boolean)
            .map(dir => join(dir, "Docker", "Docker", "Docker Desktop.exe"))
            .find(existsSync);
        if (!exe) return false;
        spawn(exe, [], {detached: true, stdio: "ignore"}).unref();
        return true;
    }
    return false;
}

/** Vérifie que Docker répond ; sinon lance Docker Desktop et attend qu'il soit prêt (3 min au plus). */
export function requireDocker() {
    if (dockerReady()) return;
    if (!launchDockerDesktop()) {
        console.error("Docker ne répond pas et Docker Desktop est introuvable : lance Docker puis relance la commande.");
        process.exit(1);
    }
    process.stdout.write("Docker Desktop démarre");
    const deadline = Date.now() + 3 * 60 * 1000;
    while (Date.now() < deadline) {
        sleep(3000);
        if (dockerReady()) {
            process.stdout.write(" : prêt.\n");
            return;
        }
        process.stdout.write(".");
    }
    console.error("\nDocker Desktop n'a pas répondu en 3 minutes : vérifie qu'il démarre bien, puis relance la commande.");
    process.exit(1);
}

/** Construit l'image pour les NAS Intel/AMD (pour un modèle ARM : linux/arm64). */
export function buildImage() {
    requireDocker();
    docker("build", "--platform", "linux/amd64", ...tags.flatMap(t => ["-t", t]), ".");
}
