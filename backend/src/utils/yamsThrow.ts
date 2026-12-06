import * as CANNON from "cannon-es";
import {type DicePose, RACK_Z, TABLE_D, TABLE_W, THROW_FPS, topFace} from "./yamsDice.js";

/*
 * Lancer des dés du Yams, simulé avec la physique (cannon-es), sur le serveur seulement : c'est la face du dessus de
 * chaque dé, une fois arrêté, qui donne sa valeur. Le serveur envoie la trajectoire enregistrée (`frames`) : chaque
 * navigateur la rejoue telle quelle (voir src/Components/Dice/DiceTable3D.tsx), sans refaire de physique.
 * Table, faces et repère : voir yamsDice.ts. Les dés gardés restent sur leur ligne (`rackPose`) : les dés lancés
 * restent derrière la barre du bas : les dés lancés s'arrêtent avant.
 * Un dé qui s'arrête de travers (contre une bande ou sur un autre dé) ne compte pas : on relance tout le lancer,
 * comme on le ferait autour d'une vraie table.
 */

const STEP = 1 / 120;
const RECORD_EVERY = 120 / THROW_FPS;
const MAX_STEPS = 120 * 8;
const GRAVITY = -40;

// valeurs des dés lancés, leurs poses une fois arrêtés, et la trajectoire enregistrée
export type ThrowResult = { values: number[]; poses: DicePose[]; frames: number[] };

const round = (v: number, digits: number) => Math.round(v * digits) / digits;

function world(kept: { i: number; pose: DicePose }[]) {
    const w = new CANNON.World({gravity: new CANNON.Vec3(0, GRAVITY, 0), allowSleep: true});
    w.defaultContactMaterial.friction = 0.3;
    w.defaultContactMaterial.restitution = 0.3;
    const dieMaterial = new CANNON.Material("die");
    const feltMaterial = new CANNON.Material("felt");
    const railMaterial = new CANNON.Material("rail");
    w.addContactMaterial(new CANNON.ContactMaterial(dieMaterial, feltMaterial, {friction: 0.35, restitution: 0.3}));
    w.addContactMaterial(new CANNON.ContactMaterial(dieMaterial, railMaterial, {friction: 0.1, restitution: 0.55}));
    w.addContactMaterial(new CANNON.ContactMaterial(dieMaterial, dieMaterial, {friction: 0.15, restitution: 0.4}));
    const plane = (material: CANNON.Material, position: CANNON.Vec3, axis: CANNON.Vec3, angle: number) => {
        const body = new CANNON.Body({mass: 0, material, shape: new CANNON.Plane(), position});
        body.quaternion.setFromAxisAngle(axis, angle);
        w.addBody(body);
    };
    const X = new CANNON.Vec3(1, 0, 0), Y = new CANNON.Vec3(0, 1, 0);
    // tapis, plafond invisible (rien ne sort de la table), quatre bandes tournées vers l'intérieur (celle du bas : la barre
    // devant les dés gardés)
    plane(feltMaterial, new CANNON.Vec3(0, 0, 0), X, -Math.PI / 2);
    plane(railMaterial, new CANNON.Vec3(0, 7, 0), X, Math.PI / 2);
    plane(railMaterial, new CANNON.Vec3(-TABLE_W / 2, 0, 0), Y, Math.PI / 2);
    plane(railMaterial, new CANNON.Vec3(TABLE_W / 2, 0, 0), Y, -Math.PI / 2);
    plane(railMaterial, new CANNON.Vec3(0, 0, -TABLE_D / 2), Y, 0);
    plane(railMaterial, new CANNON.Vec3(0, 0, RACK_Z), Y, Math.PI);
    // dés gardés : immobiles sur leur ligne
    for (const {pose} of kept) {
        const body = new CANNON.Body({mass: 0, material: dieMaterial, shape: new CANNON.Box(new CANNON.Vec3(0.5, 0.5, 0.5))});
        body.position.set(pose[0]!, pose[1]!, pose[2]!);
        body.quaternion.set(pose[3]!, pose[4]!, pose[5]!, pose[6]!);
        w.addBody(body);
    }
    return {w, dieMaterial};
}

/*
 * Lance les dés `thrown` (les dés `kept` restent rangés) avec le hasard `random` (0 à 1) : ils partent d'un côté
 * de la table, en l'air, en tournant. Relance tant qu'un dé s'arrête de travers.
 */
export function simulateThrow(thrown: number[], kept: { i: number; pose: DicePose }[], random: () => number): ThrowResult {
    let result: ThrowResult | null = null;
    for (let attempt = 0; attempt < 30 && !result; attempt++) result = attemptThrow(thrown, kept, random);
    // (jamais vu en pratique) : on garde le dernier essai, chaque dé vaut sa face la plus haute
    return result ?? attemptThrow(thrown, kept, random, true)!;
}

function attemptThrow(thrown: number[], kept: { i: number; pose: DicePose }[], random: () => number, accept = false): ThrowResult | null {
    const {w, dieMaterial} = world(kept);
    const side = random() < 0.5 ? -1 : 1;
    const bodies = thrown.map((_, k) => {
        const body = new CANNON.Body({
            mass: 1, material: dieMaterial, shape: new CANNON.Box(new CANNON.Vec3(0.5, 0.5, 0.5)),
            linearDamping: 0.12, angularDamping: 0.25, sleepSpeedLimit: 0.3, sleepTimeLimit: 0.2,
        });
        // en paquet contre une bande, à des hauteurs différentes pour ne pas se chevaucher
        body.position.set(side * (TABLE_W / 2 - 1.2 - (k % 2) * 1.2), 1.4 + k * 1.1, -2.6 + k * 1.15 + (random() - 0.5) * 0.4);
        body.quaternion.setFromEuler(random() * Math.PI * 2, random() * Math.PI * 2, random() * Math.PI * 2);
        body.velocity.set(-side * (8 + random() * 5), 2 + random() * 3, (random() - 0.5) * 5);
        body.angularVelocity.set((random() - 0.5) * 30, (random() - 0.5) * 30, (random() - 0.5) * 30);
        w.addBody(body);
        return body;
    });
    const frames: number[] = [];
    const record = () => {
        for (const b of bodies) {
            frames.push(round(b.position.x, 1000), round(b.position.y, 1000), round(b.position.z, 1000),
                round(b.quaternion.x, 10000), round(b.quaternion.y, 10000), round(b.quaternion.z, 10000), round(b.quaternion.w, 10000));
        }
    };
    record();
    for (let step = 1; step <= MAX_STEPS; step++) {
        w.step(STEP);
        if (step % RECORD_EVERY === 0) record();
        // un dé posé à plat et presque immobile s'arrête (sinon il peut osciller longtemps sans s'endormir)
        for (const b of bodies) {
            if (b.sleepState !== CANNON.Body.SLEEPING && b.position.y < 0.53 && b.velocity.length() < 0.5 && b.angularVelocity.length() < 1
                && topFace([0, 0, 0, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w]).flat > 0.995) b.sleep();
        }
        if (bodies.every(b => b.sleepState === CANNON.Body.SLEEPING)) break;
    }
    record();
    const poses = bodies.map((_, k) => frames.slice(frames.length - (bodies.length - k) * 7, frames.length - (bodies.length - k - 1) * 7));
    const faces = poses.map(topFace);
    // de travers, ou posé sur un autre dé
    if (!accept && poses.some((p, k) => faces[k]!.flat < 0.96 || p[1]! > 0.7)) return null;
    return {values: faces.map(f => f.value), poses, frames};
}
