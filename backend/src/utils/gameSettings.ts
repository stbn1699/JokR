/*
 * Réglages des jeux de l'onglet Multijoueur, choisis par le chef dans le salon d'attente.
 * - `variant` change le jeu (une seule à la fois) ; les autres réglages l'ajustent. Toutes les valeurs sont des textes.
 * - Sans `default`, la première valeur est celle des règles classiques. `when` : le réglage n'a de sens que pour ces
 *   valeurs d'un autre réglage ; sinon il est caché et garde sa valeur par défaut.
 * - Le serveur vérifie les choix (`cleanSettings`), le site dessine l'écran avec la même liste. La partie garde ses
 *   réglages dans son état : changer un réglage n'agit que sur la partie suivante.
 * Ajouter un réglage : ici, dans les règles du jeu, dans son robot, et dans les règles affichées si `hint` ne suffit pas.
 */

export type SettingOption = { value: string; label: string; hint?: string };
export type SettingDef = {
    key: string; label: string; options: readonly SettingOption[]; default?: string; when?: Readonly<Record<string, readonly string[]>>;
};

const FIRST = {
    key: "first", label: "Qui commence", options: [
        {value: "alterne", label: "Chacun son tour"},
        {value: "perdant", label: "Le perdant", hint: "Le perdant de la partie d'avant commence la suivante"},
        {value: "hasard", label: "Au hasard", hint: "Tiré au sort à chaque partie"},
    ],
} as const;

const MATCH = {
    key: "match", label: "Match", options: [
        {value: "1", label: "Une partie"},
        {value: "2", label: "2 victoires", hint: "Les parties s'enchaînent ; le premier à 2 victoires gagne le match"},
        {value: "3", label: "3 victoires", hint: "Les parties s'enchaînent ; le premier à 3 victoires gagne le match"},
        {value: "5", label: "5 victoires", hint: "Les parties s'enchaînent ; le premier à 5 victoires gagne le match"},
    ],
} as const;

// Mise en crédits, la même pour tous : le premier prend tout (voir services/rooms.ts). Le poker a sa propre cave.
const BET = {
    key: "bet", label: "Mise", options: [
        {value: "0", label: "Rien"},
        ...(["50", "100", "200", "500", "1000"] as const).map(value => ({
            value, label: `${value} crédits`, hint: "Chacun met la même somme, le gagnant prend tout. Ex æquo : on partage. Sans robots ni invités",
        })),
    ],
} as const;

export const GAME_SETTINGS = {
    morpion: [
        {key: "variant", label: "Variante", options: [
            {value: "classique", label: "Classique", hint: "Aligne tes signes avant l'autre"},
            {value: "ephemere", label: "Éphémère", hint: "Pas plus de signes que l'alignement n'en demande : en poser un de plus efface ton plus ancien"},
            {value: "envers", label: "À l'envers", hint: "Celui qui aligne ses signes perd"},
        ]},
        {key: "grid", label: "Grille", options: [
            {value: "3", label: "3 × 3", hint: "3 signes à aligner"},
            {value: "4", label: "4 × 4", hint: "4 signes à aligner"},
            {value: "5", label: "5 × 5", hint: "4 signes à aligner"},
            {value: "9", label: "9 × 9", hint: "5 signes à aligner"},
        ]},
        MATCH, FIRST, BET,
    ],
    ultime: [
        {key: "variant", label: "Variante", options: [
            {value: "classique", label: "Classique", hint: "Aligne trois petites grilles gagnées"},
            {value: "conquete", label: "Conquête", hint: "Les alignements ne comptent pas : le plus de petites grilles gagnées l'emporte"},
        ]},
        {key: "tie", label: "Sans alignement", when: {variant: ["classique"]}, options: [
            {value: "nul", label: "Match nul"},
            {value: "grilles", label: "Aux grilles", hint: "Le plus de petites grilles gagnées l'emporte"},
        ]},
        MATCH, FIRST, BET,
    ],
    quatre: [
        {key: "variant", label: "Variante", options: [
            {value: "classique", label: "Classique", hint: "Aligne tes jetons avant l'autre"},
            {value: "ejection", label: "Éjection", hint: "Au lieu de jouer, tu peux retirer un de tes jetons de la rangée du bas : la colonne descend"},
            {value: "envers", label: "À l'envers", hint: "Celui qui aligne ses jetons perd"},
            {value: "recolte", label: "Récolte", hint: "On remplit toute la grille : chaque alignement vaut un point"},
        ]},
        {key: "grid", label: "Grille", options: [
            {value: "7x6", label: "7 × 6"}, {value: "8x7", label: "8 × 7"}, {value: "9x7", label: "9 × 7"},
        ]},
        {key: "align", label: "Jetons à aligner", options: [{value: "4", label: "4"}, {value: "5", label: "5"}]},
        MATCH, FIRST, BET,
    ],
    yams: [
        {key: "variant", label: "Variante", options: [
            {value: "classique", label: "Classique", hint: "13 cases, dans l'ordre que tu veux"},
            {value: "descendante", label: "Descendante", hint: "Les cases se remplissent de haut en bas, sans choix"},
            {value: "montante", label: "Montante", hint: "Les cases se remplissent de bas en haut, sans choix"},
            {value: "eclair", label: "Éclair", hint: "6 cases seulement : Brelan, Carré, Full, Grande suite, Yams et Chance"},
        ]},
        {key: "rolls", label: "Lancers par tour", default: "3", options: [
            {value: "2", label: "2"}, {value: "3", label: "3"}, {value: "4", label: "4"},
        ]},
        {key: "bonus", label: "Bonus du haut", when: {variant: ["classique", "descendante", "montante"]}, options: [
            {value: "35", label: "+35 dès 63"}, {value: "0", label: "Aucun"},
        ]},
        {key: "extra", label: "Yams supplémentaires", options: [
            {value: "0", label: "Rien de plus"},
            {value: "100", label: "+100 chacun", hint: "Une fois ton Yams inscrit à 50, chaque nouveau Yams rapporte 100 points de plus"},
        ]},
        FIRST, BET,
    ],
    chromo: [
        {key: "variant", label: "Variante", options: [
            {value: "classique", label: "Classique", hint: "Une manche : le premier qui vide sa main gagne"},
            {value: "points", label: "Course aux points", hint: "Plusieurs manches : le gagnant marque les points restés dans les mains des autres"},
            {value: "elimination", label: "Élimination", hint: "20 cartes en main ou plus, et tu es éliminé"},
        ]},
        {key: "target", label: "Points pour gagner", default: "300", when: {variant: ["points"]}, options: [
            {value: "200", label: "200"}, {value: "300", label: "300"}, {value: "500", label: "500"},
        ]},
        {key: "stack", label: "Cumul des +2 et +4", options: [
            {value: "oui", label: "Permis", hint: "Un +2 se renvoie avec un +2 ou un Caméléon +4"},
            {value: "identique", label: "Même carte", hint: "Un +2 ne se renvoie qu'avec un +2, un Caméléon +4 qu'avec un Caméléon +4"},
            {value: "non", label: "Interdit", hint: "Le joueur visé pioche tout de suite et passe son tour"},
        ]},
        {key: "hand", label: "Cartes au départ", default: "7", options: [
            {value: "5", label: "5"}, {value: "7", label: "7"}, {value: "10", label: "10"},
        ]},
        {key: "draw", label: "Pioche", options: [
            {value: "une", label: "Une carte"},
            {value: "jusqua", label: "Jusqu'à pouvoir jouer", hint: "On pioche jusqu'à trouver une carte qui se pose"},
        ]},
        FIRST, BET,
    ],
    billard: [
        {key: "variant", label: "Variante", options: [
            {value: "huit", label: "Jeu de la 8", hint: "Rentre ton groupe, puis la noire"},
            {value: "neuf", label: "Jeu de la 9", hint: "Touche toujours la plus petite en premier ; rentrer la 9 sans faute gagne, même tôt"},
            {value: "suite", label: "À la suite", hint: "La 1, puis la 2, puis la 3… Une bille rentrée hors de son tour revient. Le plus de billes gagne"},
        ]},
        {key: "eight", label: "Pour rentrer la 8", when: {variant: ["huit"]}, options: [
            {value: "libre", label: "Poche libre"},
            {value: "annoncee", label: "Poche annoncée", hint: "Choisis la poche avant de tirer ; dans une autre, tu perds"},
            {value: "opposee", label: "Poche opposée", hint: "En face de la poche où est tombée ta dernière bille ; dans une autre, tu perds"},
            {value: "bande1", label: "Après une bande", hint: "La 8 doit toucher une bande avant de tomber, sinon tu perds"},
            {value: "bande2", label: "Après deux bandes", hint: "La 8 doit toucher deux bandes avant de tomber, sinon tu perds"},
        ]},
        {key: "early", label: "8 rentrée à la casse", when: {variant: ["huit"]}, options: [
            {value: "replacee", label: "Replacée"}, {value: "gagne", label: "Gagne"}, {value: "perd", label: "Perd"},
        ]},
        {key: "balls", label: "Nombre de billes", when: {variant: ["huit", "suite"]}, options: [
            {value: "15", label: "15"}, {value: "7", label: "7", hint: "Partie courte (jeu de la 8 : 3 rouges, 3 jaunes et la 8)"},
        ]},
        {key: "rack", label: "Disposition", when: {variant: ["huit", "suite"]}, options: [
            {value: "triangle", label: "Groupées", hint: "En triangle, comme d'habitude"},
            {value: "eparpillees", label: "Éparpillées", hint: "Au hasard sur la table"},
            {value: "camps", label: "Deux camps", hint: "Un groupe de chaque côté, la bille du milieu entre les deux"},
            {value: "ligne", label: "En ligne", hint: "Au milieu, dans la longueur"},
            {value: "cercle", label: "En cercle", hint: "Autour de la bille du milieu"},
        ]},
        {key: "foul", label: "Après une faute", options: [
            {value: "main", label: "Blanche en main", hint: "L'adversaire la pose où il veut"},
            {value: "ligne", label: "Derrière la ligne", hint: "L'adversaire la pose derrière la ligne de casse"},
            {value: "deux", label: "Deux coups", hint: "La blanche reste où elle est, l'adversaire peut manquer une fois (tombée : posée derrière la ligne)"},
        ]},
        {key: "aim", label: "Aide de visée", options: [
            {value: "longue", label: "Longue"},
            {value: "courte", label: "Courte", hint: "Seulement le début de la trajectoire"},
            {value: "aucune", label: "Aucune"},
        ]},
        {key: "spin", label: "Effets", options: [{value: "oui", label: "Permis"}, {value: "non", label: "Interdits"}]},
        MATCH, FIRST, BET,
    ],
    foot: [
        {key: "goals", label: "Buts pour gagner", default: "3", options: [
            {value: "1", label: "1", hint: "But en or : le premier but gagne"}, {value: "2", label: "2"}, {value: "3", label: "3"}, {value: "5", label: "5"},
        ]},
        {key: "time", label: "Temps par tir", default: "25", options: [
            {value: "15", label: "15 s"}, {value: "25", label: "25 s"}, {value: "45", label: "45 s"},
            {value: "0", label: "Sans limite", hint: "Chacun réfléchit aussi longtemps qu'il veut"},
        ]},
        {key: "passes", label: "Passes d'affilée", default: "2", options: [
            {value: "1", label: "1", hint: "Une passe, puis un dernier tir"}, {value: "2", label: "2", hint: "Deux passes, puis un dernier tir"}, {value: "3", label: "3"}, {value: "5", label: "5"},
            {value: "0", label: "Sans limite", hint: "On rejoue après chaque passe"},
        ]},
        MATCH, FIRST, BET,
    ],
    poker: [
        {key: "variant", label: "Variante", options: [
            {value: "ferme", label: "Fermé, à l'ancienne", hint: "5 cartes cachées, on en change jusqu'à 3, et deux tours de mises"},
            {value: "holdem", label: "Texas Hold'em", hint: "2 cartes cachées et 5 cartes communes, quatre tours de mises"},
        ]},
        {key: "stakes", label: "On joue", options: [
            {value: "credits", label: "Vrais crédits", hint: "De vrais crédits JokR, entre comptes : ni invités, ni robots à la table"},
            {value: "jetons", label: "Faux jetons", hint: "Personne ne dépense ni ne gagne de crédits : invités et robots bienvenus"},
        ]},
        {key: "cave", label: "Cave", default: "200", options: [
            {value: "100", label: "100"}, {value: "200", label: "200"}, {value: "500", label: "500"}, {value: "1000", label: "1000"},
        ]},
    ],
} as const satisfies Record<string, readonly SettingDef[]>;

export type SettingsGame = keyof typeof GAME_SETTINGS;
export type Settings = Record<string, string>;
// Réglages d'un jeu, avec leurs valeurs possibles
export type SettingsOf<G extends SettingsGame> = {
    [D in (typeof GAME_SETTINGS)[G][number] as D["key"]]: D["options"][number]["value"];
};

export const settingDefs = (game: SettingsGame): readonly SettingDef[] => GAME_SETTINGS[game];

const defaultOf = (def: SettingDef) => def.default ?? def.options[0]!.value;

export const defaultSettings = <G extends SettingsGame>(game: G) =>
    Object.fromEntries(settingDefs(game).map(d => [d.key, defaultOf(d)])) as SettingsOf<G>;

// Crédits que chaque joueur met pour la prochaine partie (null : rien en jeu)
export function stakeOf(game: SettingsGame, settings: Settings): number | null {
    if (game === "poker") return settings.stakes === "credits" ? Number(settings.cave) : null;
    return Number(settings.bet) || null;
}

// Le réglage a un sens avec les autres choix
export const settingShown = (def: SettingDef, settings: Settings) =>
    Object.entries(def.when ?? {}).every(([key, values]) => values.includes(settings[key] ?? ""));

// Réglages complets et permis : une valeur inconnue, ou d'un réglage caché, devient celle par défaut
export function cleanSettings(game: SettingsGame, raw: unknown): Settings {
    const given = typeof raw === "object" && raw !== null ? raw as Record<string, unknown> : {};
    const out: Settings = {};
    for (const def of settingDefs(game)) {
        const value = Object.hasOwn(given, def.key) ? given[def.key] : undefined;
        const known = def.options.some(o => o.value === value) && settingShown(def, out);
        out[def.key] = known ? value as string : defaultOf(def);
    }
    return out;
}

// Ce qui change par rapport aux règles classiques (résumé montré à tout le salon)
export function changedSettings(game: SettingsGame, settings: Settings): { key: string; label: string; value: string; hint: string | null }[] {
    return settingDefs(game).flatMap(def => {
        const option = def.options.find(o => o.value === settings[def.key]);
        if (!option || option.value === defaultOf(def) || !settingShown(def, settings)) return [];
        return [{key: def.key, label: def.label, value: option.label, hint: option.hint ?? null}];
    });
}

/*
 * Préréglages : plusieurs réglages choisis d'un coup, montrés en haut de l'écran des réglages. Seulement ce qui change
 * par rapport aux règles classiques. Le match, qui commence et la mise n'en font pas partie : ils restent comme le chef les a mis.
 */
export type SettingPreset = { key: string; label: string; hint: string; settings: Settings };

const PRESETS: Partial<Record<SettingsGame, readonly SettingPreset[]>> = {
    yams: [
        {key: "eclair", label: "Éclair", hint: "Six cases seulement, pour une partie rapide", settings: {variant: "eclair"}},
        {key: "exigeant", label: "Exigeant", hint: "Les cases de bas en haut, avec deux lancers par tour", settings: {variant: "montante", rolls: "2"}},
    ],
    chromo: [
        {key: "officiel", label: "Officiel", hint: "Sans cumul des +2 et +4, en plusieurs manches jusqu'à 500 points",
            settings: {variant: "points", target: "500", stack: "non"}},
        {key: "impitoyable", label: "Impitoyable", hint: "Cumul, pioche jusqu'à pouvoir jouer, éliminé à 20 cartes",
            settings: {variant: "elimination", stack: "oui", draw: "jusqua"}},
    ],
    billard: [
        {key: "bar", label: "Règles du bar", hint: "La 8 après une bande, deux coups après une faute", settings: {eight: "bande1", foul: "deux"}},
        {key: "courte", label: "Partie courte", hint: "7 billes au lieu de 15", settings: {balls: "7"}},
        {key: "expert", label: "Expert", hint: "La 8 après deux bandes, sans aide de visée", settings: {eight: "bande2", aim: "aucune"}},
    ],
};

export const settingPresets = (game: SettingsGame): readonly SettingPreset[] => PRESETS[game] ?? [];

const KEPT_BY_PRESETS = ["match", "first", "bet"];

// Réglages complets après le choix d'un préréglage
export function applyPreset(game: SettingsGame, preset: SettingPreset, current: Settings): Settings {
    const kept = Object.fromEntries(Object.entries(current).filter(([key]) => KEPT_BY_PRESETS.includes(key)));
    return cleanSettings(game, {...kept, ...preset.settings});
}

// Préréglage qui correspond exactement aux réglages (null : aucun)
export const activePreset = (game: SettingsGame, settings: Settings): SettingPreset | null =>
    settingPresets(game).find(p => Object.entries(applyPreset(game, p, settings)).every(([key, value]) => settings[key] === value)) ?? null;
