import "./DiceTable3D.scss";
import * as THREE from "three";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {RoomEnvironment} from "three/examples/jsm/environments/RoomEnvironment.js";
import {type ReactNode, useEffect, useRef} from "react";
import {feltVars, type YamsFelt} from "../../Services/yamsFelts.ts";
import type {DiceSkin} from "../../Services/diceSkins.ts";
import {type DicePose, rackPose, SHAKE_MS, TABLE_D, TABLE_W, THROW_FPS, type YamsThrow} from "../../../backend/src/utils/yamsDice.ts";
import {loadDiceSamples} from "../../Services/diceSamples.ts";
import {sound} from "../../Services/sound.ts";
import {diceMaterials} from "./diceLook.ts";
import {type DiceNoise, diceNoises} from "./diceNoises.ts";

/**
 * Table des dés du Yams, vue de dessus : le tapis est dessiné en CSS, les dés sont de vrais cubes en 3D (three.js)
 * sur un canvas transparent posé dessus.
 * - `throw` : le lancer simulé par le serveur (voir backend/src/utils/yamsThrow.ts), rejoué image par image ; les
 *   dés tombent, rebondissent et roulent, et leur face du dessus une fois arrêtés est leur valeur. `onSettled(id)` :
 *   le lancer est fini (en arrivant sur la page pendant un lancer, les dés sont posés tout de suite).
 *   Les dés sont d'abord secoués (SHAKE_MS), puis chaque choc de la trajectoire sonne quand on le voit (diceNoises.ts).
 * - Vue droit d'en haut, sans perspective : un dé arrêté ne montre que sa face du dessus.
 * - `poses` : où est posé chaque dé ; les dés gardés (`kept`) vont sur la ligne du bas ; `onToggle` : cliquer sur
 *   un dé le garde ou le rend. Un dé à 0 n'est pas encore lancé : il n'est pas sur le tapis (`empty` : le texte
 *   montré alors).
 */

type DiceTable3DProps = {
    dice: number[];
    kept: boolean[];
    throw?: YamsThrow | null | undefined;
    poses?: DicePose[] | null | undefined;
    skin: DiceSkin;
    // tapis de la boutique (absent : le classique)
    felt?: YamsFelt | undefined;
    onToggle?: ((i: number) => void) | undefined;
    onSettled?: ((id: number) => void) | undefined;
    empty?: ReactNode;
};

const MOVE_MS = 450;

type Tween = { from: DicePose; to: DicePose; start: number };
// noises : chocs pas encore entendus ; start : départ des dés, une fois secoués
type Playback = { t: YamsThrow; start: number; count: number; noises: DiceNoise[] };
const NOISE_EVENTS = {felt: "dieFelt", wood: "dieWood", clack: "dieClack"} as const;
// un choc manqué (onglet caché) ne sonne pas après coup
const LATE_FRAMES = 5;

type Stage = {
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.OrthographicCamera;
    dice: THREE.Mesh[];
    // où va chaque dé (pour ne bouger que ce qui change)
    targets: (string | null)[];
    tweens: Map<number, Tween>;
    play: Playback | null;
    frame: number | null;
    wake: () => void;
    // dés du joueur (couleurs de la boutique)
    dress: (skin: DiceSkin) => void;
};

const poseOf = (mesh: THREE.Mesh): DicePose =>
    [mesh.position.x, mesh.position.y, mesh.position.z, mesh.quaternion.x, mesh.quaternion.y, mesh.quaternion.z, mesh.quaternion.w];

// pose d'un dé ; vu d'en haut, un dé en l'air paraît un peu plus gros
function place(mesh: THREE.Mesh, p: ArrayLike<number>, at = 0) {
    mesh.position.set(p[at]!, p[at + 1]!, p[at + 2]!);
    mesh.quaternion.set(p[at + 3]!, p[at + 4]!, p[at + 5]!, p[at + 6]!);
    mesh.scale.setScalar(1 + Math.max(0, p[at + 1]! - 0.5) * 0.09);
}

const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();

// entre deux poses (t de 0 à 1)
function blend(mesh: THREE.Mesh, a: ArrayLike<number>, ai: number, b: ArrayLike<number>, bi: number, t: number) {
    const lerp = (k: number) => a[ai + k]! + (b[bi + k]! - a[ai + k]!) * t;
    qa.set(a[ai + 3]!, a[ai + 4]!, a[ai + 5]!, a[ai + 6]!);
    qb.set(b[bi + 3]!, b[bi + 4]!, b[bi + 5]!, b[bi + 6]!);
    qa.slerp(qb, t);
    place(mesh, [lerp(0), lerp(1), lerp(2), qa.x, qa.y, qa.z, qa.w]);
}

function createStage(canvas: HTMLCanvasElement, count: number, skin: DiceSkin): Stage {
    const renderer = new THREE.WebGLRenderer({canvas, alpha: true, antialias: true});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    // reflets (dés en or) : une pièce éclairée, simulée
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.5;
    pmrem.dispose();

    const camera = new THREE.OrthographicCamera(-TABLE_W / 2, TABLE_W / 2, TABLE_D / 2, -TABLE_D / 2, 0.1, 100);
    camera.position.set(0, 30, 0);
    camera.up.set(0, 0, -1);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.8);
    sun.position.set(-4, 14, -3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {left: -9, right: 9, top: 7, bottom: -7, near: 1, far: 40});
    sun.shadow.radius = 4;
    scene.add(sun);
    // le tapis ne se dessine pas (il est en CSS dessous) : il ne reçoit que les ombres
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(TABLE_W, TABLE_D), new THREE.ShadowMaterial({opacity: 0.4}));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const geometry = new RoundedBoxGeometry(1, 1, 1, 4, 0.13);
    const dice = Array.from({length: count}, (_, i) => {
        const mesh = new THREE.Mesh(geometry, diceMaterials(skin));
        mesh.castShadow = true;
        mesh.visible = false;
        mesh.userData.index = i;
        scene.add(mesh);
        return mesh;
    });

    const stage: Stage = {
        renderer, scene, camera, dice, targets: dice.map(() => null), tweens: new Map(), play: null, frame: null, wake: () => undefined,
        dress: skin => {
            for (const mesh of dice) mesh.material = diceMaterials(skin);
            stage.wake();
        },
    };
    return stage;
}

export default function DiceTable3D({dice, kept, throw: shot, poses, skin, felt, onToggle, onSettled, empty}: DiceTable3DProps) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const stage = useRef<Stage | null>(null);
    // lancer déjà rejoué (undefined : pas encore de rendu, le lancer en cours est posé sans être rejoué)
    const played = useRef<number | null | undefined>(undefined);
    const settled = useRef(onSettled);
    const toggle = useRef(onToggle);
    useEffect(() => {
        settled.current = onSettled;
        toggle.current = onToggle;
    });

    // La scène : créée une fois, redessinée tant que quelque chose bouge
    useEffect(() => {
        const el = canvas.current!;
        const s = createStage(el, dice.length, skin);
        stage.current = s;
        const tick = (now: number) => {
            s.frame = null;
            let moving = false;
            if (s.play) {
                const {t, start, count} = s.play;
                const frames = t.frames.length / 7 / count;
                const f = Math.max(0, (now - start) / 1000 * THROW_FPS);
                const i = Math.min(Math.floor(f), frames - 1), next = Math.min(i + 1, frames - 1);
                t.dice.forEach((d, k) => blend(s.dice[d]!, t.frames, (i * count + k) * 7, t.frames, (next * count + k) * 7, f - i));
                // dans la main : les dés tremblent sur place
                if (now < start) {
                    t.dice.forEach((d, k) => {
                        const mesh = s.dice[d]!;
                        mesh.position.x += Math.sin(now / 23 + k * 2) * 0.2;
                        mesh.position.z += Math.cos(now / 19 + k * 3) * 0.2;
                        mesh.rotateX(Math.sin(now / 27 + k) * 0.35);
                    });
                }
                while (s.play.noises.length > 0 && s.play.noises[0]!.frame <= f) {
                    const noise = s.play.noises.shift()!;
                    if (f - noise.frame <= LATE_FRAMES) sound.game(NOISE_EVENTS[noise.kind], noise.force);
                }
                if (f >= frames - 1) {
                    s.play = null;
                    settled.current?.(t.id);
                } else moving = true;
            }
            for (const [i, tween] of s.tweens) {
                const k = Math.min(1, (now - tween.start) / MOVE_MS);
                blend(s.dice[i]!, tween.from, 0, tween.to, 0, 1 - (1 - k) ** 3);
                if (k >= 1) s.tweens.delete(i);
                else moving = true;
            }
            s.renderer.render(s.scene, s.camera);
            if (moving) s.frame = requestAnimationFrame(tick);
        };
        s.wake = () => {
            s.frame ??= requestAnimationFrame(tick);
        };
        const resize = () => {
            s.renderer.setSize(el.clientWidth, el.clientHeight, false);
            s.wake();
        };
        const observer = new ResizeObserver(resize);
        observer.observe(el);
        resize();

        // Cliquer sur un dé : le garder ou le rendre
        const hit = (e: PointerEvent) => {
            const rect = el.getBoundingClientRect();
            const ray = new THREE.Raycaster();
            ray.setFromCamera(new THREE.Vector2((e.clientX - rect.left) / rect.width * 2 - 1, -(e.clientY - rect.top) / rect.height * 2 + 1), s.camera);
            const found = ray.intersectObjects(s.dice.filter(d => d.visible))[0];
            return found ? found.object.userData.index as number : null;
        };
        const move = (e: PointerEvent) => {
            el.style.cursor = toggle.current && !s.play && hit(e) !== null ? "pointer" : "";
        };
        const click = (e: PointerEvent) => {
            const i = toggle.current && !s.play ? hit(e) : null;
            if (i !== null) toggle.current?.(i);
        };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerup", click);
        return () => {
            observer.disconnect();
            el.removeEventListener("pointermove", move);
            el.removeEventListener("pointerup", click);
            if (s.frame !== null) cancelAnimationFrame(s.frame);
            s.dice[0]?.geometry.dispose();
            s.renderer.dispose();
            stage.current = null;
        };
        // la scène ne dépend pas des dés : ils sont mis à jour plus bas
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(loadDiceSamples, []);

    // Les dés de ce joueur
    useEffect(() => {
        const s = stage.current;
        if (!s) return;
        s.dress(skin);
    }, [skin]);

    // Un nouveau lancer à rejouer, ou des dés qui changent de place (gardés, rendus, nouveau tour)
    const key = JSON.stringify([shot?.id ?? null, dice, kept, poses ?? null]);
    useEffect(() => {
        const s = stage.current;
        if (!s) return;
        const now = performance.now();
        const fresh = shot && played.current !== undefined && played.current !== shot.id;
        const first = played.current === undefined;
        played.current = shot?.id ?? null;
        dice.forEach((value, i) => {
            const mesh = s.dice[i]!;
            const thrown = fresh && shot.dice.includes(i);
            if (value === 0 || thrown) {
                mesh.visible = !thrown ? false : mesh.visible;
                s.targets[i] = null;
                s.tweens.delete(i);
                return;
            }
            const to = kept[i] ? rackPose(i, value) : poses?.[i]?.length === 7 ? poses[i]! : rackPose(i, value);
            const target = to.join();
            if (target === s.targets[i]) return;
            s.targets[i] = target;
            if (!mesh.visible || first) {
                mesh.visible = true;
                place(mesh, to);
            } else s.tweens.set(i, {from: poseOf(mesh), to, start: now});
        });
        if (fresh) {
            const count = shot.dice.length;
            for (const [k, d] of shot.dice.entries()) {
                s.dice[d]!.visible = true;
                place(s.dice[d]!, shot.frames, k * 7);
                s.targets[d] = poses?.[d]?.join() ?? null;
            }
            s.play = {t: shot, start: now + SHAKE_MS, count, noises: diceNoises(shot)};
            sound.game("shake");
        } else if (first && shot) settled.current?.(shot.id);
        s.wake();
        // `key` résume les dés, les places et le lancer
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);

    return (
        <div className="dice-table" style={felt ? feltVars(felt) : undefined}>
            {[12.5, 25, 37.5, 50, 62.5, 75, 87.5].flatMap(x => [
                <i key={`t${x}`} className="dice-sight" style={{left: `${x}%`, top: "calc(var(--rail) / 2)"}}/>,
                <i key={`b${x}`} className="dice-sight" style={{left: `${x}%`, top: "calc(100% - var(--rail) / 2)"}}/>,
            ])}
            <div className="dice-felt">
                <span className="dice-felt-print" aria-hidden>Yams</span>
                <span className="dice-rack" aria-hidden>dés gardés</span>
                {dice.every(d => d === 0) && empty && <p className="dice-empty">{empty}</p>}
                <canvas ref={canvas} className="dice-canvas" aria-hidden/>
            </div>
            {onToggle && (
                <div className="dice-keys">
                    {dice.map((d, i) => d > 0 && (
                        <button key={i} type="button" aria-pressed={kept[i]} onClick={() => onToggle(i)}>
                            {kept[i] ? `Rendre le dé ${d}` : `Garder le dé ${d}`}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
