/*
 * Physique du billard (onglet Multijoueur), partagée par le serveur et le navigateur.
 * - Table vue de dessus, en unités de table : la surface de jeu va de (0, 0) à (TABLE_W, TABLE_H), bandes comprises
 *   (une bille touche la bande quand son centre est à BALL_R du bord). 6 poches : 4 coins et 2 au milieu des grands côtés.
 * - Simulation à pas fixe : frottement constant sur le tapis, chocs élastiques entre billes (même masse), rebond amorti
 *   sur les bandes, bille tombée quand son centre entre dans une poche.
 * - Effet, sur la blanche seulement (`spin` : point où la queue la frappe, x à droite et y en haut vu du joueur, dans
 *   le disque de rayon 1) :
 *   - haut (coulé) ou bas (rétro) : la rotation s'use en route ; au premier choc avec une bille, ce qui en reste
 *     relance la blanche peu à peu dans sa direction d'avant le choc (coulé : elle suit) ou à l'opposé (rétro : elle
 *     revient) ;
 *   - côté (latéral) : à chaque bande, la blanche part un peu vers ce côté (moitié moins à chaque bande).
 *   Sans effet, le coup est exactement le même qu'avant (rien n'est ajouté au calcul).
 * - Déterministe d'un navigateur à l'autre : uniquement + − × ÷ et Math.sqrt (exacts en JavaScript, sans Math.sin,
 *   Math.hypot ni **). Le serveur calcule le coup et garde le résultat ; le navigateur rejoue le même calcul pour
 *   l'animer et retombe exactement sur les mêmes positions.
 */

export const TABLE_W = 200;
export const TABLE_H = 100;
export const BALL_R = 3;
// vitesse d'un coup à pleine puissance (unités par seconde)
export const MAX_SPEED = 600;
// ralentissement sur le tapis (unités par seconde²)
const DECEL = 30;
export const DT = 1 / 480;
// rebond entre billes et sur les bandes (part de la vitesse gardée)
const BALL_E = 0.95;
const RAIL_E = 0.72;
// la bande freine un peu la bille dans sa longueur
const RAIL_SLIDE = 0.96;
const STOP_SPEED = 0.4;
// effet : vitesse de rotation à pleine frappe (part de la vitesse du coup), usure avant le choc, transmission après le
// choc (unités par seconde²), latéral rendu à chaque bande (part de la vitesse du coup)
const SPIN_FOLLOW = 0.85;
const SPIN_WEAR = 90;
const SPIN_GRIP = 420;
const SPIN_SIDE = 0.25;
// au plus 30 s de jeu (ne devrait jamais arriver : tout s'arrête en quelques secondes)
const MAX_STEPS = 30 * 480;

export type Pos = { x: number; y: number };
// Billes par numéro : 0 la blanche, 1 à 7 les pleines, 8 la noire, 9 à 15 les rayées ; null : tombée
export type Balls = (Pos | null)[];

export type Pocket = Pos & { r: number };

// Poches : centre et rayon de capture (coins un peu plus larges)
const CORNER_R = 6.5;
const SIDE_R = 6;
export const POCKETS: Pocket[] = [
    {x: 0, y: 0, r: CORNER_R}, {x: TABLE_W / 2, y: -1.6, r: SIDE_R}, {x: TABLE_W, y: 0, r: CORNER_R},
    {x: 0, y: TABLE_H, r: CORNER_R}, {x: TABLE_W / 2, y: TABLE_H + 1.6, r: SIDE_R}, {x: TABLE_W, y: TABLE_H, r: CORNER_R},
];
// Entrée des poches : pas de bande sur cette longueur depuis le coin, ou autour du milieu
const CORNER_MOUTH = 9.1;
const SIDE_MOUTH = 6.8;

export type ShotResult = {
    balls: Balls;
    // première bille touchée par la blanche (null : aucune)
    firstHit: number | null;
    // billes tombées, dans l'ordre
    pocketed: number[];
    // une bille a touché une bande après le premier contact
    rail: boolean;
    steps: number;
    // positions toutes les `frameEvery` étapes (animation), la dernière comprise
    frames: Balls[];
};

const openTopBottom = (x: number) => x < CORNER_MOUTH || x > TABLE_W - CORNER_MOUTH || (x > TABLE_W / 2 - SIDE_MOUTH && x < TABLE_W / 2 + SIDE_MOUTH);
const openLeftRight = (y: number) => y < CORNER_MOUTH || y > TABLE_H - CORNER_MOUTH;

function nearestPocket(x: number, y: number): number {
    let best = 0, bestD = Infinity;
    POCKETS.forEach((p, i) => {
        const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
        if (d < bestD) {
            best = i;
            bestD = d;
        }
    });
    return best;
}

/**
 * Coup : la blanche part dans la direction `dir` (vecteur de longueur 1) à la vitesse `speed`, frappée au point
 * `spin` (voir l'en-tête ; {0, 0} : au centre). `frameEvery` > 0 : garde les positions toutes les `frameEvery` étapes.
 */
export function simulate(start: Balls, dir: Pos, speed: number, frameEvery = 0, spin: Pos = {x: 0, y: 0}): ShotResult {
    const n = start.length;
    const px = start.map(b => b?.x ?? 0), py = start.map(b => b?.y ?? 0);
    const vx: number[] = Array(n).fill(0), vy: number[] = Array(n).fill(0);
    const alive = start.map(b => b !== null);
    vx[0] = dir.x * speed;
    vy[0] = dir.y * speed;
    const D = 2 * BALL_R, D2 = D * D, R = BALL_R;
    let firstHit: number | null = null;
    let rail = false;
    // effet de la blanche : coulé/rétro en attente du premier choc (vitesse signée), puis à transmettre (vecteur) ;
    // latéral (vitesse signée, positive : vers la droite du joueur après une bande prise de face)
    let follow = spin.y * speed * SPIN_FOLLOW;
    let pushX = 0, pushY = 0;
    let side = spin.x * speed * SPIN_SIDE;
    let cueHit = false;
    const pocketed: number[] = [];
    const frames: Balls[] = [];
    const snapshot = (): Balls => px.map((x, i) => alive[i] ? {x, y: py[i]!} : null);
    if (frameEvery > 0) frames.push(snapshot());

    let step = 0;
    for (; step < MAX_STEPS; step++) {
        let moving = false;
        // effet transmis après le choc : la blanche est relancée peu à peu
        if (alive[0] && (pushX !== 0 || pushY !== 0)) {
            const p = Math.sqrt(pushX * pushX + pushY * pushY);
            const step = SPIN_GRIP * DT;
            if (p <= step) {
                vx[0] = vx[0]! + pushX;
                vy[0] = vy[0]! + pushY;
                pushX = 0;
                pushY = 0;
            } else {
                vx[0] = vx[0]! + pushX / p * step;
                vy[0] = vy[0]! + pushY / p * step;
                pushX = pushX - pushX / p * step;
                pushY = pushY - pushY / p * step;
            }
        }
        // la rotation s'use avant le premier choc
        if (!cueHit && follow !== 0) {
            const wear = SPIN_WEAR * DT;
            follow = follow > wear ? follow - wear : follow < -wear ? follow + wear : 0;
        }
        // déplacement et frottement
        for (let i = 0; i < n; i++) {
            if (!alive[i]) continue;
            const s2 = vx[i]! * vx[i]! + vy[i]! * vy[i]!;
            if (s2 === 0) continue;
            px[i] = px[i]! + vx[i]! * DT;
            py[i] = py[i]! + vy[i]! * DT;
            const s = Math.sqrt(s2);
            const next = s - DECEL * DT;
            if (next <= STOP_SPEED) {
                vx[i] = 0;
                vy[i] = 0;
            } else {
                vx[i] = vx[i]! * next / s;
                vy[i] = vy[i]! * next / s;
                moving = true;
            }
        }
        // chocs entre billes
        for (let i = 0; i < n; i++) {
            if (!alive[i]) continue;
            for (let j = i + 1; j < n; j++) {
                if (!alive[j]) continue;
                const dx = px[j]! - px[i]!, dy = py[j]! - py[i]!;
                const d2 = dx * dx + dy * dy;
                if (d2 >= D2 || d2 === 0) continue;
                const d = Math.sqrt(d2);
                const nx = dx / d, ny = dy / d;
                const approach = (vx[i]! - vx[j]!) * nx + (vy[i]! - vy[j]!) * ny;
                if (approach > 0) {
                    // premier choc de la blanche : le coulé ou le rétro restant agira dans sa direction d'avant le choc
                    if (i === 0 && !cueHit) {
                        cueHit = true;
                        const s0 = Math.sqrt(vx[0]! * vx[0]! + vy[0]! * vy[0]!);
                        if (follow !== 0 && s0 > 0) {
                            pushX = vx[0]! / s0 * follow;
                            pushY = vy[0]! / s0 * follow;
                        }
                    }
                    const impulse = approach * (1 + BALL_E) / 2;
                    vx[i] = vx[i]! - impulse * nx;
                    vy[i] = vy[i]! - impulse * ny;
                    vx[j] = vx[j]! + impulse * nx;
                    vy[j] = vy[j]! + impulse * ny;
                    moving = true;
                    if (firstHit === null && (i === 0 || j === 0)) firstHit = i === 0 ? j : i;
                }
                // les billes ne se chevauchent pas
                const push = (D - d) / 2;
                px[i] = px[i]! - nx * push;
                py[i] = py[i]! - ny * push;
                px[j] = px[j]! + nx * push;
                py[j] = py[j]! + ny * push;
            }
        }
        // bandes et poches
        for (let i = 0; i < n; i++) {
            if (!alive[i]) continue;
            let x = px[i]!, y = py[i]!;
            let hit = false;
            // normale de la bande touchée (vers l'intérieur de la table)
            let railX = 0, railY = 0;
            if (x < R && vx[i]! < 0 && !openLeftRight(y)) {
                railX = 1;
                x = 2 * R - x;
                vx[i] = -vx[i]! * RAIL_E;
                vy[i] = vy[i]! * RAIL_SLIDE;
                hit = true;
            } else if (x > TABLE_W - R && vx[i]! > 0 && !openLeftRight(y)) {
                railX = -1;
                x = 2 * (TABLE_W - R) - x;
                vx[i] = -vx[i]! * RAIL_E;
                vy[i] = vy[i]! * RAIL_SLIDE;
                hit = true;
            }
            if (y < R && vy[i]! < 0 && !openTopBottom(x)) {
                railY = 1;
                y = 2 * R - y;
                vy[i] = -vy[i]! * RAIL_E;
                vx[i] = vx[i]! * RAIL_SLIDE;
                hit = true;
            } else if (y > TABLE_H - R && vy[i]! > 0 && !openTopBottom(x)) {
                railY = -1;
                y = 2 * (TABLE_H - R) - y;
                vy[i] = -vy[i]! * RAIL_E;
                vx[i] = vx[i]! * RAIL_SLIDE;
                hit = true;
            }
            px[i] = x;
            py[i] = y;
            if (hit && firstHit !== null) rail = true;
            // latéral : la blanche part le long de la bande, du côté frappé (bande prise de face : vers la droite du
            // joueur pour un effet à droite)
            if (hit && i === 0 && side !== 0) {
                vx[0] = vx[0]! + railY * side;
                vy[0] = vy[0]! - railX * side;
                side = side / 2;
            }

            // dans une poche, ou sortie par l'entrée d'une poche
            const inPocket = POCKETS.some(p => (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y) < p.r * p.r);
            const out = x < -D || x > TABLE_W + D || y < -D || y > TABLE_H + D;
            if (inPocket || out) {
                const p = POCKETS[nearestPocket(x, y)]!;
                alive[i] = false;
                px[i] = p.x;
                py[i] = p.y;
                vx[i] = 0;
                vy[i] = 0;
                pocketed.push(i);
            }
        }
        if (frameEvery > 0 && (step + 1) % frameEvery === 0) frames.push(snapshot());
        // une blanche arrêtée qui a encore de l'effet à recevoir va repartir
        if (!moving && alive[0] && (pushX !== 0 || pushY !== 0)) moving = true;
        if (!moving) break;
    }
    const balls = snapshot();
    if (frameEvery > 0) frames.push(balls);
    return {balls, firstHit, pocketed, rail, steps: step + 1, frames};
}

// Vitesse de l'animation par rapport au temps simulé (< 1 : ralenti, les billes prennent leur temps ; les trajectoires
// sont les mêmes, seul le temps s'étire)
export const PLAYBACK = 0.7;
// Avant le coup : la queue se place, recule et frappe ; après : on laisse les billes finir de tomber (millisecondes)
export const SHOT_INTRO_MS = 950;
export const SHOT_OUTRO_MS = 600;

// Durée de l'animation complète d'un coup simulé en `steps` étapes (millisecondes) : le robot attend la fin pour jouer
export const shotDuration = (steps: number) => SHOT_INTRO_MS + steps * DT * 1000 / PLAYBACK + SHOT_OUTRO_MS;

// Distance parcourue par la blanche le long de `dir` avant de toucher une bille (son numéro) ou une bande (null)
export function castRay(balls: Balls, from: Pos, dir: Pos): { t: number; ball: number | null } {
    let best = Infinity, ball: number | null = null;
    const D = 2 * BALL_R;
    balls.forEach((b, i) => {
        if (i === 0 || !b) return;
        const ox = b.x - from.x, oy = b.y - from.y;
        const along = ox * dir.x + oy * dir.y;
        if (along <= 0) return;
        const off2 = ox * ox + oy * oy - along * along;
        if (off2 >= D * D) return;
        const t = along - Math.sqrt(D * D - off2);
        if (t < best) {
            best = t;
            ball = i;
        }
    });
    const R = BALL_R;
    const walls = [
        dir.x < 0 ? (R - from.x) / dir.x : dir.x > 0 ? (TABLE_W - R - from.x) / dir.x : Infinity,
        dir.y < 0 ? (R - from.y) / dir.y : dir.y > 0 ? (TABLE_H - R - from.y) / dir.y : Infinity,
    ];
    const wall = Math.max(0, Math.min(...walls));
    return wall < best ? {t: wall, ball: null} : {t: best, ball};
}
