import "./Die3D.scss";
import type {CSSProperties, Ref} from "react";
import type {DiceSkin} from "../../Services/diceSkins.ts";

/**
 * Dés en 3D (CSS) : un cube à six faces plates. Les faces opposées font 7, comme sur un vrai dé.
 * - DieCube : le cube seul, tourné par `transform`
 * - Die3D (par défaut) : un dé posé de biais, pour qu'on voie le dessus et un côté (vignettes de la boutique)
 * (Au Yams, les dés sont lancés en vraie 3D : voir DiceTable3D.)
 * La taille vient de la variable CSS --die (voir Die3D.scss).
 */

type Vec = [number, number, number];

// rotation du cube qui amène chaque face vers soi (autour de x puis de y)
const SHOW: Record<number, [number, number]> = {1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180]};

// place de chaque face sur le cube, et sa direction (x vers la droite, y vers le bas, z vers soi)
const FACES: { value: number; place: string; normal: Vec }[] = [
    {value: 1, place: "", normal: [0, 0, 1]},
    {value: 6, place: "rotateY(180deg)", normal: [0, 0, -1]},
    {value: 3, place: "rotateY(90deg)", normal: [1, 0, 0]},
    {value: 4, place: "rotateY(-90deg)", normal: [-1, 0, 0]},
    {value: 2, place: "rotateX(90deg)", normal: [0, -1, 0]},
    {value: 5, place: "rotateX(-90deg)", normal: [0, 1, 0]},
];
// points d'une face, sur une grille 3 × 3 (0 à 8)
const PIPS: Record<number, number[]> = {1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8]};
const PIP_AT = [22, 50, 78];

type DieCubeProps = {
    skin: DiceSkin;
    transform: string;
    // ombre de chaque face (0 : éclairée, 0.55 : dans l'ombre)
    shade: (value: number) => number;
    cubeRef?: Ref<HTMLSpanElement>;
};

export function DieCube({skin, transform, shade, cubeRef}: DieCubeProps) {
    return (
        <span ref={cubeRef} className="die3d-cube" style={{transform, "--core": skin.core} as CSSProperties}>
            <span className="die3d-core"/>
            <span className="die3d-core y"/>
            <span className="die3d-core x"/>
            {FACES.map(face => (
                <span key={face.value} className={`die3d-face ${skin.glow ? "glow" : ""}`}
                      style={{
                          transform: `${face.place} translateZ(calc(var(--die, 4rem) / 2))`, background: skin.face,
                          "--shade": shade(face.value).toFixed(3), "--rim": skin.rim ?? "rgba(255, 255, 255, 0.18)",
                      } as CSSProperties}>
                    {PIPS[face.value]!.map((p, i) => (
                        <i key={p} className="die3d-pip" style={{
                            left: `${PIP_AT[p % 3]}%`, top: `${PIP_AT[Math.floor(p / 3)]}%`,
                            background: face.value === 1 && skin.one ? skin.one : skin.pips?.[(face.value + i) % skin.pips.length] ?? skin.pip,
                            boxShadow: skin.glow ? `${skin.glow}, inset 0 0.06em 0.12em rgba(0, 0, 0, 0.35)` : undefined,
                        }}/>
                    ))}
                </span>
            ))}
        </span>
    );
}

// Dé de biais : on voit le dessus et le côté gauche, éclairés d'en haut à droite
const TILT_X = -24;
const TILT_Y = 28;
const LIGHT: Vec = [0.35, -0.8, 0.5];
const rad = (deg: number) => deg * Math.PI / 180;
const rotX = (a: number, [x, y, z]: Vec): Vec => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
const rotY = (a: number, [x, y, z]: Vec): Vec => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
const rotZ = (a: number, [x, y, z]: Vec): Vec => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];

export default function Die3D({value, skin, spin = -8}: { value: number; skin: DiceSkin; spin?: number }) {
    const [rx, ry] = SHOW[value] ?? SHOW[1]!;
    const length = Math.hypot(...LIGHT);
    const shade = (face: number) => {
        const normal = FACES.find(f => f.value === face)!.normal;
        const n = rotZ(rad(spin), rotX(rad(TILT_X), rotY(rad(TILT_Y), rotX(rad(rx), rotY(rad(ry), normal)))));
        const light = (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) / length;
        return Math.min(0.55, 0.5 - 0.5 * light);
    };
    return (
        <span className="die3d tilted" aria-hidden>
            <span className="die3d-shadow"/>
            <DieCube skin={skin} shade={shade}
                     transform={`rotateZ(${spin}deg) rotateX(${TILT_X}deg) rotateY(${TILT_Y}deg) rotateX(${rx}deg) rotateY(${ry}deg)`}/>
        </span>
    );
}
