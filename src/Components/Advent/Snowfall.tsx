/**
 * Neige qui tombe sur toute la page (calendrier de l'avent) : de simples points blancs, plus ou moins gros,
 * qui descendent en se balançant. Un canvas plein écran au-dessus du décor, qui laisse passer les clics.
 * Avec « réduire les animations » (prefers-reduced-motion), la neige reste immobile.
 */

import {useEffect, useRef} from "react";

type Flake = { x: number; y: number; r: number; vy: number; phase: number; sway: number };

const rand = (min: number, max: number) => min + Math.random() * (max - min);

export default function Snowfall({className = ""}: { className?: string }) {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d");
        if (!canvas || !ctx) return;
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        let flakes: Flake[] = [];
        let w = 0;
        let h = 0;
        let frame = 0;
        let last = performance.now();

        // les gros flocons, plus proches, tombent plus vite
        const spawn = (anywhere: boolean): Flake => {
            const r = rand(0.8, 3.2);
            return {x: rand(0, w), y: anywhere ? rand(0, h) : rand(-20, -4), r, vy: 18 + r * 16, phase: rand(0, Math.PI * 2), sway: rand(0.4, 1.2)};
        };

        const draw = () => {
            ctx.clearRect(0, 0, w, h);
            ctx.fillStyle = "#ffffff";
            for (const f of flakes) {
                ctx.globalAlpha = Math.min(0.95, 0.4 + f.r * 0.18);
                ctx.beginPath();
                ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
                ctx.fill();
            }
        };

        const resize = () => {
            const dpr = window.devicePixelRatio || 1;
            w = canvas.clientWidth;
            h = canvas.clientHeight;
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            flakes = Array.from({length: Math.max(60, Math.round((w * h) / 7000))}, () => spawn(true));
            draw();
        };

        const loop = (now: number) => {
            const dt = Math.min((now - last) / 1000, 0.05);
            last = now;
            for (const f of flakes) {
                f.phase += f.sway * dt;
                f.y += f.vy * dt;
                f.x += Math.sin(f.phase) * 16 * dt;
                if (f.y > h + 6) Object.assign(f, spawn(false));
            }
            draw();
            frame = requestAnimationFrame(loop);
        };

        const observer = new ResizeObserver(resize);
        observer.observe(canvas);
        resize();
        if (!still) frame = requestAnimationFrame(loop);
        return () => {
            cancelAnimationFrame(frame);
            observer.disconnect();
        };
    }, []);

    return <canvas ref={canvasRef} className={`advent-snow ${className}`} aria-hidden/>;
}
