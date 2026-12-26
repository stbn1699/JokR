import {CHROMO_FX, chromoCard, chromoNext, type ChromoEvent} from "../../../backend/src/utils/chromo.ts";
import {chromoBackUrl, chromoCardUrl, type ChromoSkin} from "../../Services/chromoSkins.ts";
import {sound} from "../../Services/sound.ts";

/**
 * Animations de Chromo : mélange du paquet, distribution, cartes posées et piochées qui volent, défausse remélangée.
 *
 * Le plateau (Chromo.tsx) affiche toujours l'état final tout de suite ; ces animations passent par-dessus, dans une
 * couche fixe posée sur <body> (sous les feuilles, z-index 100), et cachent le temps du vol ce qui n'est « pas encore
 * arrivé » (la carte du dessus de la défausse, les cartes nouvelles de ma main, les cartes des joueurs pendant la
 * donne) avec une animation d'opacité, sans toucher à l'état React.
 * Les évènements s'enchaînent sur une file : une carte posée par un robot attend la fin de la donne, un +2 renvoyé
 * attend que le précédent soit arrivé.
 * Les éléments du plateau sont retrouvés par leurs classes et data-* (voir Chromo.tsx) ; un élément absent (spectateur,
 * joueur hors de l'écran) fait simplement partir ou arriver la carte du centre de la pioche.
 * Chaque carte sonne : elle glisse en partant de la pioche et claque en arrivant sur la défausse. Les cartes à effet ont
 * en plus leur son, un mot au-dessus du joueur visé (« +4 », « Passe ! ») et une onde de la couleur choisie.
 * Avec « réduire les animations » (prefers-reduced-motion), rien ne vole mais les sons restent ; quand la page n'est pas
 * à l'écran, il ne se passe rien.
 * La fin de chaque effet (carte retirée, élément de nouveau visible) passe par des minuteurs, pas par la fin des
 * animations : quand la page passe en arrière-plan, le navigateur met les animations en pause, pas les minuteurs.
 */

// durées (ms) : CHROMO_FX, dans backend/src/utils/chromo.ts, que le serveur lit aussi pour faire attendre les robots
const {intro: INTRO, shuffle: SHUFFLE, deal: DEAL, play: FLIGHT, draw: DRAW, drawGap: DRAW_GAP} = CHROMO_FX;

// part du vol où la carte paraît arrivée (le mouvement ralentit à la fin) : c'est là qu'elle claque
const LANDING = 0.6;
// les prises de pose montent doucement : le plus fort arrive ce temps après leur début
const PLACE_LEAD_MS = 170;
const NOTE_MS = 1300;

// ce qu'il faut savoir de la table pour trouver le joueur visé par une carte
export type ChromoTable = { dir: 1 | -1; seats: number; out: number[]; pending: number };

type Rect = { x: number; y: number; w: number; h: number };

const rectOf = (el: Element | null | undefined): Rect | null => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width > 0 ? {x: r.left, y: r.top, w: r.width, h: r.height} : null;
};

// une carte de même proportion (2:3) centrée dans `r`, de la largeur donnée
const cardIn = (r: Rect, w: number): Rect => ({x: r.x + (r.w - w) / 2, y: r.y + (r.h - w * 1.5) / 2, w, h: w * 1.5});

// la plus grande carte (2:3) qui tient dans `r`, centrée : un bouton de ma main est un peu plus haut que sa carte, la
// place d'un joueur est large et basse. La carte qui vole a toujours la forme d'une carte, ses deux bouts aussi.
const fitCard = (r: Rect): Rect => cardIn(r, Math.min(r.w, r.h / 1.5));

export class ChromoFx {
    private readonly layer: HTMLDivElement;
    private readonly root: HTMLElement;
    private readonly skin: ChromoSkin;
    private readonly you: number;
    private readonly timers = new Set<number>();
    private readonly anims = new Set<Animation>(); // celles posées sur le plateau, annulées par destroy
    private readonly still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    private queueEnd = 0; // fin de la dernière animation prévue (performance.now())
    private landed: HTMLElement[] = []; // cartes posées arrivées, gardées tant que la vraie carte du dessus est cachée
    // où était la carte que je viens de toucher (elle a disparu de ma main quand l'évènement arrive)
    played: { card: number; rect: Rect } | null = null;

    constructor(root: HTMLElement, skin: ChromoSkin, you: number) {
        this.root = root;
        this.skin = skin;
        this.you = you;
        this.layer = document.createElement("div");
        this.layer.className = "chromo-fx";
        this.layer.setAttribute("aria-hidden", "true");
        document.body.appendChild(this.layer);
    }

    destroy() {
        this.timers.forEach(t => window.clearTimeout(t));
        this.timers.clear();
        this.anims.forEach(a => a.cancel());
        this.anims.clear();
        this.layer.remove();
    }

    rememberPlayed(card: number, el: Element) {
        const rect = rectOf(el);
        this.played = rect ? {card, rect} : null;
    }

    // --- éléments du plateau ---

    private q(selector: string) {
        return this.root.querySelector(selector);
    }

    private deck() {
        return rectOf(this.q(".chromo-deck .chromo-card"));
    }

    private seat(seat: number) {
        const cards = this.q(`.chromo-seat[data-seat="${seat}"] .chromo-seat-cards`);
        return rectOf(cards?.querySelector(".chromo-card") ?? cards);
    }

    // le milieu de ma main, quand on ne sait plus où était la carte
    private handMiddle() {
        const hand = rectOf(this.q(".chromo-hand"));
        const any = rectOf(this.q(".chromo-hand-card"));
        return hand && any ? cardIn(hand, any.w) : null;
    }

    private handCard(card: number) {
        // l'image de la carte, pas son bouton (un peu plus haut qu'elle)
        return this.q(`.chromo-hand-card[data-card="${card}"] .chromo-card`);
    }

    // --- file d'attente ---

    // place une animation de `length` ms après les précédentes ; renvoie son départ, en ms à partir de maintenant
    private slot(length: number) {
        const now = performance.now();
        const start = Math.max(now, this.queueEnd);
        this.queueEnd = start + length;
        return start - now;
    }

    private later(ms: number, fn: () => void) {
        const t = window.setTimeout(() => {
            this.timers.delete(t);
            fn();
        }, ms);
        this.timers.add(t);
    }

    // cache un élément pendant `ms` (il réapparaît tout seul à la fin)
    private hide(el: Element | null | undefined, ms: number) {
        if (!el || ms <= 0) return null;
        const anim = el.animate([{opacity: 0}, {opacity: 0}], {duration: ms});
        this.anims.add(anim);
        anim.oncancel = () => this.anims.delete(anim);
        this.later(ms, () => anim.cancel());
        return anim;
    }

    // --- une carte qui vole ---

    /**
     * Fait voler une carte de `from` à `to` (rectangles d'écran, lus au départ par les fonctions), après `delay` ms.
     * `face` : la carte montrée (null = dos) ; `flip` : part de dos et se retourne en route. `keep` : reste posée à
     * l'arrivée (retirée par `clearLanded`).
     */
    private fly(o: {
        delay: number; duration: number; from: () => Rect | null; to: () => Rect | null; face: number | null; flip?: boolean;
        keep?: boolean; spin?: number; sound?: "place" | "slide";
    }) {
        this.later(o.delay, () => {
            if (document.hidden) return;
            const rawFrom = o.from() ?? this.deck();
            const rawTo = o.to() ?? this.deck();
            if (!rawFrom || !rawTo) return;
            const from = fitCard(rawFrom), to = fitCard(rawTo);
            const img = document.createElement("img");
            img.className = "chromo-fx-card";
            const faceUrl = o.face === null ? chromoBackUrl(this.skin) : chromoCardUrl(this.skin, o.face);
            img.src = o.flip ? chromoBackUrl(this.skin) : faceUrl;
            Object.assign(img.style, {left: `${from.x}px`, top: `${from.y}px`, width: `${from.w}px`, height: `${from.h}px`});
            this.layer.appendChild(img);
            if (o.sound === "slide") sound.game("cardSlide");
            if (o.sound === "place") this.later(o.duration * LANDING - PLACE_LEAD_MS, () => sound.game("cardPlace"));

            const dx = to.x + to.w / 2 - (from.x + from.w / 2);
            const dy = to.y + to.h / 2 - (from.y + from.h / 2);
            const scale = to.w / from.w;
            const spin = o.spin ?? 0;
            // une carte posée arrive droite, exactement sur la vraie : pas de saut quand elle la remplace
            const end = `translate(${dx}px, ${dy}px) rotate(${o.keep ? 0 : spin}deg) scale(${scale})`;
            // à mi-chemin, un peu plus haut et plus gros : la carte « décolle »
            const mid = `translate(${dx / 2}px, ${dy / 2 - 18}px) rotate(${spin / 2}deg) scale(${(1 + scale) / 2 * 1.08})`;
            const frames: Keyframe[] = o.flip
                ? [{transform: "none"}, {transform: `${mid} scaleX(0)`, offset: 0.5}, {transform: end}]
                : [{transform: "none"}, {transform: mid, offset: 0.5}, {transform: end}];
            img.animate(frames, {duration: o.duration, easing: "cubic-bezier(0.3, 0.7, 0.3, 1)", fill: "forwards"});
            if (o.flip) this.later(o.duration / 2, () => img.src = faceUrl);
            if (o.keep) this.landed.push(img);
            else this.later(o.duration, () => img.remove());
        });
    }

    private clearLanded() {
        this.landed.forEach(el => el.remove());
        this.landed = [];
    }

    // cache la carte du dessus de la défausse (et sa couleur, son cumul) pendant `ms`, puis retire les cartes posées
    private hideTopUntil(ms: number) {
        this.topHides.forEach(a => a.cancel());
        this.topHides = [...this.root.querySelectorAll(".chromo-discard > :not(.under)")]
            .map(el => this.hide(el, ms)).filter(a => a !== null);
        const token = ++this.topToken;
        // la vraie carte réapparaît à `ms` : on retire celles qui ont volé juste après, sans clignement
        this.later(ms + 60, () => {
            if (token === this.topToken) this.clearLanded();
        });
    }

    private topHides: Animation[] = [];
    private topToken = 0;

    // --- mélange ---

    // le paquet coupé en deux, les moitiés s'entrecroisent deux fois (≈ 900 ms)
    private shuffle(delay: number) {
        const cards = 8;
        this.later(delay, () => {
            const deck = this.deck();
            if (!deck || document.hidden) return;
            const deckEl = this.q(".chromo-deck");
            this.hide(deckEl, SHUFFLE - 50);
            for (let i = 0; i < cards; i++) {
                const img = document.createElement("img");
                img.className = "chromo-fx-card";
                img.src = chromoBackUrl(this.skin);
                Object.assign(img.style, {left: `${deck.x}px`, top: `${deck.y - i * 0.6}px`, width: `${deck.w}px`});
                this.layer.appendChild(img);
                const side = i % 2 === 0 ? -1 : 1;
                const out = `translateX(${side * deck.w * 0.62}px) rotate(${side * 9}deg)`;
                img.animate([
                    {transform: "none"},
                    {transform: out, offset: 0.22},
                    {transform: `translateY(${-i * 1.5}px)`, offset: 0.45},
                    {transform: out, offset: 0.67},
                    {transform: "none"},
                ], {duration: SHUFFLE - 50 - cards * 6, delay: i * 6, easing: "ease-in-out"});
                this.later(SHUFFLE - 50, () => img.remove());
            }
            sound.game("cardShuffle");
            this.later(430, () => sound.game("cardShuffle"));
        });
    }

    // --- cartes à effet ---

    // un mot qui monte au-dessus d'un élément du plateau
    private note(at: Rect | null, text: string) {
        if (!at || document.hidden) return;
        const el = document.createElement("span");
        el.className = "chromo-fx-note";
        el.textContent = text;
        // un joueur tout à droite ou tout à gauche : le mot reste à l'écran
        const x = Math.max(60, Math.min(window.innerWidth - 60, at.x + at.w / 2));
        Object.assign(el.style, {left: `${x}px`, top: `${at.y + at.h / 2}px`});
        this.layer.appendChild(el);
        this.later(NOTE_MS, () => el.remove());
    }

    // un joueur est touché : son cadre (ou ma main) tremble, et le mot s'affiche
    private hit(seat: number, text: string) {
        const mine = seat === this.you;
        const el = this.q(mine ? ".chromo-hand" : `.chromo-seat[data-seat="${seat}"]`);
        // sous le cadre d'un joueur, pour ne pas cacher son nom
        const at = rectOf(el);
        this.note(at && !mine ? {...at, y: at.y + at.h * 0.7} : at, text);
        if (!el || this.still) return;
        const anim = el.animate([0, -7, 7, -5, 5, 0].map(x => ({translate: `${x}px 0`})), {duration: 380});
        this.anims.add(anim);
        anim.onfinish = anim.oncancel = () => this.anims.delete(anim);
    }

    // l'onde de couleur d'un Caméléon, autour de la défausse
    private wave(color: number | null) {
        const at = rectOf(this.q(".chromo-discard .top"));
        if (!at || color === null || this.still) return;
        const el = document.createElement("span");
        el.className = "chromo-fx-wave";
        el.style.setProperty("--wave", this.skin.colors[color]!);
        Object.assign(el.style, {left: `${at.x + at.w / 2}px`, top: `${at.y + at.h / 2}px`, width: `${at.h}px`});
        this.layer.appendChild(el);
        this.later(900, () => el.remove());
    }

    // la carte vient de se poser : son effet
    private effect(card: number, color: number | null, seat: number, table: ChromoTable) {
        const {kind} = chromoCard(card);
        const target = chromoNext({hands: Array.from({length: table.seats}, () => []), dir: table.dir, out: table.out}, seat);
        const discard = rectOf(this.q(".chromo-discard .top"));
        switch (kind) {
            case "plus2":
            case "cameleon4":
                if (kind === "cameleon4") this.wave(color);
                sound.game("chromoPlus", Math.max(table.pending, kind === "plus2" ? 2 : 4));
                return;
            case "cameleon":
                this.wave(color);
                sound.game("chromoWild");
                return;
            case "saute":
                sound.game("chromoSkip");
                this.hit(target, "Passe !");
                return;
            case "demitour":
                sound.game("chromoReverse");
                this.note(discard, "Demi-tour !");
                return;
        }
    }

    // --- ce que le plateau appelle ---

    /**
     * Début de partie : mélange, distribution d'une carte à la fois en partant de la gauche du donneur, puis la
     * première carte retournée sur la défausse. `hand` : mes cartes dans l'ordre affiché ; `counts` : cartes de chacun.
     */
    deal(dealer: number, counts: number[], hand: number[], top: number) {
        if (this.still || document.hidden) return;
        const n = counts.length;
        const rounds = Math.max(...counts);
        // même calcul que chromoPause (backend/src/utils/chromo.ts), qui fait attendre les robots
        const gap = CHROMO_FX.dealGap(counts.reduce((a, b) => a + b, 0));
        // un temps pour que le plateau finisse d'arriver (on lit les positions des cartes au départ de chaque vol)
        const shuffleAt = this.slot(INTRO + SHUFFLE) + INTRO;
        this.shuffle(shuffleAt);

        const dealStart = shuffleAt + SHUFFLE;
        const arrivals = new Map<number, number>(); // siège → arrivée de sa dernière carte
        let k = 0;
        for (let r = 0; r < rounds; r++) {
            for (let i = 1; i <= n; i++) {
                const seat = (dealer + i) % n;
                if (r >= counts[seat]!) continue;
                const delay = dealStart + k++ * gap;
                if (seat === this.you) {
                    const card = hand[r];
                    if (card === undefined) continue;
                    const el = this.handCard(card);
                    this.hide(el, delay + DEAL);
                    this.fly({delay, duration: DEAL, from: () => this.deck(), to: () => rectOf(el), face: card, flip: true, sound: "slide"});
                } else {
                    this.fly({delay, duration: DEAL, from: () => this.deck(), to: () => this.seat(seat), face: null, spin: -8, sound: "slide"});
                }
                arrivals.set(seat, delay + DEAL);
            }
        }
        // les cartes des autres apparaissent quand leur dernière carte arrive
        arrivals.forEach((at, seat) => {
            if (seat !== this.you) this.hide(this.q(`.chromo-seat[data-seat="${seat}"] .chromo-seat-cards`), at);
        });

        const flipAt = dealStart + k * gap + DEAL;
        const end = flipAt + FLIGHT;
        this.queueEnd = performance.now() + end;
        this.root.dataset.fx = "deal";
        this.later(end, () => delete this.root.dataset.fx);
        this.hideTopUntil(end);
        this.fly({
            delay: flipAt, duration: FLIGHT, from: () => this.deck(), to: () => rectOf(this.q(".chromo-discard .top")),
            face: top, flip: true, keep: true, sound: "place",
        });
    }

    /** Un évènement arrivé du serveur. `newCards` : mes cartes apparues avec cette pioche (ordre d'arrivée). */
    event(e: ChromoEvent, newCards: number[], table: ChromoTable) {
        if (document.hidden) return;
        if (this.still) {
            if (e.type === "play") {
                sound.game("cardPlace");
                this.effect(e.card, e.color, e.seat, table);
            } else if (e.type === "draw") sound.game("cardSlide");
            else if (e.type === "out") sound.game("chromoOut");
            else if (e.type === "reshuffle") sound.game("cardShuffle");
            return;
        }
        switch (e.type) {
            case "play": {
                const mine = e.seat === this.you;
                const played = mine && this.played?.card === e.card ? this.played.rect : null;
                if (mine) this.played = null;
                const delay = this.slot(FLIGHT);
                this.hideTopUntil(delay + FLIGHT);
                this.fly({
                    delay, duration: FLIGHT, face: e.card, keep: true, sound: "place", spin: mine ? -6 : 8,
                    from: () => played ?? (mine ? this.handMiddle() : this.seat(e.seat)),
                    to: () => rectOf(this.q(".chromo-discard .top")),
                    // une carte d'un autre part de dos et se retourne en route
                    flip: !mine,
                });
                this.later(delay + FLIGHT * LANDING + 60, () => this.effect(e.card, e.color, e.seat, table));
                return;
            }
            case "draw": {
                const count = Math.min(e.count, CHROMO_FX.drawMax);
                const delay = this.slot(DRAW + (count - 1) * DRAW_GAP);
                if (e.pending) this.later(delay, () => this.hit(e.seat, `+${e.count}`));
                for (let i = 0; i < count; i++) {
                    const at = delay + i * DRAW_GAP;
                    if (e.seat === this.you) {
                        const card = newCards[i];
                        const el = card === undefined ? null : this.handCard(card);
                        this.hide(el, at + DRAW);
                        this.fly({delay: at, duration: DRAW, from: () => this.deck(), to: () => rectOf(el), face: card ?? null, flip: card !== undefined, sound: "slide"});
                    } else {
                        this.fly({delay: at, duration: DRAW, from: () => this.deck(), to: () => this.seat(e.seat), face: null, spin: -8, sound: "slide"});
                    }
                }
                return;
            }
            case "reshuffle": {
                // quelques cartes de la défausse repartent dans la pioche, qu'on mélange
                const {reshuffleCards: cards, reshuffleGap: gap} = CHROMO_FX;
                const delay = this.slot(cards * gap + DRAW + SHUFFLE);
                for (let i = 0; i < cards; i++) {
                    this.fly({
                        delay: delay + i * gap, duration: DRAW, face: null, sound: "slide",
                        from: () => rectOf(this.q(".chromo-discard .top")), to: () => this.deck(),
                    });
                }
                this.shuffle(delay + cards * gap + DRAW);
                return;
            }
            case "out":
                this.later(this.slot(0), () => {
                    sound.game("chromoOut");
                    this.hit(e.seat, "Éliminé !");
                });
                return;
            case "keep":
            case "start":
                return;
        }
    }
}
