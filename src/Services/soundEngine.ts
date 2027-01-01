/*
 * Moteur des effets sonores : instruments synthétisés avec Web Audio, sans fichier à télécharger, sauf le
 * billard, le morpion, le Yams et Chromo, qui jouent de vrais enregistrements (loadSamples / playSample).
 *
 * Chaque instrument joue une note (fréquence, moment, force) avec de petites variations à chaque coup (accord, brillance,
 * position gauche / droite) pour que deux sons identiques ne sonnent jamais pareil. Une réverbération commune donne
 * de l'espace ; chaque kit (voir soundKits.ts) choisit combien il en prend.
 */

export type Note = {
    // fréquence (Hz)
    f: number;
    // départ, en secondes après maintenant
    at?: number;
    // force, de 0 à 1
    vel?: number;
    // durée (s), quand l'instrument la laisse choisir
    dur?: number;
};

export type Instrument = (n: Note) => void;

type Bus = { ctx: AudioContext; dry: GainNode; wet: GainNode; out: GainNode };

let bus: Bus | null = null;
let noiseBuffer: AudioBuffer | null = null;
// part de réverbération du kit en cours (0 à 1)
let reverbSend = 0.2;
// volume des sons joués maintenant (réglage de leur catégorie : interface ou jeu)
let level = 1;

export function setLevel(value: number) {
    level = Math.max(0, value);
}

export function audioBus(volume: number): Bus | null {
    if (bus) return bus;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    let ctx: AudioContext;
    try {
        ctx = new Ctor();
    } catch {
        return null;
    }
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 5;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    const out = ctx.createGain();
    out.gain.value = volume;
    out.connect(comp).connect(ctx.destination);

    const dry = ctx.createGain();
    dry.connect(out);
    const wet = ctx.createGain();
    const reverb = ctx.createConvolver();
    reverb.buffer = impulse(ctx, 2.2, 3);
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 6000;
    wet.connect(reverb).connect(tone).connect(out);
    bus = {ctx, dry, wet, out};
    broken = false;
    waiting = false;
    return bus;
}

/*
 * Reprise du son. Safari sur iPhone interrompt le contexte audio (appel, verrouillage, Siri, autre application) : il
 * passe à l'état « interrupted », ou reste « running » avec une horloge arrêtée. Il ne repart que pendant un geste du
 * joueur, et parfois plus du tout : il faut alors en ouvrir un neuf.
 */

// délai laissé au contexte pour repartir après un geste
const WAKE_CHECK_MS = 400;
// le contexte n'est pas reparti : le prochain geste en ouvre un neuf
let broken = false;
let checking = false;
// un son attend déjà la reprise du contexte
let waiting = false;

/** À appeler pendant un geste du joueur : relance le contexte audio arrêté, ou le remplace s'il ne repart pas. */
export function wakeBus(volume: number) {
    if (!bus) return;
    if (broken) {
        const old = bus.ctx;
        bus = null;
        if (old.state !== "closed") void old.close().catch(() => undefined);
    }
    const b = audioBus(volume);
    if (!b) return;
    resumeBus();
    if (checking) return;
    checking = true;
    const {ctx} = b;
    const before = ctx.currentTime;
    setTimeout(() => {
        checking = false;
        // page cachée entre-temps : l'arrêt est normal
        if (bus?.ctx === ctx && !document.hidden) broken = ctx.state !== "running" || ctx.currentTime === before;
    }, WAKE_CHECK_MS);
}

export function resumeBus() {
    if (bus && bus.ctx.state !== "running") void bus.ctx.resume().catch(() => undefined);
}

/** Faux si un son attend déjà la reprise : sans cela, tous les sons accumulés partiraient d'un coup. */
export function canSchedule(b: Bus): boolean {
    if (b.ctx.state === "running") {
        waiting = false;
        return true;
    }
    if (waiting) return false;
    waiting = true;
    return true;
}

export function setReverb(amount: number) {
    reverbSend = Math.max(0, Math.min(1, amount));
}

// Réponse d'une salle : bruit qui s'éteint, un peu différent à gauche et à droite
function impulse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
        const data = buf.getChannelData(c);
        for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
    return buf;
}

// ---------- Briques ----------

const rand = (min: number, max: number) => min + Math.random() * (max - min);
export const vary = (x: number, amount = 0.03) => x * (1 + rand(-amount, amount));
export const pick = <T, >(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

// Sortie d'une voix : panoramique léger, part sèche et part réverbérée
function output(b: Bus, pan: number, wet = reverbSend): AudioNode {
    const ctx = b.ctx;
    const node = ctx.createGain();
    node.gain.value = level;
    let tail: AudioNode = node;
    if (ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = Math.max(-1, Math.min(1, pan));
        node.connect(p);
        tail = p;
    }
    tail.connect(b.dry);
    const ends: AudioNode[] = [tail];
    if (wet > 0) {
        const send = ctx.createGain();
        ends.push(send);
        send.gain.value = wet;
        tail.connect(send).connect(b.wet);
    }
    voices.set(node, {sources: 0, ends});
    return node;
}

// Sources encore en train de sonner dans chaque voix : la voix est débranchée à la fin de la dernière, pour que les
// nœuds ne s'accumulent pas au fil de la partie
const voices = new WeakMap<AudioNode, { sources: number; ends: AudioNode[] }>();

function releaseAfter(source: AudioScheduledSourceNode, out: AudioNode) {
    const v = voices.get(out);
    if (!v) return;
    v.sources++;
    source.onended = () => {
        if (--v.sources === 0) v.ends.forEach(n => n.disconnect());
    };
}

// ---------- Enregistrements ----------

const samples = new Map<string, { buffer: AudioBuffer; start: number }>();
const requested = new Set<string>();
// dernière prise jouée de chaque famille, pour ne pas entendre deux fois de suite la même
const lastTake = new Map<string, string>();

// Début du son dans le fichier : l'encodage MP3 ajoute un court silence, différent d'un navigateur à l'autre
export function sampleStart(data: Float32Array, rate: number): number {
    let peak = 0;
    for (const v of data) peak = Math.max(peak, Math.abs(v));
    const first = data.findIndex(v => Math.abs(v) > peak * 0.1);
    return Math.max(0, first / rate - 0.001);
}

/** Charge des enregistrements (nom → adresse), une fois. Un fichier qui ne charge pas est ignoré, puis redemandé au prochain appel. */
export function loadSamples(urls: Record<string, string>) {
    if (typeof OfflineAudioContext === "undefined") return;
    // décode sans attendre le premier geste du joueur
    const decoder = new OfflineAudioContext(1, 1, 44100);
    for (const [name, url] of Object.entries(urls)) {
        if (requested.has(name)) continue;
        requested.add(name);
        fetch(url)
            .then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))
            .then(data => decoder.decodeAudioData(data))
            .then(buffer => {
                samples.set(name, {buffer, start: sampleStart(buffer.getChannelData(0), buffer.sampleRate)});
            })
            .catch(() => requested.delete(name));
    }
}

/**
 * Joue une prise au hasard parmi `takes`. Faux si aucune n'est chargée : à l'appelant de jouer un son synthétisé.
 * `at` : départ (s) ; `fit` : durée voulue (s), la prise est un peu accélérée ou ralentie pour s'en approcher.
 * `gain` : volume ; `bright` (0 à 1) : un choc doux est aussi plus mat, pas seulement moins fort.
 */
export function playSample(family: string, takes: readonly string[], o: { gain: number; bright?: number; at?: number; fit?: number }): boolean {
    const b = bus;
    const ready = takes.filter(t => samples.has(t));
    if (!b || ready.length === 0) return false;
    const fresh = ready.filter(t => t !== lastTake.get(family));
    const take = pick(fresh.length > 0 ? fresh : ready);
    lastTake.set(family, take);
    const {buffer, start} = samples.get(take)!;

    // les prises ont déjà l'acoustique de leur salle : peu de réverbération en plus
    const out = output(b, rand(-0.2, 0.2), reverbSend * 0.4);
    const source = b.ctx.createBufferSource();
    source.buffer = buffer;
    const rate = o.fit ? Math.max(0.8, Math.min(1.25, (buffer.duration - start) / o.fit)) : 1;
    source.playbackRate.value = rate * vary(1, 0.04);
    const gain = b.ctx.createGain();
    gain.gain.value = o.gain;
    const tone = b.ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 2500 + 15500 * Math.max(0, Math.min(1, o.bright ?? 1));
    source.connect(tone).connect(gain).connect(out);
    releaseAfter(source, out);
    source.start(b.ctx.currentTime + (o.at ?? 0), start);
    return true;
}

type Osc = {
    f: number;
    // fréquence d'arrivée (glissando) et durée du glissando
    to?: number;
    glide?: number;
    type?: OscillatorType;
    at: number;
    dur: number;
    gain: number;
    attack?: number;
    // filtre passe-bas qui se referme (brillance au début du son)
    lowpass?: { from: number; to: number; q?: number };
    // vibrato (Hz, profondeur en cents)
    vibrato?: { rate: number; depth: number };
    // modulation de fréquence (cloches, métal) : rapport et indice
    fm?: { ratio: number; index: number; decay?: number };
    detune?: number;
};

function osc(b: Bus, out: AudioNode, o: Osc) {
    const ctx = b.ctx;
    const t = ctx.currentTime + o.at;
    const node = ctx.createOscillator();
    node.type = o.type ?? "sine";
    node.frequency.setValueAtTime(o.f, t);
    if (o.to && o.to !== o.f) node.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide ?? o.dur));
    if (o.detune) node.detune.value = o.detune;

    const stops: AudioScheduledSourceNode[] = [node];
    if (o.vibrato) {
        const lfo = ctx.createOscillator();
        lfo.frequency.value = o.vibrato.rate;
        const depth = ctx.createGain();
        depth.gain.value = o.vibrato.depth;
        lfo.connect(depth).connect(node.detune);
        stops.push(lfo);
    }
    if (o.fm) {
        const mod = ctx.createOscillator();
        mod.frequency.value = o.f * o.fm.ratio;
        const idx = ctx.createGain();
        idx.gain.setValueAtTime(o.f * o.fm.index, t);
        idx.gain.exponentialRampToValueAtTime(Math.max(1, o.f * o.fm.index * 0.02), t + (o.fm.decay ?? o.dur));
        mod.connect(idx).connect(node.frequency);
        stops.push(mod);
    }

    const env = ctx.createGain();
    const attack = o.attack ?? 0.003;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain), t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.01, o.dur));

    let chain: AudioNode = node;
    if (o.lowpass) {
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.Q.value = o.lowpass.q ?? 0.7;
        lp.frequency.setValueAtTime(o.lowpass.from, t);
        lp.frequency.exponentialRampToValueAtTime(o.lowpass.to, t + o.dur);
        chain.connect(lp);
        chain = lp;
    }
    chain.connect(env).connect(out);
    releaseAfter(node, out);
    for (const s of stops) {
        s.start(t);
        s.stop(t + o.dur + 0.05);
    }
}

type Noise = { at: number; dur: number; gain: number; type: BiquadFilterType; f: number; to?: number; q?: number; attack?: number };

// Une seconde de bruit blanc, fabriquée une fois
function noiseSource(ctx: BaseAudioContext): AudioBuffer {
    if (!noiseBuffer) {
        noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return noiseBuffer;
}

function noise(b: Bus, out: AudioNode, n: Noise) {
    const ctx = b.ctx;
    const t = ctx.currentTime + n.at;
    const src = ctx.createBufferSource();
    src.buffer = noiseSource(ctx);
    // lecture à un endroit différent à chaque fois
    const offset = Math.random() * 0.5;
    const filter = ctx.createBiquadFilter();
    filter.type = n.type;
    filter.Q.value = n.q ?? 1;
    filter.frequency.setValueAtTime(n.f, t);
    if (n.to) filter.frequency.exponentialRampToValueAtTime(n.to, t + n.dur);
    const env = ctx.createGain();
    const attack = n.attack ?? 0.002;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, n.gain), t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.01, n.dur));
    src.connect(filter).connect(env).connect(out);
    releaseAfter(src, out);
    src.start(t, offset);
    src.stop(t + n.dur + 0.05);
}

// Bruit dont le volume suit une courbe (grattements, frottements)
function texture(b: Bus, out: AudioNode, n: { at: number; dur: number; gain: number; type: BiquadFilterType; f: number; q: number; curve: Float32Array<ArrayBuffer> }) {
    const ctx = b.ctx, t = ctx.currentTime + n.at;
    const src = ctx.createBufferSource();
    src.buffer = noiseSource(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = n.type;
    filter.Q.value = n.q;
    filter.frequency.value = n.f;
    const env = ctx.createGain();
    env.gain.value = 0;
    env.gain.setValueCurveAtTime(n.curve.map(v => v * n.gain), t, n.dur);
    src.connect(filter).connect(env).connect(out);
    releaseAfter(src, out);
    src.start(t, Math.random() * 0.4);
    src.stop(t + n.dur);
}

// ---------- Instruments ----------

let current: Bus | null = null;

// Le moteur joue sur le bus ouvert par sound.ts ; sans bus (son coupé, pas encore de geste), rien ne se passe
export function attachBus(b: Bus | null) {
    current = b;
}

function voice(fn: (b: Bus, out: AudioNode, n: Required<Pick<Note, "f" | "at" | "vel">> & Note) => void, wetScale = 1): Instrument {
    return n => {
        const b = current;
        if (!b) return;
        const out = output(b, rand(-0.35, 0.35), reverbSend * wetScale);
        fn(b, out, {...n, f: n.f, at: n.at ?? 0, vel: n.vel ?? 0.8});
    };
}

export const INSTRUMENTS = {
    // Lames de bois : fondamentale ronde et partiel aigu très bref
    marimba: voice((b, out, {f, at, vel}) => {
        osc(b, out, {f, at, dur: rand(0.35, 0.5), gain: 0.22 * vel});
        osc(b, out, {f: f * 3.93, at, dur: 0.06, gain: 0.07 * vel});
        osc(b, out, {f: f * 10.1, at, dur: 0.015, gain: 0.03 * vel});
    }),
    // Lamelles de métal pincées
    kalimba: voice((b, out, {f, at, vel}) => {
        osc(b, out, {f, at, dur: rand(0.6, 0.9), gain: 0.2 * vel, fm: {ratio: 2, index: 0.4, decay: 0.08}});
        osc(b, out, {f: f * 5.4, at, dur: 0.05, gain: 0.05 * vel});
    }),
    // Cloche de verre / célesta
    celesta: voice((b, out, {f, at, vel}) => {
        osc(b, out, {f, at, dur: rand(0.8, 1.1), gain: 0.15 * vel});
        osc(b, out, {f: f * 2.756, at, dur: 0.35, gain: 0.05 * vel});
        osc(b, out, {f: f * 5.404, at, dur: 0.12, gain: 0.025 * vel});
    }, 1.4),
    // Cloche FM aux harmoniques métalliques
    bell: voice((b, out, {f, at, vel, dur}) => {
        osc(b, out, {f, at, dur: dur ?? rand(1.2, 1.8), gain: 0.14 * vel, fm: {ratio: 3.5, index: 2.2, decay: 0.9}});
    }, 1.5),
    // Corde pincée (harpe, pizzicato)
    pluck: voice((b, out, {f, at, vel}) => {
        osc(b, out, {f, at, type: "sawtooth", dur: rand(0.35, 0.55), gain: 0.12 * vel, lowpass: {from: f * 9, to: f * 1.2, q: 1.5}});
        osc(b, out, {f: f * 2, at, type: "triangle", dur: 0.12, gain: 0.04 * vel, detune: rand(-6, 6)});
    }),
    // Clavecin : pincé brillant, deux cordes un peu désaccordées
    harpsichord: voice((b, out, {f, at, vel}) => {
        osc(b, out, {f, at, type: "sawtooth", dur: 0.45, gain: 0.07 * vel, lowpass: {from: 7000, to: f * 2, q: 2}});
        osc(b, out, {f, at, type: "square", dur: 0.3, gain: 0.04 * vel, detune: 9, lowpass: {from: 5000, to: f * 2}});
    }),
    // Bloc de bois
    wood: voice((b, out, {f, at, vel}) => {
        osc(b, out, {f: f * 1.02, to: f * 0.92, at, dur: 0.07, gain: 0.22 * vel});
        noise(b, out, {at, dur: 0.03, gain: 0.08 * vel, type: "bandpass", f: f * 3, q: 6});
    }, 0.5),
    // Pierre : choc sourd et grain
    stone: voice((b, out, {f, at, vel}) => {
        osc(b, out, {f: f * 0.5, to: f * 0.35, at, dur: 0.12, gain: 0.25 * vel});
        noise(b, out, {at, dur: rand(0.06, 0.1), gain: 0.12 * vel, type: "lowpass", f: 2200, to: 400});
        osc(b, out, {f: f * 2.3, at: at + 0.005, dur: 0.04, gain: 0.03 * vel, type: "triangle"});
    }, 0.6),
    // Goutte d'eau
    drop: voice((b, out, {f, at, vel}) => {
        osc(b, out, {f: f * 0.8, to: f * 2.2, glide: 0.05, at, dur: 0.12, gain: 0.18 * vel});
    }, 1.3),
    // Bulle
    bubble: voice((b, out, {f, at, vel}) => {
        osc(b, out, {f: f * 0.7, to: f * 1.6, glide: 0.09, at, dur: 0.14, gain: 0.15 * vel, vibrato: {rate: 30, depth: 60}});
    }, 1.2),
    // Papier, crayon
    paper: voice((b, out, {f, at, vel}) => {
        noise(b, out, {at, dur: rand(0.05, 0.09), gain: 0.1 * vel, type: "bandpass", f: rand(2500, 4500), q: 1.2, attack: 0.01});
        osc(b, out, {f, at, dur: 0.18, gain: 0.08 * vel, type: "triangle"});
    }, 0.4),
    // Puce de console : carré avec un petit saut d'octave
    chip: voice((b, out, {f, at, vel}) => {
        osc(b, out, {f, at, type: "square", dur: 0.05, gain: 0.06 * vel, lowpass: {from: 6000, to: 3000}});
        osc(b, out, {f: f * 2, at: at + 0.04, type: "square", dur: 0.06, gain: 0.05 * vel, lowpass: {from: 6000, to: 3000}});
    }, 0.3),
    // Machine à écrire : frappe sèche et petit corps grave
    typewriter: voice((b, out, {f, at, vel}) => {
        noise(b, out, {at, dur: 0.025, gain: 0.2 * vel, type: "highpass", f: rand(2500, 3500)});
        osc(b, out, {f: rand(140, 190), to: 90, at, dur: 0.05, gain: 0.15 * vel});
        osc(b, out, {f, at, dur: 0.04, gain: 0.03 * vel, type: "triangle"});
    }, 0.2),
    // Jetons de casino qui s'entrechoquent
    clink: voice((b, out, {f, at, vel}) => {
        osc(b, out, {f: f * 4, at, dur: 0.05, gain: 0.06 * vel, fm: {ratio: 1.41, index: 1.5, decay: 0.04}});
        osc(b, out, {f: f * 5.3, at: at + rand(0.015, 0.03), dur: 0.05, gain: 0.05 * vel, fm: {ratio: 1.73, index: 1, decay: 0.04}});
        noise(b, out, {at, dur: 0.02, gain: 0.05 * vel, type: "highpass", f: 5000});
    }, 0.5),
    // Carte qui glisse sur le tapis
    card: voice((b, out, {at, vel}) => {
        noise(b, out, {at, dur: rand(0.07, 0.11), gain: 0.14 * vel, type: "bandpass", f: 1800, to: 5000, q: 0.8, attack: 0.008});
        noise(b, out, {at: at + 0.06, dur: 0.03, gain: 0.08 * vel, type: "lowpass", f: 900});
    }, 0.3),
    // Pion de plastique
    peg: voice((b, out, {f, at, vel}) => {
        osc(b, out, {f: f * 1.5, to: f * 1.2, at, dur: 0.04, gain: 0.15 * vel, type: "triangle"});
        noise(b, out, {at, dur: 0.02, gain: 0.1 * vel, type: "bandpass", f: 2500, q: 3});
    }, 0.4),
    // Flûte douce (mélodies de victoire, ambiance)
    flute: voice((b, out, {f, at, vel, dur}) => {
        const d = dur ?? 0.5;
        osc(b, out, {f, at, dur: d, gain: 0.11 * vel, attack: 0.05, vibrato: {rate: 5.5, depth: 12}});
        noise(b, out, {at, dur: d * 0.6, gain: 0.02 * vel, type: "bandpass", f: f * 2, q: 4, attack: 0.04});
    }, 1.3),
    // Nappe douce
    pad: voice((b, out, {f, at, vel, dur}) => {
        const d = dur ?? 1.2;
        osc(b, out, {f, at, dur: d, gain: 0.05 * vel, type: "sawtooth", attack: 0.15, detune: -7, lowpass: {from: 1800, to: 700}});
        osc(b, out, {f, at, dur: d, gain: 0.05 * vel, type: "sawtooth", attack: 0.15, detune: 7, lowpass: {from: 1800, to: 700}});
    }, 1.5),
    // Cuivre court (fanfare)
    brass: voice((b, out, {f, at, vel, dur}) => {
        const d = dur ?? 0.3;
        osc(b, out, {f, at, dur: d, gain: 0.09 * vel, type: "sawtooth", attack: 0.025, lowpass: {from: 800, to: f * 5, q: 1}});
        osc(b, out, {f: f * 1.003, at, dur: d, gain: 0.05 * vel, type: "square", attack: 0.03, lowpass: {from: 600, to: f * 3}});
    }, 1),
};

export type InstrumentName = keyof typeof INSTRUMENTS;

// ---------- Effets (pas des notes) ----------

export const FX = {
    // Souffle qui monte (fenêtre qui s'ouvre) ou qui descend
    whoosh(up: boolean, gain = 0.05, at = 0) {
        const b = current;
        if (!b) return;
        const out = output(b, rand(-0.2, 0.2), reverbSend * 0.6);
        noise(b, out, {at, dur: rand(0.14, 0.2), gain, type: "bandpass", f: up ? 500 : 2600, to: up ? 2800 : 450, q: 1.4, attack: 0.04});
    },
    // Choc grave (impact, explosion légère)
    thump(gain = 0.35, at = 0, f = 150) {
        const b = current;
        if (!b) return;
        const out = output(b, 0, reverbSend);
        osc(b, out, {f, to: f * 0.3, at, dur: 0.3, gain});
        noise(b, out, {at, dur: 0.18, gain: gain * 0.5, type: "lowpass", f: 1800, to: 180});
    },
    // Trait de crayon sur une feuille : la mine gratte le grain du papier au rythme de la
    // main (lente aux bouts, vive au milieu ; `round` : régulière, comme dans un rond)
    scratch(at: number, dur: number, vel: number, pitch = 1, round = false) {
        const b = current;
        if (!b) return;
        const pan = rand(-0.15, 0.15), out = output(b, pan, 0.05), p = vary(pitch, 0.06);
        const speed = (x: number) => round ? 0.75 + 0.25 * Math.sin(x * Math.PI * 4 - 1) : Math.sin(Math.PI * Math.min(1, x * 0.9 + 0.08)) ** 0.6;
        // le grain : le volume saute au hasard ~600 fois par seconde
        const steps = Math.max(12, Math.round(dur * 600));
        const grain = (rough: number) => Float32Array.from({length: steps}, (_, i) => {
            const x = i / (steps - 1), edge = Math.min(1, x * 14, (1 - x) * 9);
            return edge * speed(x) * (1 - rough + rough * Math.random() ** 1.6 * 1.7);
        });
        // la mine, sèche et aiguë, puis le papier, plus discret ; pas de grave : ce serait un choc, pas un grattement
        texture(b, out, {at, dur, gain: 0.6 * vel, type: "bandpass", f: 5200 * p, q: 0.8, curve: grain(0.85)});
        texture(b, out, {at, dur, gain: 0.45 * vel, type: "bandpass", f: 2700 * p, q: 1, curve: grain(0.8)});
    },
    // Gomme : frottements sourds, en allers-retours
    rub(at: number, dur: number, times: number) {
        const b = current;
        if (!b) return;
        const out = output(b, rand(-0.15, 0.15), 0.05);
        const curve = Float32Array.from({length: 80}, (_, i) => Math.abs(Math.sin(Math.PI * times * i / 79)) * rand(0.75, 1));
        texture(b, out, {at, dur, gain: 0.75, type: "bandpass", f: 900, q: 0.8, curve});
        texture(b, out, {at, dur, gain: 0.6, type: "lowpass", f: 320, q: 0.7, curve});
    },
    // Jeton de plastique contre une plaque creuse ; pitch : 1 = jeton posé, body : part du choc grave du plateau
    plastic(at: number, vel: number, pitch = 1, body = 1) {
        const b = current;
        if (!b) return;
        const out = output(b, rand(-0.15, 0.15), 0.08);
        const p = vary(pitch, 0.05);
        // claquement, puis la matière qui sonne : des modes serrés et très courts
        noise(b, out, {at, dur: 0.012, gain: 0.5 * vel, type: "highpass", f: 2600, attack: 0.0008});
        noise(b, out, {at, dur: 0.05, gain: 0.7 * vel, type: "bandpass", f: 1500 * p, q: 3, attack: 0.001});
        osc(b, out, {f: 1180 * p, to: 1090 * p, at, dur: 0.05, gain: 0.13 * vel, type: "triangle", attack: 0.001});
        osc(b, out, {f: 2310 * p, at, dur: 0.028, gain: 0.07 * vel, attack: 0.001});
        if (body > 0) {
            osc(b, out, {f: 265 * p, to: 185 * p, at, dur: 0.11, gain: 0.3 * vel * body, attack: 0.001});
            noise(b, out, {at, dur: 0.09, gain: 0.35 * vel * body, type: "lowpass", f: 700, to: 200, attack: 0.001});
        }
    },
    // Sifflet d'arbitre : deux notes proches qui battent entre elles
    whistle(at: number, dur: number) {
        const b = current;
        if (!b) return;
        const out = output(b, 0, 0.2);
        for (const f of [2350, 2410]) osc(b, out, {f, to: f * 1.01, at, dur, gain: 0.045, type: "triangle", attack: 0.01});
        noise(b, out, {at, dur, gain: 0.03, type: "bandpass", f: 2400, q: 4, attack: 0.01});
    },
    // Clameur des tribunes : un souffle qui enfle puis retombe
    crowd(at: number) {
        const b = current;
        if (!b) return;
        const out = output(b, 0, 0.5);
        for (const [f, gain] of [[620, 0.16], [1100, 0.1], [1900, 0.05]] as const) {
            noise(b, out, {at: at + rand(0, 0.06), dur: 1.7, gain, type: "bandpass", f, to: f * 1.15, q: 0.9, attack: 0.25});
        }
    },
    // Explosion (mine)
    boom(at = 0) {
        const b = current;
        if (!b) return;
        const out = output(b, 0, 0.5);
        osc(b, out, {f: 110, to: 30, at, dur: 0.9, gain: 0.5});
        noise(b, out, {at, dur: 1.2, gain: 0.35, type: "lowpass", f: 3000, to: 120, attack: 0.005});
        noise(b, out, {at: at + 0.05, dur: 0.6, gain: 0.1, type: "highpass", f: 3000, to: 8000});
    },
    // Scintillement (étincelles aiguës)
    sparkle(at = 0, count = 6, gain = 0.04) {
        for (let i = 0; i < count; i++) INSTRUMENTS.celesta({f: rand(2400, 4200), at: at + i * rand(0.03, 0.06), vel: gain * 8 * rand(0.5, 1)});
    },
    // Bourdonnement d'erreur
    buzz(at = 0, f = 110) {
        const b = current;
        if (!b) return;
        const out = output(b, 0, 0.1);
        osc(b, out, {f, at, dur: 0.22, gain: 0.07, type: "sawtooth", lowpass: {from: 1200, to: 300}});
        osc(b, out, {f: f * 1.06, at, dur: 0.22, gain: 0.06, type: "sawtooth", lowpass: {from: 1200, to: 300}});
    },
    // Roulement (bille, dés, rouleaux) : grains de bruit réguliers
    rattle(at: number, dur: number, rate: number, gain = 0.06, f = 3000) {
        const b = current;
        if (!b) return;
        const out = output(b, rand(-0.3, 0.3), 0.15);
        const count = Math.floor(dur * rate);
        for (let i = 0; i < count; i++) {
            noise(b, out, {at: at + i / rate + rand(0, 0.3 / rate), dur: 0.02, gain: gain * rand(0.5, 1), type: "bandpass", f: vary(f, 0.2), q: 4});
        }
    },
    // Sifflet qui glisse (montée ou chute)
    slide(from: number, to: number, dur: number, at = 0, gain = 0.08, type: OscillatorType = "sine") {
        const b = current;
        if (!b) return;
        const out = output(b, 0, reverbSend);
        osc(b, out, {f: from, to, at, dur, glide: dur, gain, type, attack: 0.02});
    },
};

// ---------- Gammes et mélodies ----------

export const SCALES = {
    majorPenta: [0, 2, 4, 7, 9],
    minorPenta: [0, 3, 5, 7, 10],
    major: [0, 2, 4, 5, 7, 9, 11],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11],
    insen: [0, 1, 5, 7, 10],
    hirajoshi: [0, 2, 3, 7, 8],
    wholeTone: [0, 2, 4, 6, 8, 10],
    blues: [0, 3, 5, 6, 7, 10],
} as const;

export const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// Note de rang `degree` dans la gamme (peut être négatif ou dépasser une octave)
export function degree(root: number, scale: readonly number[], d: number): number {
    const len = scale.length;
    const oct = Math.floor(d / len);
    const step = scale[((d % len) + len) % len]!;
    return midi(root + oct * 12 + step);
}

/**
 * Mélodie qui se promène dans la gamme : chaque coup bouge d'un ou deux degrés (jamais deux fois la même note),
 * tend à revenir vers le centre, et repart du centre après une pause. Des coups rapides font des petites phrases.
 */
export class Walker {
    private pos = 0;
    private last = 0;
    private dir = 1;
    private readonly span: number;

    constructor(span = 7) {
        this.span = span;
    }

    next(): number {
        const now = performance.now();
        if (now - this.last > 2500) this.pos = Math.floor(rand(-1, 2));
        this.last = now;
        if (Math.abs(this.pos) >= this.span || Math.random() < 0.25) this.dir = this.pos > 0 ? -1 : this.pos < 0 ? 1 : pick([-1, 1]);
        this.pos += this.dir * (Math.random() < 0.7 ? 1 : 2);
        return this.pos;
    }

    // Montée continue (glisser sur plusieurs cases)
    up(): number {
        const now = performance.now();
        if (now - this.last > 900) this.pos = Math.floor(rand(-2, 1));
        this.last = now;
        this.pos = this.pos >= this.span + 4 ? 0 : this.pos + 1;
        return this.pos;
    }
}
