import type {Recap} from "../../../backend/src/utils/recap.ts";
import {jokerImage, JOKERS} from "./recapJokers.ts";
import {jokerStats} from "./recapText.ts";

/*
 * Image du Joker à partager : 1080 × 1920 (format story), dessinée dans un canvas.
 * Dessus : le Joker, ses chiffres, le pseudo si le joueur le veut, et le logo. Jamais le nom d'un·e ami·e.
 */

const W = 1080, H = 1920;
const CREAM = "#f4e5cb", INK = "#17120f", GOLD = "#d9a520";
const FONT = "'Josefin Slab', Rockwell, serif";

const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Image illisible : ${src.slice(0, 60)}`));
    img.src = src;
});

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, `${color}00`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
}

// Texte centré, sur plusieurs lignes s'il est trop large ; renvoie le bas du texte
function lines(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, height: number): number {
    let line = "";
    for (const word of text.split(" ")) {
        const next = line ? `${line} ${word}` : word;
        if (line && ctx.measureText(next).width > width) {
            ctx.fillText(line, x, y);
            y += height;
            line = word;
        } else {
            line = next;
        }
    }
    ctx.fillText(line, x, y);
    return y + height;
}

// Plus grande taille de police qui tient dans `width`
function fit(ctx: CanvasRenderingContext2D, text: string, size: number, width: number) {
    do ctx.font = `700 ${size}px ${FONT}`;
    while (ctx.measureText(text).width > width && (size -= 4) > 28);
}

export async function drawJokerImage(recap: Recap, player: string | null): Promise<Blob> {
    const joker = JOKERS[recap.joker];
    const [art, logo] = await Promise.all([
        loadImage(jokerImage(recap.joker)), loadImage("/JokR_Logo_Full.svg"), document.fonts.load(`700 80px ${FONT}`),
    ]);
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Dessin impossible sur cet appareil");

    ctx.fillStyle = "#070b18";
    ctx.fillRect(0, 0, W, H);
    glow(ctx, 120, 200, 900, "#6d2b15");
    glow(ctx, 1000, 1200, 900, "#0b3c5d");

    // logo en haut, dans la zone que les stories ne recouvrent pas
    const logoH = 130, logoW = logoH * (logo.width / logo.height || 2);
    ctx.drawImage(logo, (W - logoW) / 2, 190, logoW, logoH);

    // la carte
    const card = {x: 130, y: 390, w: 820, h: 1200};
    ctx.shadowColor = "rgba(0, 0, 0, 0.6)";
    ctx.shadowBlur = 60;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(card.x, card.y, card.w, card.h, 48);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 8;
    ctx.strokeStyle = GOLD;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.drawImage(art, W / 2 - 230, card.y + 60, 460, 345);
    ctx.fillStyle = GOLD;
    fit(ctx, joker.name, 84, card.w - 100);
    ctx.fillText(joker.name, W / 2, card.y + 510);
    ctx.fillStyle = CREAM;
    ctx.font = `700 42px ${FONT}`;
    lines(ctx, joker.text, W / 2, card.y + 580, card.w - 160, 52);

    jokerStats(recap).forEach((s, i, all) => {
        const alone = i === all.length - 1 && i % 2 === 0;
        const x = alone ? W / 2 : card.x + card.w * (i % 2 === 0 ? 0.27 : 0.73);
        const y = card.y + 780 + Math.floor(i / 2) * 175;
        ctx.fillStyle = CREAM;
        fit(ctx, s.value, 72, card.w * 0.42);
        ctx.fillText(s.value, x, y);
        ctx.font = `700 38px ${FONT}`;
        ctx.globalAlpha = 0.85;
        ctx.fillText(s.label, x, y + 48);
        ctx.globalAlpha = 1;
    });

    ctx.fillStyle = CREAM;
    const signature = player ? `${player} · récap ${recap.year}` : `Récap ${recap.year}`;
    fit(ctx, signature, 46, card.w - 120);
    ctx.fillText(signature, W / 2, card.y + card.h - 50);

    return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error("Image impossible à créer"))), "image/png"));
}
