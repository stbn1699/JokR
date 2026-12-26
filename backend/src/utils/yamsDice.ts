/*
 * Dés du Yams sur leur table (sans physique : le site les lit aussi) : dimensions du tapis, faces d'un dé, face du
 * dessus d'un dé posé, places des dés gardés. Le lancer lui-même est simulé par le serveur (yamsThrow.ts).
 *
 * Repère : le tapis est centré en 0, x vers la droite, y vers le haut, z vers le joueur (le bas de l'écran).
 * Un dé fait 1 de côté.
 */

export const TABLE_W = 15;
export const TABLE_D = 9.6;
export const THROW_FPS = 30;
// les dés sont secoués avant de partir (le site l'anime, les robots l'attendent)
export const SHAKE_MS = 420;
// barre qui sépare le tapis (où l'on lance) de la ligne des dés gardés, en bas
export const RACK_Z = TABLE_D / 2 - 1.7;

// faces d'un dé : direction (dans le repère du dé) et valeur ; les faces opposées font 7
export const DIE_FACES: { normal: [number, number, number]; value: number }[] = [
    {normal: [1, 0, 0], value: 3}, {normal: [-1, 0, 0], value: 4},
    {normal: [0, 1, 0], value: 1}, {normal: [0, -1, 0], value: 6},
    {normal: [0, 0, 1], value: 2}, {normal: [0, 0, -1], value: 5},
];

// position (x, y, z) puis rotation (quaternion x, y, z, w)
export type DicePose = number[];

// Lancer enregistré : `dice` les dés lancés (numéros), `frames` leurs poses image par image (THROW_FPS), à la suite
export type YamsThrow = { id: number; dice: number[]; frames: number[] };

// Durée du lancer (ms)
export const throwDuration = (t: YamsThrow) => t.dice.length === 0 ? 0 : t.frames.length / 7 / t.dice.length / THROW_FPS * 1000;

// Direction d'une face une fois le dé tourné par le quaternion `q`
function rotate([qx = 0, qy = 0, qz = 0, qw = 1]: number[], [x, y, z]: [number, number, number]): [number, number, number] {
    const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
    return [ix * qw + iw * -qx + iy * -qz - iz * -qy, iy * qw + iw * -qy + iz * -qx - ix * -qz, iz * qw + iw * -qz + ix * -qy - iy * -qx];
}

// Face du dessus d'un dé posé ainsi, et à quel point elle est à plat (1 : tout à fait)
export function topFace(pose: DicePose): { value: number; flat: number } {
    let best = {value: 1, flat: -2};
    for (const face of DIE_FACES) {
        const up = rotate(pose.slice(3), face.normal)[1];
        if (up > best.flat) best = {value: face.value, flat: up};
    }
    return best;
}

// Rotation qui met la face `value` en haut, tournée de `yaw` (radians) autour de la verticale
export function faceUp(value: number, yaw = 0): number[] {
    const [x, y, z] = DIE_FACES.find(f => f.value === value)!.normal;
    // de la face vers le haut (0, 1, 0) : axe = n × haut, angle entre les deux
    const dot = y;
    let q: number[];
    if (dot > 0.999) q = [0, 0, 0, 1];
    else if (dot < -0.999) q = [1, 0, 0, 0];
    else {
        const ax = -z, az = x, half = Math.acos(dot) / 2, s = Math.sin(half) / Math.hypot(ax, az);
        q = [ax * s, 0, az * s, Math.cos(half)];
    }
    // puis le lacet : q' = rotation(yaw autour de y) × q
    const hy = Math.sin(yaw / 2), hw = Math.cos(yaw / 2);
    return [hw * q[0]! + hy * q[2]!, hw * q[1]! + hy * q[3]!, hw * q[2]! - hy * q[0]!, hw * q[3]! - hy * q[1]!];
}

// Place d'un dé gardé : la ligne du bas, dans l'ordre des dés, sa face en haut
export const rackPose = (i: number, value: number): DicePose => [(i - 2) * 1.45, 0.5, TABLE_D / 2 - 0.85, ...faceUp(value)];

/*
 * Place sur le tapis d'un dé gardé (quand on le rendra) : un endroit libre, loin des dés posés `taken`,
 * au-dessus de la ligne des dés gardés.
 */
export function freeSpot(taken: DicePose[], value: number, random: () => number): DicePose {
    let spot: DicePose = [0, 0.5, 0];
    for (let k = 0; k < 200; k++) {
        spot = [(random() - 0.5) * (TABLE_W - 2.4), 0.5, -TABLE_D / 2 + 1.2 + random() * (RACK_Z + TABLE_D / 2 - 2.4)];
        if (taken.every(p => Math.hypot(p[0]! - spot[0]!, p[2]! - spot[2]!) > 1.8)) break;
    }
    return [...spot, ...faceUp(value, random() * Math.PI * 2)];
}
