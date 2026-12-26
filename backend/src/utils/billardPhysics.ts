/*
 * Physique du billard (onglet Multijoueur), partagée par le serveur et le navigateur.
 * - Table vue de dessus, aux mesures officielles d'une table de bar (7 pieds, surface de jeu de 78 × 39 pouces, du nez
 *   d'une bande à l'autre), ramenée à (0, 0) → (TABLE_W, TABLE_H) : 1 pouce = INCH unités. Les billes (2 1/4 pouces) et
 *   les poches ont la même taille que sur une table de tournoi de 9 pieds, donc elles paraissent plus grosses.
 *   6 poches : 4 coins et 2 au milieu des grands côtés. Chaque poche a son entrée entre les nez des bandes (coin
 *   4 1/2 pouces, milieu 5 pouces) et ses mâchoires en biais (coin 142°, milieu 104°) ; les billes rebondissent sur
 *   les bandes et sur les mâchoires, et tombent quand leur centre passe au-dessus du trou.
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
// un pouce, en unités de table
export const INCH = TABLE_W / 78;
export const BALL_R = 1.125 * INCH;
// vitesse d'un coup à pleine puissance (unités par seconde)
export const MAX_SPEED = 700;
// ralentissement sur le tapis (unités par seconde²)
const DECEL = 30;
export const DT = 1 / 480;
// rebond entre billes et sur les bandes (part de la vitesse gardée)
const BALL_E = 0.95;
export const RAIL_E = 0.72;
// la bande freine un peu la bille dans sa longueur
export const RAIL_SLIDE = 0.96;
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
// Billes par numéro : 0 la blanche, 1 à 7 un groupe (rouges, ou pleines), 8 la noire, 9 à 15 l'autre (jaunes, ou
// rayées) ; null : tombée
export type Balls = (Pos | null)[];

export type Pocket = Pos & { r: number };

// Bandes : 2 pouces de large (du nez au bois)
export const CUSHION_W = 2 * INCH;
// Entrée des poches : au coin, le nez de chaque bande s'arrête à CORNER_MOUTH du coin (4 1/2 pouces d'un nez à
// l'autre, en travers du coin) ; au milieu, à SIDE_MOUTH de part et d'autre (5 pouces en tout)
export const CORNER_MOUTH = 3.182 * INCH;
export const SIDE_MOUTH = 2.5 * INCH;
// Mâchoires : sur la largeur de la bande, la face recule vers la poche de tant (coin : 142°, soit 2 / tan 38° ; milieu :
// 104°, soit 2 / tan 76°, en pouces)
export const CORNER_JAW = 2.56 * INCH;
export const SIDE_JAW = 0.5 * INCH;

// Poches : le trou (la bille tombe quand son centre passe au-dessus). Au coin, il prend le fond des mâchoires et son
// bord affleure 1 pouce derrière l'entrée ; au milieu, presque au ras de l'entrée.
const CORNER_OUT = 0.45 * INCH, CORNER_R = 1.885 * INCH, SIDE_OUT = 2.45 * INCH, SIDE_R = 2.25 * INCH;
export const POCKETS: Pocket[] = [-1, 1].flatMap(row => {
    const edge = row < 0 ? 0 : TABLE_H;
    return [
        {x: -CORNER_OUT, y: edge + row * CORNER_OUT, r: CORNER_R},
        {x: TABLE_W / 2, y: edge + row * SIDE_OUT, r: SIDE_R},
        {x: TABLE_W + CORNER_OUT, y: edge + row * CORNER_OUT, r: CORNER_R},
    ];
});

// Segments que les billes ne traversent pas : le nez des bandes et les faces des mâchoires [ax, ay, bx, by]
type Segment = [number, number, number, number];
export const WALLS: Segment[] = (() => {
    const w = TABLE_W, h = TABLE_H, c = CORNER_MOUTH, m = SIDE_MOUTH, d = CUSHION_W, cj = CORNER_JAW, sj = SIDE_JAW;
    const list: Segment[] = [];
    for (const [y, out] of [[0, -1], [h, 1]] as const) {
        list.push([c, y, w / 2 - m, y], [w / 2 + m, y, w - c, y]);
        list.push([c, y, c - cj, y + out * d], [w - c, y, w - c + cj, y + out * d]);
        list.push([w / 2 - m, y, w / 2 - m + sj, y + out * d], [w / 2 + m, y, w / 2 + m - sj, y + out * d]);
    }
    for (const [x, out] of [[0, -1], [w, 1]] as const) {
        list.push([x, c, x, h - c]);
        list.push([x, c, x + out * d, c - cj], [x, h - c, x + out * d, h - c + cj]);
    }
    return list;
})();

// Bruit d'un coup, pour l'animation : choc entre deux billes, bande touchée ou bille tombée, avec l'étape de la
// simulation et la vitesse du choc
export type ShotNoise = { kind: "ball" | "rail" | "pocket"; step: number; speed: number };

export type ShotResult = {
    balls: Balls;
    // première bille touchée par la blanche (null : aucune)
    firstHit: number | null;
    // billes tombées, dans l'ordre
    pocketed: number[];
    // une bille a touché une bande après le premier contact
    rail: boolean;
    // par bille : nombre de bandes touchées après le premier contact (les mâchoires des poches ne comptent pas, ni deux
    // touches de suite sur la même bande), et poche où elle est tombée (numéro dans POCKETS, null : sur la table)
    rails: number[];
    pockets: (number | null)[];
    steps: number;
    // positions toutes les `frameEvery` étapes (animation), la dernière comprise
    frames: Balls[];
    // bruits du coup, dans l'ordre (seulement si `frameEvery` > 0)
    noises: ShotNoise[];
};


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
    const rails: number[] = Array(n).fill(0), lastRail: string[] = Array(n).fill("");
    const pockets: (number | null)[] = Array(n).fill(null);
    const frames: Balls[] = [];
    const noises: ShotNoise[] = [];
    const snapshot = (): Balls => px.map((x, i) => alive[i] ? {x, y: py[i]!} : null);
    if (frameEvery > 0) frames.push(snapshot());

    let step = 0;
    const noise = (kind: ShotNoise["kind"], speed: number) => {
        if (frameEvery > 0) noises.push({kind, step, speed});
    };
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
                let dx = px[j]! - px[i]!, dy = py[j]! - py[i]!;
                let d2 = dx * dx + dy * dy;
                if (d2 >= D2 || d2 === 0) continue;
                // les billes se sont déjà un peu enfoncées l'une dans l'autre pendant ce pas : on revient à l'instant
                // exact du contact (|d − w·τ| = D, w : vitesse de j par rapport à i), pour que le choc parte dans la
                // bonne direction
                const wx = vx[j]! - vx[i]!, wy = vy[j]! - vy[i]!;
                const dw = dx * wx + dy * wy, ww = wx * wx + wy * wy;
                let back = 0;
                if (dw < 0 && ww > 0) {
                    back = (dw + Math.sqrt(dw * dw - ww * (d2 - D2))) / ww;
                    if (back > DT) back = DT;
                    if (back < 0) back = 0;
                    px[i] = px[i]! - vx[i]! * back;
                    py[i] = py[i]! - vy[i]! * back;
                    px[j] = px[j]! - vx[j]! * back;
                    py[j] = py[j]! - vy[j]! * back;
                    dx = px[j]! - px[i]!;
                    dy = py[j]! - py[i]!;
                    d2 = dx * dx + dy * dy;
                }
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
                    noise("ball", approach);
                    if (firstHit === null && (i === 0 || j === 0)) firstHit = i === 0 ? j : i;
                }
                // le temps rattrapé, avec les nouvelles vitesses
                if (back > 0) {
                    px[i] = px[i]! + vx[i]! * back;
                    py[i] = py[i]! + vy[i]! * back;
                    px[j] = px[j]! + vx[j]! * back;
                    py[j] = py[j]! + vy[j]! * back;
                    const ex = px[j]! - px[i]!, ey = py[j]! - py[i]!;
                    d2 = ex * ex + ey * ey;
                    if (d2 >= D2 || d2 === 0) continue;
                    dx = ex;
                    dy = ey;
                }
                // les billes ne se chevauchent pas
                const dd = Math.sqrt(d2);
                const push = (D - dd) / 2;
                px[i] = px[i]! - dx / dd * push;
                py[i] = py[i]! - dy / dd * push;
                px[j] = px[j]! + dx / dd * push;
                py[j] = py[j]! + dy / dd * push;
            }
        }
        // bandes et poches
        for (let i = 0; i < n; i++) {
            if (!alive[i]) continue;
            let x = px[i]!, y = py[i]!;
            let hit = false;
            // normale de la bande touchée (vers la table)
            let railX = 0, railY = 0;
            // loin des bords, rien à toucher (les bandes et les mâchoires sont toutes hors du rectangle de jeu)
            if (x < R || x > TABLE_W - R || y < R || y > TABLE_H - R) {
                for (const [ax, ay, bx, by] of WALLS) {
                    const sx = bx - ax, sy = by - ay;
                    let t = ((x - ax) * sx + (y - ay) * sy) / (sx * sx + sy * sy);
                    t = t < 0 ? 0 : t > 1 ? 1 : t;
                    const ex = x - (ax + sx * t), ey = y - (ay + sy * t);
                    const e2 = ex * ex + ey * ey;
                    if (e2 >= R * R || e2 === 0) continue;
                    const e = Math.sqrt(e2);
                    const nx = ex / e, ny = ey / e;
                    // la bille sort du segment : on la remet au contact
                    x = x + nx * (R - e);
                    y = y + ny * (R - e);
                    const vn = vx[i]! * nx + vy[i]! * ny;
                    if (vn >= 0) continue;
                    noise("rail", -vn);
                    // rebond amorti, et la bande freine un peu la bille dans sa longueur
                    const vt = vx[i]! * -ny + vy[i]! * nx;
                    vx[i] = -vn * RAIL_E * nx + vt * RAIL_SLIDE * -ny;
                    vy[i] = -vn * RAIL_E * ny + vt * RAIL_SLIDE * nx;
                    railX = nx;
                    railY = ny;
                    hit = true;
                    // le nez d'une bande est droit, le long de la table ; une mâchoire est en biais
                    const cushion = sx === 0 ? `x${ax}` : sy === 0 ? `y${ay}` : null;
                    if (cushion !== null && t > 0 && t < 1 && firstHit !== null && lastRail[i] !== cushion) {
                        lastRail[i] = cushion;
                        rails[i] = rails[i]! + 1;
                    }
                }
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
                noise("pocket", Math.sqrt(vx[i]! * vx[i]! + vy[i]! * vy[i]!));
                const pocket = nearestPocket(x, y);
                const p = POCKETS[pocket]!;
                pockets[i] = pocket;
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
    return {balls, firstHit, pocketed, rail, rails, pockets, steps: step + 1, frames, noises};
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
