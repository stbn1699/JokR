import {useEffect, useSyncExternalStore} from "react";
import {attachBus, audioBus, canSchedule, FX, INSTRUMENTS, pick, resumeBus, setLevel, setReverb, vary, wakeBus} from "./soundEngine.ts";
import {type GameEvent, KitPlayer, KITS} from "./soundKits.ts";

/*
 * Effets sonores de JokR (instruments synthétisés : voir soundEngine.ts, kits : soundKits.ts ; vrais enregistrements du
 * billard : billardSamples.ts).
 *
 * - Scène : chaque jeu et chaque partie du site a son kit de sons. La scène vient de l'adresse (/playgame/SUDOKU,
 *   /hasard, /quizz...) ou d'un composant qui la déclare avec useSoundScene (jeu d'un niveau de saison, défi d'ami)
 * - sound.play("victory") : sons de l'interface et grands évènements, à la couleur de la scène
 * - sound.game("flag") : évènement d'un jeu, joué avec le kit de la scène
 * - installUiSounds() (main.tsx) branche les sons communs : clic sur un bouton ou un lien, case cochée, curseur,
 *   fenêtre qui s'ouvre ou se ferme, coup sur la grille d'un jeu (clic, glisser, clavier).
 *   data-sound="off" (sur l'élément ou un parent) le rend muet ; data-sound="<son>" joue ce son de l'interface.
 *   data-open-sound="<son>" sur une fenêtre : son joué à son ouverture (ex. victoire).
 *   Si le jeu joue lui-même un son pendant le même geste (sound.game), le son générique du coup est annulé.
 * - Rien ne sonne si les sons sont coupés, si l'onglet est caché ou avant le premier geste du joueur
 *   (le navigateur refuse alors de jouer du son)
 * - Paramètres sonores retenus dans le navigateur (fenêtre du menu du compte, voir SoundSettingsDialog) : sons
 *   activés, volume général, et pour chaque catégorie (interface : clics, cases, curseurs, fenêtres ; jeu : tout le
 *   reste, coups, victoires, gains, notifications) activée ou non et son volume. useSoundSettings / setSoundSettings
 */

export type SoundName =
    | "click" | "tap" | "toggle" | "toggleOn" | "toggleOff" | "slider" | "open" | "close" | "expand" | "back"
    | "notify" | "achievement" | "victory" | "levelUp" | "coin" | "xp" | "slam" | "reward" | "error";

const STORAGE_KEY = "jokr-sound-settings";
// ancienne option (sons oui / non), reprise une fois
const LEGACY_KEY = "jokr-sounds";
// volume de sortie à 100 %
const VOLUME = 0.75;

// ---------- Paramètres ----------

// volumes de 0 à 1
export type SoundSettings = { enabled: boolean; volume: number; ui: boolean; uiVolume: number; game: boolean; gameVolume: number };

export const DEFAULT_SOUND_SETTINGS: SoundSettings = {enabled: true, volume: 0.8, ui: true, uiVolume: 0.7, game: true, gameVolume: 0.9};

const unit = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback);
const flag = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);

function readSettings(): SoundSettings {
    const d = DEFAULT_SOUND_SETTINGS;
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return {...d, enabled: localStorage.getItem(LEGACY_KEY) !== "0"};
        const s = JSON.parse(raw) as Partial<Record<keyof SoundSettings, unknown>>;
        return {
            enabled: flag(s.enabled, d.enabled), volume: unit(s.volume, d.volume),
            ui: flag(s.ui, d.ui), uiVolume: unit(s.uiVolume, d.uiVolume),
            game: flag(s.game, d.game), gameVolume: unit(s.gameVolume, d.gameVolume),
        };
    } catch {
        return d;
    }
}

let settings = readSettings();
const listeners = new Set<() => void>();

const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => {
        listeners.delete(l);
    };
};

export const useSoundSettings = () => useSyncExternalStore(subscribe, () => settings, () => DEFAULT_SOUND_SETTINGS);

export function setSoundSettings(patch: Partial<SoundSettings>) {
    settings = {...settings, ...patch};
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
        localStorage.removeItem(LEGACY_KEY);
    } catch {
        // stockage indisponible : les réglages valent pour cette page
    }
    listeners.forEach(l => l());
}

export const useSoundEnabled = () => useSoundSettings().enabled;

export function setSoundEnabled(on: boolean) {
    setSoundSettings({enabled: on});
    if (on) sound.play("toggleOn");
}

// Sons de l'interface (le reste est « jeu »)
const UI_SOUNDS = new Set<string>(["click", "tap", "toggle", "toggleOn", "toggleOff", "slider", "open", "close", "expand", "back"]);

// ---------- Scènes ----------

const players = new Map<string, KitPlayer>();
const declared: string[] = [];

function player(scene: string): KitPlayer {
    let p = players.get(scene);
    if (!p) {
        p = new KitPlayer(KITS[scene] ?? KITS.ui!);
        players.set(scene, p);
    }
    return p;
}

// Scène d'après l'adresse
export function sceneFromPath(path: string): string {
    const game = /^\/(?:playgame|defi|niveaux)\/([A-Z]+)/.exec(path)?.[1];
    if (game && KITS[game]) return game;
    if (path.startsWith("/hasard")) return "casino";
    if (path.startsWith("/quizz")) return "quizz";
    if (path.startsWith("/boutique") || path.startsWith("/personnaliser")) return "shop";
    if (path.startsWith("/calendrieravent")) return "advent";
    if (path.startsWith("/saison")) return "season";
    if (path.startsWith("/niveaux")) return "levels";
    if (path.startsWith("/multijoueur")) return "multi";
    if (/^\/(?:social|joueur|profile|succes|classements)/.test(path)) return "social";
    return "ui";
}

const currentScene = () => declared[declared.length - 1] ?? sceneFromPath(window.location.pathname);

/** Déclare la scène sonore tant que le composant est affiché (ex. code du jeu d'un niveau de saison). */
export function useSoundScene(scene: string | null | undefined) {
    useEffect(() => {
        if (!scene || !KITS[scene]) return;
        declared.push(scene);
        return () => {
            const i = declared.lastIndexOf(scene);
            if (i >= 0) declared.splice(i, 1);
        };
    }, [scene]);
}

// ---------- Lecture ----------

// Un même son rejoué trop vite (rafale de clics, pluie de pièces) est ignoré
const MIN_GAP_MS: Record<string, number> = {
    click: 30, tap: 30, slider: 25, open: 150, close: 150, coin: 45, xp: 40, notify: 400, levelUp: 800, victory: 1500,
    achievement: 600, reward: 800, move: 25, drag: 28, key: 20, ball: 30, collide: 20, rail: 25, pocket: 0, wheelTick: 20, tick: 200,
    hit: 0, near: 0, miss: 0, peg: 20, card: 40, chip: 40, drawHit: 0, drawMiss: 0, reelStop: 0,
    cardSlide: 85, cardPlace: 40, dieFelt: 15, dieWood: 15, dieClack: 15,
};
const lastPlayed = new Map<string, number>();

// Prépare le son ; null si les sons (ou sa catégorie) sont coupés, l'onglet caché, le son rejoué trop vite ou pas encore de geste
function ready(name: string, category: "ui" | "game"): KitPlayer | null {
    const s = settings;
    const on = category === "ui" ? s.ui : s.game;
    const volume = category === "ui" ? s.uiVolume : s.gameVolume;
    if (!s.enabled || !on || volume <= 0 || s.volume <= 0 || document.hidden) return null;
    const now = performance.now();
    if (now - (lastPlayed.get(name) ?? -Infinity) < (MIN_GAP_MS[name] ?? 60)) return null;
    if (!userActivated()) return null;
    const bus = audioBus(VOLUME);
    if (!bus) return null;
    resumeBus();
    if (!canSchedule(bus)) return null;
    lastPlayed.set(name, now);
    // volumes au carré : le curseur suit mieux ce que l'oreille entend
    bus.out.gain.value = VOLUME * s.volume * s.volume;
    setLevel(volume * volume);
    attachBus(bus);
    const p = player(currentScene());
    setReverb(p.kit.reverb);
    return p;
}

function userActivated(): boolean {
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    return ua ? ua.hasBeenActive : true;
}

const safely = (fn: () => void) => {
    try {
        fn();
    } catch {
        // son raté : jamais grave
    }
};

// Interface : la mélodie des clics est commune à tout le site, l'instrument change selon la scène
const ui = () => player("ui");

const UI: Record<SoundName, (k: KitPlayer, arg?: number) => void> = {
    click: k => INSTRUMENTS[k.kit.ui]({f: ui().f(ui().walker.next()), vel: vary(0.4, 0.2)}),
    tap: () => INSTRUMENTS.wood({f: ui().f(ui().walker.next(), -1), vel: vary(0.45, 0.2)}),
    toggle: k => k.arp([0, 4], {step: 0.05, vel: 0.4, inst: k.kit.ui, octave: 1}),
    toggleOn: k => k.arp([2, 4], {step: 0.05, vel: 0.45, inst: k.kit.ui, octave: 1}),
    toggleOff: k => k.arp([4, 2], {step: 0.05, vel: 0.35, inst: k.kit.ui, octave: 1}),
    expand: k => k.arp([0, 2, 4], {step: 0.035, vel: 0.35, inst: k.kit.ui, octave: 1}),
    back: k => k.arp([4, 0], {step: 0.05, vel: 0.35, inst: k.kit.ui}),
    // arg : position du curseur (0 à 1)
    slider: (k, x = 0.5) => INSTRUMENTS[k.kit.ui]({f: ui().f(Math.round(x * 10) - 4), vel: 0.25}),
    open: k => {
        FX.whoosh(true, 0.035);
        const d = pick([0, 1, 2]);
        k.arp([d, d + 2, d + 4], {at: 0.03, step: 0.02, vel: 0.22, inst: k.kit.ui, octave: 1});
    },
    close: k => {
        FX.whoosh(false, 0.025);
        k.play(0, {vel: 0.2, inst: k.kit.ui, octave: 1});
    },
    notify: k => pick([
        () => k.arp([4, 7], {step: 0.12, vel: 0.6, inst: "bell"}),
        () => k.arp([7, 4, 9], {step: 0.09, vel: 0.55, inst: "celesta"}),
        () => k.arp([2, 4, 7], {step: 0.08, vel: 0.55, inst: "kalimba", octave: 1}),
    ])(),
    // arg : palier du succès (0 bronze → 3 le plus haut)
    achievement: (k, tier = 1) => {
        const notes = [[0, 4, 7], [0, 4, 7, 9], [0, 4, 7, 9, 12], [0, 2, 4, 7, 9, 12, 14]][Math.max(0, Math.min(3, tier))]!;
        k.arp(notes, {step: 0.07, vel: 0.6, inst: "celesta", octave: 1});
        INSTRUMENTS.bell({f: k.f(notes[notes.length - 1]!, 1), at: notes.length * 0.07, vel: 0.45});
        FX.sparkle(0.25, 4 + tier * 2);
    },
    victory: k => fanfare(k),
    levelUp: k => {
        FX.slide(300, 1200, 0.35, 0, 0.05, "triangle");
        k.arp([0, 2, 4, 7], {at: 0.28, step: 0.06, vel: 0.65, inst: "bell"});
        k.arp([0, 4, 7], {at: 0.55, step: 0.01, vel: 0.35, inst: "pad", octave: -1});
        FX.sparkle(0.5, 6);
    },
    // Pièces et billes d'XP qui arrivent dans le header : une gamme qui monte
    coin: k => INSTRUMENTS.clink({f: k.f(k.walker.up(), -1), vel: 0.55}),
    xp: k => INSTRUMENTS.celesta({f: k.f(k.walker.up(), 1), vel: 0.35}),
    slam: k => {
        FX.thump(0.4, 0, 160);
        k.play(7, {at: 0.02, vel: 0.5, inst: "bell"});
        FX.sparkle(0.08, 3);
    },
    reward: k => {
        for (let i = 0; i < 7; i++) INSTRUMENTS.clink({f: vary(900 + i * 90, 0.05), at: i * 0.055, vel: 0.6});
        k.arp([0, 4, 7, 12], {at: 0.35, step: 0.06, vel: 0.55, inst: "bell"});
    },
    error: k => k.run("error"),
};

// Fanfare de victoire, à l'instrument du jeu, avec un motif tiré au hasard : [degré, moment]
const FANFARES: [number, number][][] = [
    [[0, 0], [2, 0.1], [4, 0.2], [7, 0.3]],
    [[4, 0], [2, 0.09], [4, 0.18], [7, 0.3], [9, 0.4]],
    [[0, 0], [4, 0.12], [2, 0.2], [7, 0.32]],
    [[7, 0], [4, 0.08], [2, 0.16], [4, 0.24], [9, 0.36]],
    [[0, 0], [2, 0.08], [4, 0.16], [2, 0.24], [7, 0.36]],
];

function fanfare(k: KitPlayer) {
    const motif = pick(FANFARES);
    const shift = pick([0, 0, 2, -1]);
    motif.forEach(([d, at]) => k.play(d + shift, {at, vel: 0.7, inst: k.kit.fanfare.lead, dur: 0.3}));
    const end = motif[motif.length - 1]![1] + 0.12;
    [0, 2, 4].forEach(d => k.play(d + shift, {at: end, vel: 0.4, inst: k.kit.fanfare.bed, octave: -1, dur: 1.4}));
    k.play(7 + shift, {at: end, vel: 0.5, inst: "bell", octave: 1});
    FX.sparkle(end, 8);
}

// Son générique d'un coup sur la grille, annulé si le jeu joue son propre son pendant le même geste
let pendingMove: number | undefined;

// Joué juste après les gestionnaires du jeu, qui peuvent le remplacer par leur propre son
function deferGeneric(event: GameEvent, arg?: number) {
    window.clearTimeout(pendingMove);
    pendingMove = window.setTimeout(() => sound.game(event, arg), 0);
}

export const sound = {
    play(name: SoundName, arg?: number) {
        const k = ready(name, UI_SOUNDS.has(name) ? "ui" : "game");
        if (k) safely(() => UI[name](k, arg));
    },

    game(event: GameEvent, arg?: number) {
        window.clearTimeout(pendingMove);
        pendingMove = undefined;
        const k = ready(event, "game");
        if (k) safely(() => k.run(event, arg));
    },
};

/** Tic-tac des dernières secondes d'un compte à rebours (`msLeft`), tant que `active`. */
export function useCountdownTicks(msLeft: number, active: boolean, from = 5) {
    const seconds = Math.ceil(msLeft / 1000);
    useEffect(() => {
        if (active && seconds > 0 && seconds <= from) sound.game("tick", seconds);
    }, [seconds, active, from]);
}

/** Résultat d'une mise au Hasard : perdu, petit gain, beau gain ou jackpot selon le rapport gain / mise. */
export function playPayout(payout: number, bet: number) {
    if (payout <= 0) return sound.game("lost");
    const ratio = bet > 0 ? payout / bet : 1;
    if (ratio >= 20) return sound.game("bigWin");
    sound.game("win", ratio >= 5 ? 3 : ratio >= 1.5 ? 2 : 1);
}

// ---------- Sons communs de l'interface ----------

const CLICKABLE = "button, a[href], [role=button], [role=menuitem], [role=menuitemcheckbox], [role=tab], [role=option], [role=switch], summary, select, input[type=checkbox], input[type=radio], input[type=submit], input[type=button]";
const DIALOG = "[role=dialog], [role=alertdialog], .modal-overlay";
// Plateau d'un jeu : un appui y est un coup
const BOARD = ".puzzle-layout .game, [data-sound-board]";
// Ce qui ressemble à une case quand on glisse dessus
const CELL = "[role=gridcell], .cell, [data-cell], button, td, g, rect, circle, path";
const TEXT_FIELD = "textarea, [contenteditable=true], input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit])";
const isSoundName = (s: string): s is SoundName => s in UI;

function soundOverride(el: Element): string | null {
    return el.closest<HTMLElement>("[data-sound]")?.dataset.sound ?? null;
}

const inBoard = (el: Element) => !!el.closest(BOARD) && !el.closest("a[href], .daily-label, h1, .title");
const isGameScene = () => /^[A-Z]+$/.test(currentScene());

function onClick(e: MouseEvent) {
    const target = e.target instanceof Element ? e.target.closest(CLICKABLE) : null;
    if (!target) return;
    if ((target as HTMLButtonElement).disabled || target.getAttribute("aria-disabled") === "true") return;
    const override = soundOverride(target);
    if (override === "off") return;
    if (override && isSoundName(override)) return sound.play(override);
    // bouton du plateau : son du coup (les autres cases sonnent dès l'appui, voir onPointerDown)
    if (inBoard(target)) return deferGeneric("move");

    // Panneau de chiffres ou de couleurs d'un jeu : chaque bouton a sa note
    const panel = isGameScene() ? target.closest(".puzzle-layout .options, [data-sound-panel]") : null;
    if (panel) {
        const buttons = [...panel.querySelectorAll("button")];
        return sound.game("select", Math.max(0, buttons.indexOf(target as HTMLButtonElement)));
    }

    const input = target instanceof HTMLInputElement ? target : null;
    if (input && (input.type === "checkbox" || input.type === "radio")) return sound.play(input.checked ? "toggleOn" : "toggleOff");
    const checked = target.getAttribute("aria-checked") ?? target.getAttribute("aria-pressed");
    // l'état change après le clic : « true » maintenant = on va décocher
    if (checked !== null) return sound.play(checked === "true" ? "toggleOff" : "toggleOn");
    if (target.getAttribute("aria-expanded") === "false") return sound.play("expand");
    const label = `${target.getAttribute("aria-label") ?? ""} ${target.getAttribute("title") ?? ""} ${typeof target.className === "string" ? target.className : ""}`.toLowerCase();
    if (/fermer|close|annuler|retour|back/.test(label)) return sound.play("back");
    if (target.matches("a[href], [role=tab]")) return sound.play("tap");
    sound.play("click");
}

// Appui sur la grille d'un jeu : son du coup (sauf si le jeu joue le sien), puis glisser de case en case
let dragging = false;
let lastCell: Element | null = null;

function onPointerDown(e: PointerEvent) {
    const target = e.target instanceof Element ? e.target : null;
    if (!target || !inBoard(target) || soundOverride(target) === "off") return;
    if ((target.closest("button") as HTMLButtonElement | null)?.disabled) return;
    dragging = true;
    lastCell = target.closest(CELL);
    // un bouton sonne au clic (voir onClick)
    if (!target.closest("button")) deferGeneric("move");
}

function onPointerMove(e: PointerEvent) {
    if (!dragging || e.buttons === 0) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || !inBoard(el)) return;
    const cell = el.closest(CELL);
    if (!cell || cell === lastCell) return;
    lastCell = cell;
    sound.game("drag");
}

function onPointerUp() {
    dragging = false;
    lastCell = null;
}

// Clavier pendant une partie : chiffres, lettres, effacer
function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || !isGameScene()) return;
    const t = e.target instanceof Element ? e.target : null;
    if (t?.closest(DIALOG)) return;
    if (t?.matches(TEXT_FIELD) && !inBoard(t)) return;
    if (/^[1-9]$/.test(e.key)) return deferGeneric("key", Number(e.key));
    if (/^\p{L}$/u.test(e.key)) return deferGeneric("key");
    if (e.key === "Backspace" || e.key === "Delete") deferGeneric("erase");
}

let installed = false;

export function installUiSounds() {
    if (installed || typeof document === "undefined") return;
    installed = true;

    // iPhone : le son interrompu ne repart que pendant un geste (au doigt, l'appui n'en est pas un, le relâchement si)
    const wake = () => wakeBus(VOLUME);
    for (const type of ["pointerup", "touchend", "click", "keydown"]) document.addEventListener(type, wake, {capture: true, passive: true});
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) resumeBus();
    });

    document.addEventListener("click", onClick, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointermove", onPointerMove, true);
    document.addEventListener("pointerup", onPointerUp, true);
    document.addEventListener("pointercancel", onPointerUp, true);
    document.addEventListener("keydown", onKeyDown, true);

    // Curseurs : la note suit la position
    document.addEventListener("input", e => {
        const t = e.target;
        if (!(t instanceof HTMLInputElement) || t.type !== "range" || soundOverride(t) === "off") return;
        const min = Number(t.min || 0), max = Number(t.max || 100);
        sound.play("slider", max > min ? (Number(t.value) - min) / (max - min) : 0.5);
    }, true);

    // Fenêtres (popups) qui s'ouvrent et se ferment
    const soundOf = (dialog: Element, fallback: SoundName): SoundName | null => {
        const override = (dialog as HTMLElement).dataset.openSound ?? soundOverride(dialog);
        if (override === "off") return null;
        return override && isSoundName(override) ? override : fallback;
    };
    new MutationObserver(records => {
        for (const r of records) {
            for (const node of r.addedNodes) {
                if (!(node instanceof Element)) continue;
                const dialog = node.matches(DIALOG) ? node : node.querySelector(DIALOG);
                const name = dialog && soundOf(dialog, "open");
                if (name) return sound.play(name);
            }
            for (const node of r.removedNodes) {
                if (!(node instanceof Element)) continue;
                const dialog = node.matches(DIALOG) ? node : node.querySelector(DIALOG);
                // une fenêtre au son spécial (victoire...) se ferme sans bruit
                if (dialog && soundOf(dialog, "close") === "close") return sound.play("close");
            }
        }
    }).observe(document.body, {childList: true, subtree: true});
}
