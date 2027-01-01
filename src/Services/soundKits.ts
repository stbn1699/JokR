import {EJECT_MS, FALL_SHARE, fallMs} from "../Components/Multi/quatreMotion.ts";
import {RUB_MS, STRIKE_MS, type Stroke, STROKES} from "../Components/Multi/pencilStrokes.ts";
import type {DiscMaterial} from "./discStyles.ts";
import {DISC_TAKES} from "./discSamples.ts";
import {CARD_TAKES} from "./cardSamples.ts";
import {DICE_TAKES} from "./diceSamples.ts";
import {FIRE_TAKES} from "./fireSamples.ts";
import {ICE_TAKES} from "./iceSamples.ts";
import {PENCIL_TAKES} from "./pencilSamples.ts";
import {BILLARD_TAKES} from "./billardSamples.ts";
import {degree, FX, INSTRUMENTS, type InstrumentName, pick, playSample, SCALES, vary, Walker} from "./soundEngine.ts";

/*
 * Kits de sons : chaque jeu et chaque partie du site a son instrument, sa gamme, sa réverbération et ses effets.
 *
 * Un évènement (« move », « error », « win »...) joue d'abord l'effet propre au kit s'il en a un, sinon l'effet
 * commun (COMMON), fabriqué avec l'instrument et la gamme du kit : un même évènement sonne donc différemment dans
 * chaque jeu. Les notes suivent une mélodie (Walker) plutôt que de répéter le même son.
 */

// Jetons du quatre en ligne dans les matières de la boutique (discSounds.ts)
type StyledDisc = Exclude<DiscMaterial, "classic">;
type DiscEvent = `${StyledDisc}${"Drop" | "Eject" | "Release"}`;

export type GameEvent =
// tous les jeux
    | "move" | "select" | "drag" | "key" | "erase" | "undo" | "redo" | "reset" | "start" | "error" | "lose" | "complete"
    // Démineur
    | "reveal" | "flag" | "unflag" | "boom"
    // Mastermind
    | "peg" | "feedback"
    // mots
    | "valid" | "invalid" | "found" | "hit" | "near" | "miss"
    // Hasard
    | "chip" | "card" | "spin" | "reelStop" | "ball" | "win" | "bigWin" | "lost" | "drawHit" | "drawMiss" | "wheelTick"
    // Quizz
    | "correct" | "wrong" | "tick" | "timeUp" | "streak"
    // Multijoueur
    | "cross" | "circle" | "strike" | "rub" | "iceCross" | "iceCircle" | "iceStrike" | "iceMelt" | "fireCross" | "fireCircle" | "fireStrike" | "fireOut" | "drop" | "eject" | "release" | "align"
    | DiscEvent
    | "shake" | "dieFelt" | "dieWood" | "dieClack" | "dieKeep" | "combo" | "score" | "bonus"
    | "cardShuffle" | "cardSlide" | "cardPlace" | "chromoPlus" | "chromoSkip" | "chromoReverse" | "chromoWild" | "chromoLast" | "chromoOut" | "collide" | "rail" | "pocket" | "cue" | "break" | "turn"
    | "footKick" | "footClash" | "footWall" | "footGoal" | "footWhistle"
    // pages
    | "open" | "buy" | "claim" | "unlock";

export type Kit = {
    // instrument principal et instrument d'accent
    inst: InstrumentName;
    accent: InstrumentName;
    // note de départ (MIDI) et gamme
    root: number;
    scale: readonly number[];
    reverb: number;
    // instrument des clics de l'interface dans cette partie du site
    ui: InstrumentName;
    // fanfare de victoire : instrument de la mélodie et du fond
    fanfare: { lead: InstrumentName; bed: InstrumentName };
    fx?: Partial<Record<GameEvent, (k: KitPlayer, arg?: number) => void>>;
};

export class KitPlayer {
    readonly walker = new Walker();
    readonly kit: Kit;

    constructor(kit: Kit) {
        this.kit = kit;
    }

    f(d: number, octave = 0) {
        return degree(this.kit.root + octave * 12, this.kit.scale, d);
    }

    play(d: number, opts: { at?: number; vel?: number; inst?: InstrumentName; octave?: number; dur?: number } = {}) {
        INSTRUMENTS[opts.inst ?? this.kit.inst]({f: vary(this.f(d, opts.octave ?? 0), 0.004), at: opts.at, vel: opts.vel ?? 0.8, dur: opts.dur});
    }

    // Arpège rapide à partir d'un degré
    arp(degrees: number[], opts: { step?: number; at?: number; vel?: number; inst?: InstrumentName; octave?: number } = {}) {
        degrees.forEach((d, i) => this.play(d, {...opts, at: (opts.at ?? 0) + i * (opts.step ?? 0.07)}));
    }

    run(event: GameEvent, arg?: number) {
        const fn = this.kit.fx?.[event] ?? COMMON[event];
        fn?.(this, arg);
    }
}

// ---------- Effets communs, à la couleur du kit ----------

// Une carte de Chromo (prises : cardSamples.ts) ; le temps qu'elles chargent, un froissement synthétisé
function paper(family: keyof typeof CARD_TAKES, gain: number, at = 0) {
    if (playSample(`card-${family}`, CARD_TAKES[family], {gain, at, bright: 0.55})) return;
    INSTRUMENTS.card({f: 1, vel: vary(gain, 0.1), at});
}

// Un trait de crayon : une vraie prise, ou le grattement synthétisé si elle n'est pas chargée
function pencil(family: keyof typeof PENCIL_TAKES, {at, ms}: Pick<Stroke, "at" | "ms">, force: number) {
    const start = at / 1000, dur = ms / 1000;
    if (playSample(family, PENCIL_TAKES[family], {gain: 0.75 * force, at: start, fit: dur})) return;
    FX.scratch(start, dur, force, 1, family === "circle");
}

// La glace du morpion : la lame crisse le temps du trait ; sans les prises, un frottement clair et un tintement
function ice(family: "stroke" | "circle", {at, ms}: Pick<Stroke, "at" | "ms">, force = 1) {
    const start = at / 1000, dur = ms / 1000;
    if (!playSample(`ice-${family}`, ICE_TAKES[family], {gain: 0.6 * force, at: start, fit: dur + 0.12})) FX.scratch(start, dur, force, 1, family === "circle");
}

function iceBreak(family: "crack" | "shatter", gain: number, at: number) {
    if (!playSample(`ice-${family}`, ICE_TAKES[family], {gain, at})) FX.sparkle(at, family === "crack" ? 2 : 5);
}

// Le feu du morpion : la flamme souffle le temps du trait, puis crépite ; sans les prises, un souffle synthétisé
function fire(family: "stroke" | "circle" | "flare" | "crackle", gain: number, at: number, dur: number) {
    const fit = family === "stroke" || family === "circle" ? dur + 0.18 : undefined;
    if (!playSample(`fire-${family}`, FIRE_TAKES[family], {gain, at, fit}) && family !== "crackle") FX.scratch(at, dur, gain, 0.6, family === "circle");
}

// Un jeton de la boutique qui touche la grille : le choc du plastique dessous, plus discret, et sa matière par-dessus
const DISC_HIT: Record<StyledDisc, { thud: number; pitch: number; hit: (at: number, force: number) => void }> = {
    ice: {thud: 0.3, pitch: 1.35, hit: (at, force) => {
        discTake("icecube", 0.75 * force, at, () => FX.sparkle(at, 2));
        if (force > 0.7) iceBreak("crack", 0.3 * force, at);
    }},
    fire: {thud: 0.55, pitch: 0.75, hit: (at, force) => {
        if (force > 0.5) fire("flare", 0.45 * force, at, 0.3);
        fire("crackle", 0.5 * force, at + 0.04, 0.3);
    }},
    metal: {thud: 0.2, pitch: 1.2, hit: (at, force) => discTake("coin", 0.8 * force, at, () => FX.sparkle(at, 2))},
    biscuit: {thud: 0.45, pitch: 0.7, hit: (at, force) => discTake("crunch", 0.75 * force, at)},
    gem: {thud: 0.2, pitch: 1.4, hit: (at, force) => discTake("crystal", 0.6 * force, at, () => FX.sparkle(at, 3))},
};

function discTake(family: keyof typeof DISC_TAKES, gain: number, at: number, fallback?: () => void) {
    if (!playSample(`disc-${family}`, DISC_TAKES[family], {gain, at})) fallback?.();
}

// Les trois sons d'une matière, calés sur les mêmes durées que ceux du plastique (drop, eject, release)
function discEvents(material: StyledDisc) {
    const {thud, pitch, hit} = DISC_HIT[material];
    const land = (at: number, force: number) => {
        FX.plastic(at, thud * force, pitch, 1);
        hit(at, force);
    };
    return {
        // arg : rangées descendues ; les rebonds ne gardent que la matière, tout bas
        drop: (_k: KitPlayer, rows = 6) => {
            const fall = fallMs(rows) / 1000, bounce = fall / FALL_SHARE;
            for (let r = 1; r < rows; r++) FX.plastic(fallMs(r) / 1000, 0.06 + 0.02 * r, pitch, 0);
            if (material === "fire") fire("stroke", 0.3, 0, fall);
            land(fall, 0.55 + 0.07 * rows);
            FX.plastic(bounce * 0.88, 0.25 * thud, pitch, 0.4);
            if (material !== "fire" && material !== "biscuit") hit(bounce * 0.88, 0.22);
        },
        eject: () => {
            FX.plastic(0, 0.4, pitch, 0);
            hit(0.05, 0.5);
            land(EJECT_MS / 1000 * FALL_SHARE, 0.7);
        },
        // arg : combien de jetons ; quelques prises suffisent, les autres ne font que rouler
        release: (_k: KitPlayer, count = 10) => {
            FX.plastic(0, 0.6, 0.7, 1);
            for (let i = 0; i < Math.min(count, 12); i++) FX.plastic(0.12 + Math.random() * 0.55, vary(0.3, 0.5), vary(pitch, 0.2), 0.3);
            for (let i = 0; i < Math.min(count, 5); i++) hit(0.12 + i * 0.12 + Math.random() * 0.08, vary(0.45, 0.3));
        },
    };
}

const DISCS = Object.fromEntries((Object.keys(DISC_HIT) as StyledDisc[]).flatMap(material => {
    const {drop, eject, release} = discEvents(material);
    return [[`${material}Drop`, drop], [`${material}Eject`, eject], [`${material}Release`, release]];
})) as Record<DiscEvent, (k: KitPlayer, arg?: number) => void>;

const COMMON: Record<GameEvent, (k: KitPlayer, arg?: number) => void> = {
    move: k => k.play(k.walker.next(), {vel: vary(0.75, 0.15)}),
    // arg : rang du chiffre ou de la couleur choisie
    select: (k, i = 0) => k.play(i, {vel: 0.6, inst: k.kit.accent}),
    drag: k => k.play(k.walker.up(), {vel: vary(0.55, 0.15)}),
    key: k => k.play(k.walker.next(), {vel: 0.45}),
    erase: k => {
        k.play(-2, {vel: 0.45, octave: -1});
        FX.whoosh(false, 0.025);
    },
    undo: k => k.arp([2, 0], {step: 0.06, vel: 0.5}),
    redo: k => k.arp([0, 2], {step: 0.06, vel: 0.5}),
    reset: k => {
        k.arp([4, 2, 0, -2], {step: 0.045, vel: 0.45});
        FX.whoosh(false, 0.04);
    },
    start: k => {
        const base = pick([0, 2, -1]);
        k.arp([base, base + 2, base + 4, base + 7], {step: 0.075, vel: 0.6, inst: k.kit.accent});
    },
    error: k => {
        // deux notes à un demi-ton : ça frotte
        k.play(0, {vel: 0.6, octave: -1});
        INSTRUMENTS[k.kit.inst]({f: k.f(0, -1) * 1.06, at: 0.01, vel: 0.5});
        FX.buzz(0.03, vary(110, 0.05));
    },
    lose: k => {
        k.arp([4, 3, 2, 0], {step: 0.18, vel: 0.6, octave: -1, inst: k.kit.fanfare.lead});
        FX.slide(220, 110, 0.7, 0.6, 0.05, "triangle");
    },
    // Ligne, zone ou mot complété
    complete: k => {
        const base = k.walker.next();
        k.arp([base, base + 2, base + 4], {step: 0.06, vel: 0.6, inst: k.kit.accent});
        FX.sparkle(0.15, 3);
    },

    reveal: (k, n = 1) => {
        const count = Math.min(10, Math.max(1, n));
        for (let i = 0; i < count; i++) k.play(k.walker.up(), {at: i * 0.03, vel: 0.5 - i * 0.03});
    },
    flag: k => {
        FX.slide(500, 1300, 0.08, 0, 0.07);
        k.play(4, {at: 0.05, vel: 0.6, inst: k.kit.accent});
    },
    unflag: () => FX.slide(1100, 450, 0.09, 0, 0.06),
    boom: () => FX.boom(),

    peg: (k, i = 0) => k.play(i, {vel: 0.75, inst: "peg"}),
    // arg : 10 × bien placés + mal placés
    feedback: (k, code = 0) => {
        const good = Math.floor(code / 10), near = code % 10;
        let t = 0;
        for (let i = 0; i < good; i++, t += 0.09) k.play(7 + i, {at: t, vel: 0.6, inst: "bell"});
        for (let i = 0; i < near; i++, t += 0.09) k.play(2 + i, {at: t, vel: 0.5, inst: "wood"});
        if (good + near === 0) k.play(-3, {vel: 0.4, inst: "wood", octave: -1});
    },

    valid: k => {
        k.arp([0, 4, 7], {step: 0.05, vel: 0.6, inst: k.kit.accent});
        INSTRUMENTS.bell({f: vary(2093, 0.01), at: 0.16, vel: 0.5});
    },
    invalid: k => {
        k.arp([1, 0], {step: 0.08, vel: 0.5, octave: -1});
        FX.buzz(0.02, 98);
    },
    found: k => {
        const base = pick([0, 2, 4]);
        k.arp([base, base + 2, base + 4, base + 7], {step: 0.055, vel: 0.65, inst: "celesta"});
    },
    hit: (k, i = 0) => k.play(7 + i, {vel: 0.7, inst: "bell"}),
    near: (k, i = 0) => k.play(2 + i, {vel: 0.6, inst: "marimba"}),
    miss: () => INSTRUMENTS.wood({f: vary(300, 0.05), vel: 0.4}),

    chip: () => {
        INSTRUMENTS.clink({f: vary(1000, 0.08), vel: 0.8});
        if (Math.random() < 0.6) INSTRUMENTS.clink({f: vary(1200, 0.08), at: vary(0.05, 0.3), vel: 0.5});
    },
    card: () => INSTRUMENTS.card({f: 1, vel: vary(0.8, 0.15)}),
    // arg : durée (s)
    spin: (_k, dur = 1.2) => {
        FX.rattle(0, dur, 28, 0.05, 2500);
        FX.whoosh(true, 0.04);
    },
    reelStop: (k, i = 0) => {
        FX.thump(0.18, 0, 220 - i * 25);
        k.play(i * 2, {vel: 0.5, inst: "wood"});
    },
    ball: (_k, i = 0) => INSTRUMENTS.wood({f: vary(1400 + (i % 12) * 60, 0.05), vel: 0.45}),
    // arg : 1 (petit gain) à 3 (gros gain)
    win: (k, size = 1) => {
        const notes = size >= 3 ? [0, 2, 4, 7, 9, 11, 14] : size >= 2 ? [0, 2, 4, 7, 9] : [0, 4, 7];
        k.arp(notes, {step: 0.07, vel: 0.65, inst: k.kit.accent});
        for (let i = 0; i < size * 4; i++) INSTRUMENTS.clink({f: vary(1100, 0.15), at: 0.1 + i * 0.07, vel: 0.5});
        FX.sparkle(0.2, size * 3);
    },
    bigWin: k => {
        COMMON.win(k, 3);
        k.arp([0, 4, 7, 11], {at: 0.6, step: 0.02, vel: 0.5, inst: k.kit.fanfare.bed, octave: -1});
    },
    lost: k => k.arp([2, 0, -2], {step: 0.12, vel: 0.45, octave: -1, inst: "marimba"}),
    drawHit: k => {
        k.play(k.walker.up(), {vel: 0.7, inst: "bell"});
        FX.sparkle(0.05, 2);
    },
    drawMiss: k => k.play(k.walker.next(), {vel: 0.4, inst: "marimba", octave: -1}),
    wheelTick: () => INSTRUMENTS.peg({f: vary(900, 0.05), vel: 0.5}),

    correct: k => {
        k.arp([0, 4, 7, 12], {step: 0.06, vel: 0.65, inst: k.kit.accent});
        FX.sparkle(0.2, 3);
    },
    wrong: k => {
        k.arp([0, -1], {step: 0.15, vel: 0.55, octave: -1, inst: k.kit.inst});
        FX.buzz(0, 92);
    },
    tick: (_k, left = 5) => INSTRUMENTS.wood({f: left <= 3 ? 1600 : 1100, vel: left <= 3 ? 0.7 : 0.4}),
    timeUp: k => {
        FX.buzz(0, 80);
        k.play(-5, {vel: 0.6, octave: -1, inst: "brass", dur: 0.5});
    },
    // arg : série de bonnes réponses
    streak: (k, n = 2) => {
        const top = Math.min(6, n);
        k.arp(Array.from({length: top}, (_, i) => i * 2), {step: 0.045, vel: 0.55, inst: "celesta"});
    },

    // Morpion : crayon sur une feuille, un grattement par trait (mêmes instants que le dessin, voir pencilStrokes.ts).
    // arg 1 : grand signe d'une grille gagnée (morpion ultime), plus appuyé
    cross: (_k, big = 0) => STROKES[0].forEach(s => pencil("stroke", s, big ? 1.3 : 1)),
    circle: (_k, big = 0) => STROKES[1].forEach(s => pencil("circle", s, big ? 1.3 : 1)),
    // trait qui barre l'alignement
    strike: () => pencil("stroke", {at: 0, ms: STRIKE_MS}, 1.5),
    // signes de glace : la glace crisse, puis craque quand le signe est fini ; le trait final la brise
    // big : le grand signe d'une petite grille gagnée (morpion ultime)
    iceCross: (_k, big = 0) => {
        STROKES[0].forEach(s => ice("stroke", s, big ? 1.3 : 1));
        iceBreak("crack", 0.75, 0.42);
        FX.sparkle(0.46, 2);
    },
    iceCircle: (_k, big = 0) => {
        STROKES[1].forEach(s => ice("circle", s, big ? 1.3 : 1));
        iceBreak("crack", 0.75, 0.42);
        FX.sparkle(0.46, 2);
    },
    iceStrike: () => {
        ice("stroke", {at: 0, ms: STRIKE_MS}, 1.2);
        iceBreak("shatter", 0.95, 0.12);
    },
    // éphémère : l'ancien signe de glace s'effondre
    iceMelt: () => iceBreak("shatter", 0.5, 0),
    // signes de feu : ils s'enflamment le long du trait, puis crépitent ; le trait final flambe
    fireCross: (_k, big = 0) => {
        STROKES[0].forEach(s => fire("stroke", big ? 0.78 : 0.6, s.at / 1000, s.ms / 1000));
        fire("crackle", 0.8, 0.45, 0.6);
    },
    fireCircle: (_k, big = 0) => {
        STROKES[1].forEach(s => fire("circle", big ? 0.78 : 0.6, s.at / 1000, s.ms / 1000));
        fire("crackle", 0.8, 0.5, 0.6);
    },
    fireStrike: () => {
        fire("flare", 0.75, 0, STRIKE_MS / 1000);
        fire("crackle", 0.9, 0.5, 0.6);
    },
    // éphémère : l'ancien signe de feu s'éteint
    fireOut: () => {
        fire("stroke", 0.3, 0, 0.2);
        fire("crackle", 0.6, 0.1, 0.6);
    },
    // gomme : quatre allers-retours
    rub: () => FX.rub(0, RUB_MS / 1000, 4),
    // Quatre en ligne. arg : rangées que le jeton descend ; il frotte contre la plaque à chaque rangée passée, claque au
    // fond, puis rebondit (mêmes instants que l'animation, voir quatreMotion.ts)
    drop: (_k, rows = 6) => {
        const fall = fallMs(rows) / 1000, bounce = fall / FALL_SHARE;
        for (let r = 1; r < rows; r++) FX.plastic(fallMs(r) / 1000, 0.1 + 0.04 * r, 1.25, 0);
        const hit = 0.55 + 0.08 * rows;
        FX.plastic(fall, hit, 1, 1);
        FX.plastic(bounce * 0.88, hit * 0.35, 1.06, 0.4);
        FX.plastic(bounce, hit * 0.15, 1.1, 0);
    },
    // jeton retiré par le dessous, puis la colonne qui descend
    eject: () => {
        FX.plastic(0, 0.5, 1.3, 0);
        FX.plastic(0.2, 0.45, 0.85, 0.6);
        FX.plastic(EJECT_MS / 1000 * FALL_SHARE, 0.8, 1, 1);
    },
    // grille vidée ; arg : nombre de jetons
    release: (_k, count = 20) => {
        FX.plastic(0, 0.9, 0.7, 1);
        for (let i = 0; i < Math.min(count, 24); i++) FX.plastic(0.12 + Math.random() * 0.55, vary(0.4, 0.5), vary(1, 0.25), 0.4);
    },
    // jetons alignés qui s'allument ; arg : combien
    align: (k, count = 4) => k.arp([0, 2, 4, 7, 9, 11, 14].slice(0, count), {step: 0.09, vel: 0.75, inst: "celesta", octave: 1}),
    ...DISCS,
    // Chromo : que du papier. Le paquet mélangé, une carte qui glisse (donne, pioche), une carte posée
    cardShuffle: () => paper("shuffle", 0.8),
    cardSlide: (_k, force = 0.5) => paper("slide", 0.2 + force * 0.6),
    cardPlace: (_k, force = 0.8) => paper("place", 0.3 + force * 0.7),
    // cartes à effet, juste après la pose. +2 et +4 (arg : cartes à piocher en tout) : autant de cartes qu'on effeuille
    chromoPlus: (_k, count = 2) => {
        for (let i = 0; i < Math.min(count, 8); i++) paper("slide", 0.45, i * 0.11);
    },
    chromoSkip: () => paper("flip", 0.8),
    chromoReverse: () => {
        paper("flip", 0.8);
        paper("flip", 0.65, 0.3);
    },
    chromoWild: k => {
        paper("shuffle", 0.55);
        k.arp([0, 2, 4, 7], {at: 0.05, step: 0.07, vel: 0.35, inst: "celesta", octave: 1});
    },
    // dernière carte en main : on la tapote
    chromoLast: k => {
        paper("place", 0.7);
        paper("place", 0.9, 0.22);
        k.arp([4, 7], {at: 0.3, step: 0.1, vel: 0.35, inst: "celesta", octave: 1});
    },
    chromoOut: () => {
        paper("shuffle", 0.7);
        paper("place", 0.8, 0.5);
    },
    // Yams : dés secoués, puis chaque choc du lancer (arg : force, de 0 à 1 ; voir Dice/diceNoises.ts)
    shake: () => {
        if (!playSample("shake", DICE_TAKES.shake, {gain: 0.6})) FX.rattle(0, 0.4, 26, 0.09, 2200);
    },
    dieFelt: (_k, force = 0.5) => {
        if (playSample("dieFelt", DICE_TAKES.felt, {gain: 0.08 + force * 0.75, bright: 0.25 + force * 0.75})) return;
        FX.thump(0.04 + force * 0.14, 0, 190);
        INSTRUMENTS.wood({f: vary(620, 0.12), vel: 0.1 + force * 0.4});
    },
    dieWood: (_k, force = 0.5) => {
        if (playSample("dieWood", DICE_TAKES.wood, {gain: 0.1 + force * 0.8, bright: 0.4 + force})) return;
        INSTRUMENTS.wood({f: vary(900, 0.12), vel: 0.2 + force * 0.6});
    },
    dieClack: (_k, force = 0.5) => {
        if (playSample("dieClack", DICE_TAKES.clack, {gain: 0.08 + force * 0.6, bright: 0.4 + force})) return;
        INSTRUMENTS.wood({f: vary(2100, 0.12), vel: 0.15 + force * 0.5});
    },
    // dé posé sur la ligne des dés gardés, ou rendu au tapis
    dieKeep: () => {
        if (playSample("dieWood", DICE_TAKES.wood, {gain: 0.3, bright: 0.45, at: 0.12})) return;
        INSTRUMENTS.wood({f: vary(900, 0.1), vel: 0.35});
    },
    // combinaison obtenue ; arg : 1 (petite suite, full), 2 (carré, grande suite), 3 (yams)
    combo: (k, rank = 1) => {
        k.arp(rank >= 3 ? [0, 2, 4, 7, 9, 11, 14] : rank === 2 ? [0, 2, 4, 7] : [0, 4], {step: rank >= 3 ? 0.08 : 0.1, vel: 1, inst: "celesta", octave: 1});
    },
    // case remplie au crayon ; arg : points inscrits
    score: (k, points = 0) => {
        pencil("stroke", {at: 0, ms: 150}, 0.8);
        if (points === 0) return;
        pencil("stroke", {at: 200, ms: 150}, 0.8);
        k.arp(points >= 25 ? [0, 2, 4] : [0], {at: 0.38, step: 0.07, vel: 0.45, inst: "celesta", octave: 1});
    },
    // bonus du haut de la feuille
    bonus: k => k.arp([0, 4, 7, 9], {at: 0.6, step: 0.09, vel: 0.65, inst: "celesta", octave: 1}),
    // arg : force du choc (0 à 1)
    collide: (_k, force = 0.5) => {
        if (playSample("ball", BILLARD_TAKES.ball, {gain: 0.05 + force * 0.95, bright: force * 1.6})) return;
        INSTRUMENTS.wood({f: vary(2200, 0.06), vel: 0.2 + force * 0.8});
        INSTRUMENTS.stone({f: vary(1800, 0.05), vel: 0.1 + force * 0.3});
    },
    // bande de billard ; arg : force du choc (0 à 1)
    rail: (_k, force = 0.5) => {
        if (playSample("rail", BILLARD_TAKES.rail, {gain: 0.03 + force * 0.6})) return;
        FX.thump(0.03 + force * 0.12, 0, 140);
    },
    // arg : vitesse de la bille (0 à 1)
    pocket: (_k, force = 0.5) => {
        if (playSample("pocket", BILLARD_TAKES.pocket, {gain: 0.35 + force * 0.4})) return;
        FX.thump(0.2, 0, 120);
        FX.rattle(0.05, 0.3, 30, 0.05, 900);
    },
    cue: (_k, force = 0.5) => {
        if (playSample("cue", BILLARD_TAKES.cue, {gain: 0.1 + force * 0.8, bright: 0.2 + force})) return;
        INSTRUMENTS.wood({f: vary(900, 0.05), vel: 0.3 + force * 0.6});
        FX.thump(0.05 + force * 0.1, 0, 200);
    },
    // casse : le paquet éclate ; arg : force
    break: (k, force = 1) => {
        if (!playSample("break", BILLARD_TAKES.break, {gain: 0.4 + force * 0.6})) k.run("collide", force);
    },
    // foot de palets ; arg : force du choc (0 à 1). Le ballon claque, les palets cognent, le mur est sourd
    footKick: (_k, force = 0.5) => {
        FX.thump(0.08 + force * 0.3, 0, vary(230, 0.08));
        FX.plastic(0, 0.15 + force * 0.5, 0.8, 0.4);
    },
    footClash: (_k, force = 0.5) => FX.plastic(0, 0.15 + force * 0.75, 1.25, 0.6),
    footWall: (_k, force = 0.5) => FX.thump(0.03 + force * 0.16, 0, 130),
    footGoal: () => {
        FX.thump(0.25, 0, 110);
        FX.crowd(0.05);
        FX.whistle(0.15, 0.5);
    },
    footWhistle: () => {
        FX.whistle(0, 0.14);
        FX.whistle(0.22, 0.4);
    },
    turn: k => k.arp([0, 4], {step: 0.08, vel: 0.5, inst: "celesta"}),

    open: k => {
        k.arp([0, 2, 4, 7, 9], {step: 0.05, vel: 0.55, inst: "celesta"});
        FX.sparkle(0.2, 4);
    },
    buy: k => {
        INSTRUMENTS.bell({f: 2093, vel: 0.5, dur: 1});
        for (let i = 0; i < 5; i++) INSTRUMENTS.clink({f: vary(1000, 0.1), at: 0.05 + i * 0.05, vel: 0.6});
        k.play(4, {at: 0.2, vel: 0.5, inst: "marimba"});
    },
    claim: k => {
        k.arp([0, 2, 4, 7, 9, 12], {step: 0.05, vel: 0.6, inst: k.kit.accent});
        FX.sparkle(0.25, 5);
    },
    unlock: k => {
        FX.slide(400, 1600, 0.3, 0, 0.05);
        k.arp([0, 4, 7], {at: 0.25, step: 0.08, vel: 0.6, inst: "bell"});
    },
};

// ---------- Kits ----------

const base = (k: Partial<Kit> & Pick<Kit, "inst" | "root" | "scale">): Kit => ({
    accent: "celesta",
    reverb: 0.2,
    ui: "kalimba",
    fanfare: {lead: k.inst, bed: "pad"},
    ...k,
});

export const KITS: Record<string, Kit> = {
    // Interface : verre et lamelles, gamme pentatonique claire
    ui: base({inst: "kalimba", accent: "celesta", root: 79, scale: SCALES.majorPenta, reverb: 0.18, fanfare: {lead: "brass", bed: "pad"}}),

    // Chiffres
    SUDOKU: base({inst: "marimba", accent: "celesta", root: 72, scale: SCALES.majorPenta, ui: "marimba", fanfare: {lead: "marimba", bed: "pad"},
        fx: {key: (k, n = 1) => k.play(n - 1, {vel: 0.7})}}),
    BINERO: base({inst: "chip", accent: "chip", root: 76, scale: [0, 7], reverb: 0.08, ui: "chip", fanfare: {lead: "chip", bed: "pad"},
        fx: {move: k => k.play(Math.random() < 0.5 ? 0 : 1, {vel: 0.7, octave: pick([0, 1])})}}),
    RIKUDO: base({inst: "kalimba", accent: "bell", root: 69, scale: SCALES.hirajoshi, reverb: 0.3, ui: "kalimba", fanfare: {lead: "kalimba", bed: "pad"}}),
    TECTONIC: base({inst: "stone", accent: "marimba", root: 57, scale: SCALES.minorPenta, reverb: 0.25, ui: "wood", fanfare: {lead: "marimba", bed: "pad"}}),

    // Grilles
    GALAXIES: base({inst: "bell", accent: "celesta", root: 74, scale: SCALES.lydian, reverb: 0.55, ui: "celesta", fanfare: {lead: "celesta", bed: "pad"},
        fx: {move: k => {
            k.play(k.walker.next(), {vel: 0.55});
            if (Math.random() < 0.3) INSTRUMENTS.celesta({f: vary(3500, 0.2), at: 0.08, vel: 0.15});
        }}}),
    SHIKAKU: base({inst: "paper", accent: "pluck", root: 67, scale: SCALES.majorPenta, reverb: 0.12, ui: "wood", fanfare: {lead: "pluck", bed: "pad"}}),
    QUEENS: base({inst: "harpsichord", accent: "brass", root: 62, scale: SCALES.dorian, reverb: 0.3, ui: "harpsichord", fanfare: {lead: "brass", bed: "harpsichord"}}),
    TRACE: base({inst: "flute", accent: "celesta", root: 74, scale: SCALES.majorPenta, reverb: 0.4, ui: "kalimba", fanfare: {lead: "flute", bed: "pad"},
        fx: {drag: k => k.play(k.walker.up(), {vel: 0.45, dur: 0.18})}}),
    COLORIA: base({inst: "drop", accent: "bubble", root: 72, scale: SCALES.majorPenta, reverb: 0.35, ui: "bubble", fanfare: {lead: "celesta", bed: "pad"}}),
    TUYAUX: base({inst: "bubble", accent: "drop", root: 60, scale: SCALES.blues, reverb: 0.3, ui: "peg", fanfare: {lead: "brass", bed: "pad"},
        fx: {move: k => {
            INSTRUMENTS.stone({f: vary(1400, 0.1), vel: 0.35});
            k.play(k.walker.next(), {at: 0.03, vel: 0.5});
        }}}),
    LIENS: base({inst: "pluck", accent: "kalimba", root: 64, scale: SCALES.majorPenta, reverb: 0.25, ui: "pluck", fanfare: {lead: "pluck", bed: "pad"}}),
    BOUCHON: base({inst: "wood", accent: "marimba", root: 60, scale: SCALES.majorPenta, reverb: 0.12, ui: "wood", fanfare: {lead: "brass", bed: "marimba"},
        fx: {move: k => {
            FX.whoosh(true, 0.025);
            k.play(k.walker.next(), {at: 0.04, vel: 0.7});
        }}}),
    PATURAGES: base({inst: "marimba", accent: "flute", root: 67, scale: SCALES.major, reverb: 0.35, ui: "wood", fanfare: {lead: "flute", bed: "pad"},
        fx: {move: k => {
            k.play(k.walker.next(), {vel: 0.7, inst: Math.random() < 0.8 ? "marimba" : "wood"});
        }}}),
    BOUCLE: base({inst: "pluck", accent: "celesta", root: 69, scale: SCALES.lydian, reverb: 0.4, ui: "kalimba", fanfare: {lead: "celesta", bed: "pad"}}),
    DEMINEUR: base({inst: "wood", accent: "chip", root: 72, scale: SCALES.minorPenta, reverb: 0.1, ui: "wood", fanfare: {lead: "chip", bed: "pad"}}),
    MASTERMIND: base({inst: "peg", accent: "bell", root: 67, scale: SCALES.major, reverb: 0.2, ui: "peg", fanfare: {lead: "bell", bed: "pad"}}),

    // Mots : machine à écrire
    DEVIMOT: base({inst: "typewriter", accent: "bell", root: 72, scale: SCALES.majorPenta, reverb: 0.1, ui: "typewriter", fanfare: {lead: "celesta", bed: "pad"}}),
    ECHELLE: base({inst: "typewriter", accent: "marimba", root: 67, scale: SCALES.major, reverb: 0.15, ui: "typewriter", fanfare: {lead: "marimba", bed: "pad"},
        fx: {valid: k => k.arp([k.walker.up(), k.walker.up() + 2], {step: 0.06, vel: 0.6, inst: "marimba"})}}),
    MOTSMELES: base({inst: "paper", accent: "celesta", root: 74, scale: SCALES.majorPenta, reverb: 0.2, ui: "paper", fanfare: {lead: "celesta", bed: "pad"}}),
    MOTSACASER: base({inst: "typewriter", accent: "kalimba", root: 69, scale: SCALES.majorPenta, reverb: 0.15, ui: "wood", fanfare: {lead: "kalimba", bed: "pad"}}),

    // Parties du site
    casino: base({inst: "clink", accent: "bell", root: 72, scale: SCALES.major, reverb: 0.25, ui: "clink", fanfare: {lead: "brass", bed: "pad"}}),
    quizz: base({inst: "bell", accent: "celesta", root: 72, scale: SCALES.majorPenta, reverb: 0.25, ui: "chip", fanfare: {lead: "brass", bed: "pad"}}),
    shop: base({inst: "clink", accent: "bell", root: 76, scale: SCALES.majorPenta, reverb: 0.2, ui: "clink", fanfare: {lead: "bell", bed: "pad"}}),
    advent: base({inst: "celesta", accent: "bell", root: 76, scale: SCALES.major, reverb: 0.5, ui: "celesta", fanfare: {lead: "celesta", bed: "pad"},
        fx: {open: k => {
            FX.rattle(0, 0.5, 22, 0.05, 6000);
            k.arp([0, 2, 4, 7, 9, 12], {step: 0.06, vel: 0.6, inst: "celesta"});
        }}}),
    season: base({inst: "celesta", accent: "bell", root: 74, scale: SCALES.lydian, reverb: 0.55, ui: "celesta", fanfare: {lead: "celesta", bed: "pad"}}),
    levels: base({inst: "marimba", accent: "flute", root: 67, scale: SCALES.majorPenta, reverb: 0.3, ui: "marimba", fanfare: {lead: "flute", bed: "pad"}}),
    multi: base({inst: "wood", accent: "kalimba", root: 64, scale: SCALES.majorPenta, reverb: 0.2, ui: "wood", fanfare: {lead: "brass", bed: "pad"}}),
    social: base({inst: "kalimba", accent: "celesta", root: 74, scale: SCALES.majorPenta, reverb: 0.25, ui: "kalimba"}),
};
