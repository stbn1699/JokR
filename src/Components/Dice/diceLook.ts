import * as THREE from "three";
import type {DiceSkin} from "../../Services/diceSkins.ts";
import {DIE_FACES} from "../../../backend/src/utils/yamsDice.ts";

/*
 * Matières des dés en 3D (voir DiceTable3D) : les faces de chaque dé sont dessinées dans un canvas
 * (dégradé, motif, points) selon ses dés de la boutique (`skin.look`), une fois par dés et par face.
 */

const SIZE = 256;
// points d'une face, sur une grille 3 × 3 (0 à 8)
const PIPS: Record<number, number[]> = {1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8]};
const PIP_AT = [0.25, 0.5, 0.75];
const PIP_R = 0.085;

// tirage fixe, pour que les motifs soient les mêmes partout
function seeded(seed: number) {
    return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function canvas() {
    const c = document.createElement("canvas");
    c.width = c.height = SIZE;
    return [c, c.getContext("2d")!] as const;
}

function paintPattern(ctx: CanvasRenderingContext2D, pattern: DiceSkin["look"]["pattern"], seed: number) {
    const r = seeded(seed);
    if (pattern === "marble") {
        ctx.lineCap = "round";
        for (let k = 0; k < 4; k++) {
            ctx.strokeStyle = `rgba(87, 83, 78, ${0.15 + r() * 0.2})`;
            ctx.lineWidth = 1 + r() * 3;
            ctx.beginPath();
            let x = r() * SIZE, y = 0;
            ctx.moveTo(x, y);
            while (y < SIZE) {
                x += (r() - 0.5) * 50;
                y += 15 + r() * 25;
                ctx.lineTo(x, y);
            }
            ctx.stroke();
        }
    } else if (pattern === "wood") {
        for (let y = 0; y < SIZE; y += 3 + r() * 6) {
            ctx.fillStyle = `rgba(60, 30, 10, ${0.05 + r() * 0.12})`;
            ctx.fillRect(0, y, SIZE, 1 + r() * 2);
        }
    } else if (pattern === "stars") {
        const glow = ctx.createRadialGradient(SIZE * 0.3, SIZE * 0.3, 0, SIZE * 0.3, SIZE * 0.3, SIZE * 0.6);
        glow.addColorStop(0, "rgba(167, 139, 250, 0.55)");
        glow.addColorStop(1, "rgba(167, 139, 250, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, SIZE, SIZE);
        for (let k = 0; k < 40; k++) {
            ctx.fillStyle = `rgba(255, 255, 255, ${0.4 + r() * 0.6})`;
            ctx.beginPath();
            ctx.arc(r() * SIZE, r() * SIZE, 0.5 + r() * 1.4, 0, Math.PI * 2);
            ctx.fill();
        }
    } else if (pattern === "lava") {
        for (let k = 0; k < 6; k++) {
            const x = r() * SIZE, y = r() * SIZE, rad = 20 + r() * 50;
            const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
            g.addColorStop(0, "rgba(249, 115, 22, 0.45)");
            g.addColorStop(1, "rgba(249, 115, 22, 0)");
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, SIZE, SIZE);
        }
    }
}

function pipColor(skin: DiceSkin, value: number, i: number) {
    if (value === 1 && skin.one) return skin.one;
    return skin.pips?.[(value + i) % skin.pips.length] ?? skin.look.pip;
}

// Une face : le fond (dégradé et motif) puis les points, creusés (ombre dedans, reflet au bord)
function faceTexture(skin: DiceSkin, value: number): THREE.CanvasTexture {
    const [c, ctx] = canvas();
    const {look} = skin;
    const bg = ctx.createLinearGradient(0, 0, SIZE, SIZE);
    bg.addColorStop(0, look.light);
    bg.addColorStop(1, look.dark);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, SIZE, SIZE);
    paintPattern(ctx, look.pattern, value * 97 + skin.id.length);
    for (const [i, p] of PIPS[value]!.entries()) {
        const x = PIP_AT[p % 3]! * SIZE, y = PIP_AT[Math.floor(p / 3)]! * SIZE, rad = PIP_R * SIZE;
        ctx.fillStyle = pipColor(skin, value, i);
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
        if (!look.glow) {
            const hollow = ctx.createRadialGradient(x - rad * 0.3, y - rad * 0.3, rad * 0.1, x, y, rad);
            hollow.addColorStop(0, "rgba(0, 0, 0, 0.35)");
            hollow.addColorStop(0.7, "rgba(0, 0, 0, 0)");
            hollow.addColorStop(1, "rgba(255, 255, 255, 0.25)");
            ctx.fillStyle = hollow;
            ctx.fill();
        }
    }
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

// Points seuls, sur du noir : ce qui brille (dés lumineux)
function glowTexture(skin: DiceSkin, value: number): THREE.CanvasTexture {
    const [c, ctx] = canvas();
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, SIZE, SIZE);
    for (const [i, p] of PIPS[value]!.entries()) {
        ctx.fillStyle = pipColor(skin, value, i);
        ctx.beginPath();
        ctx.arc(PIP_AT[p % 3]! * SIZE, PIP_AT[Math.floor(p / 3)]! * SIZE, PIP_R * SIZE, 0, Math.PI * 2);
        ctx.fill();
    }
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

const cache = new Map<string, THREE.Material[]>();

// Les six matières d'un dé, dans l'ordre des faces de la géométrie (+x, -x, +y, -y, +z, -z ; voir DIE_FACES)
export function diceMaterials(skin: DiceSkin): THREE.Material[] {
    const known = cache.get(skin.id);
    if (known) return known;
    const {look} = skin;
    const materials = DIE_FACES.map(face => new THREE.MeshStandardMaterial({
        map: faceTexture(skin, face.value),
        roughness: look.roughness,
        metalness: look.metalness ?? 0,
        transparent: look.opacity !== undefined,
        opacity: look.opacity ?? 1,
        ...(look.glow ? {emissive: new THREE.Color("#ffffff"), emissiveMap: glowTexture(skin, face.value), emissiveIntensity: 1.3} : {}),
    }));
    cache.set(skin.id, materials);
    return materials;
}
