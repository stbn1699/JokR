/**
 * Catalogue des cosmétiques, partagé par la boutique (ShopPage) et la page Personnaliser (CustomizePage) :
 * les catégories (dégradés, billes, jetons, effets…) avec, pour chaque objet, sa vignette et son grand aperçu,
 * et la mise en place d'un objet possédé (equip).
 */

import type {ReactNode} from "react";
import {shopService} from "../../Services/shop.service.ts";
import {
    ANIMATED_BACKGROUNDS,
    ANIMATED_PRICE,
    DEFAULT_BACKGROUND,
    DEFAULT_PATTERN_COLORS,
    GRADIENT_PRICE,
    GRADIENTS,
    gradientCss,
    NOEL_ANIMATED_BACKGROUNDS,
    NOEL_GRADIENTS,
    SEASON_ANIMATED_BACKGROUNDS,
    SEASON_GRADIENTS,
    PATTERN_COLOR_PRICE,
    PATTERN_COLORS,
    PATTERN_PRICE,
    patternCss,
    PATTERNS,
    TIER_GRADIENTS,
} from "../../Services/shopCatalog.ts";
import {DEFAULT_BALL_ID, setMyPlinkoBall, usePlinkoBalls} from "../../Services/plinkoBalls.ts";
import {CHIP_VALUES} from "../../Services/chips.ts";
import {DEFAULT_CHIP_SET_ID, setMyChipSet, useChipSets} from "../../Services/chipSets.ts";
import {imageCss, useImageBackgrounds} from "../../Services/imageBackgrounds.ts";
import {DEFAULT_VICTORY_ID, setMyVictoryEffect, VICTORY_EFFECTS, VICTORY_PRICE} from "../../Services/victoryEffects.ts";
import {DICE_PRICE, DICE_SKINS} from "../../Services/diceSkins.ts";
import {YAMS_FELT_PRICE, YAMS_FELTS} from "../../Services/yamsFelts.ts";
import {POOL_BALLS, POOL_BALLS_PRICE, POOL_CUE_PRICE, POOL_CUES, POOL_TABLE_PRICE, POOL_TABLES} from "../../Services/poolStyles.ts";
import {equipStyle, type StyleKind} from "../../Services/gameStyles.ts";
import {DicePreview, DiceThumb, FeltPreview, FeltThumb} from "./DiceArt.tsx";
import {PoolBallsArt, PoolCueArt, PoolTableArt} from "./PoolArt.tsx";
import {IMAGE_VEIL} from "./SiteBackground.tsx";
import {Previews} from "./ShopPreviews.tsx";
import PlinkoPreview from "./PlinkoPreview.tsx";
import AnimatedBackground from "./AnimatedBackground.tsx";
import {VictoryPreview, VictoryThumb} from "./VictoryArt.tsx";
import ChipStack from "../Hasard/Roulette/ChipStack.tsx";
import {Mosaic} from "./ShopArt.tsx";
import {UPGRADES} from "../../../backend/src/utils/upgrades.ts";
import {GameIcon, UpgradeIcon} from "./UpgradeArt.tsx";
import {UPGRADE_SECTIONS} from "../../Services/upgrades.ts";

// ce que l'objet personnalise (pour l'utiliser une fois acheté)
// (pattern : un motif, à porter avec deux couleurs ; color : une couleur de motif)
export type Kind = "background" | "pattern" | "color" | "ball" | "chips" | "victory" | "dice" | "yams-felt" | "pool-table" | "pool-balls"
    | "pool-cue" | "upgrade";

// les objets qui sont des styles de jeu (dés, tapis, billes, queue) : leur sorte (voir Services/gameStyles.ts)
export const STYLE_OF: Partial<Record<Kind, StyleKind>> = {
    "dice": "dice-skin", "yams-felt": "yams-felt", "pool-table": "pool-table", "pool-balls": "pool-balls", "pool-cue": "pool-cue",
};

// Vignettes en largeur : ce qui couvre un écran ou une table (billes, jetons, dés… ont une vignette plus haute)
const WIDE: Kind[] = ["background", "pattern", "victory", "pool-table", "pool-cue"];
export const isWide = (kind: Kind) => WIDE.includes(kind);

export type Item = {
    id: string;
    name: string;
    price: number;
    // couleur de palier : débloquée par le niveau, jamais achetée
    minLevel?: number;
    // offert à tout le monde (fond par défaut, bille et jetons classiques)
    free?: boolean;
    // pas encore en vente
    soon?: boolean;
    // objet d'événement : il se gagne (calendrier de l'avent, passe de saison), il ne s'achète pas
    event?: "advent" | "season";
    thumb: ReactNode;
    preview: ReactNode;
    description?: string;
    // collection de l'objet, quand il est montré avec ceux des autres collections (« Tous les fonds »)
    collection?: string;
};

// Une collection d'objets (Dégradés, Billes pastel…) ; les jetons et les machines à sous n'en ont qu'une
export type Category = {
    key: string;
    section: SectionKey;
    name: string;
    hint: string;
    // petite image de la collection (et de la rubrique), dans la colonne de gauche
    cover: ReactNode;
    kind: Kind;
    items: Item[];
    // collection annoncée, pas encore ouverte
    soon?: boolean;
};

// Les rubriques de la boutique
export type SectionKey = "fonds" | "plinko" | "jetons" | "victoire" | "des" | "tapis-yams" | "tapis-billard" | "billes-billard" | "queues"
    | "ameliorations" | "ameliorations-plinko" | "ameliorations-keno"
    | "ameliorations-roulette" | "ameliorations-loterie" | "ameliorations-roue" | "ameliorations-boutique";

// Piles de l'aperçu des jetons, comme sur le tapis pendant une partie
const SAMPLE_STACKS = [[10, 10, 10, 10, 10], [50, 20, 10], [100], [500, 200, 100, 50]];

// ---------- Catalogue : les catégories des deux boutiques, avec leurs objets

export function buildCategories(
    imageSets: ReturnType<typeof useImageBackgrounds>,
    balls: ReturnType<typeof usePlinkoBalls>,
    chipSets: ReturnType<typeof useChipSets>,
): Category[] {
    const gradientItem = (gr: typeof GRADIENTS[number], extra: Partial<Item> = {}): Item => ({
        id: gr.id,
        name: gr.name,
        price: GRADIENT_PRICE,
        thumb: <span className="shop-art-fill" style={{background: gradientCss(gr)}}/>,
        preview: <Previews background={gradientCss(gr)}/>,
        ...extra,
    });

    const categories: Category[] = [
        {
            key: "fonds/degrades", section: "fonds", name: "Dégradés", kind: "background",
            hint: `Le fond de tout le site · ${GRADIENT_PRICE} crédits chacun`,
            cover: <Mosaic layers={GRADIENTS.slice(0, 6).map(gradientCss)}/>,
            items: [gradientItem(DEFAULT_BACKGROUND, {price: 0, free: true}), ...GRADIENTS.map(gr => gradientItem(gr))],
        },
        {
            key: "fonds/niveaux", section: "fonds", name: "Couleurs de niveau", kind: "background",
            hint: "Gratuites : chaque palier de ton contour de profil débloque son dégradé",
            cover: <Mosaic layers={TIER_GRADIENTS.slice(1, 7).map(gradientCss)}/>,
            items: TIER_GRADIENTS.map(gr => gradientItem(gr, {price: 0, minLevel: gr.minLevel, description: `Palier du niveau ${gr.minLevel}.`})),
        },
    ];

    for (const set of imageSets ?? []) {
        categories.push({
            key: `fonds/${set.set}`, section: "fonds", name: set.name, kind: "background",
            hint: `${set.backgrounds.length} fonds en images · ${set.price} crédits chacun`,
            cover: <Mosaic grid layers={set.backgrounds.slice(0, 6).map(b => imageCss(b.file))}/>,
            items: set.backgrounds.map(b => ({
                id: b.id,
                name: b.name,
                price: b.price,
                thumb: <span className="shop-art-fill" style={{background: imageCss(b.file)}}/>,
                preview: <Previews background={`${IMAGE_VEIL}, ${imageCss(b.file)}`}/>,
            })),
        });
    }

    // Fonds animés : leur animation dans la vignette et dans les aperçus (voir AnimatedBackground)
    categories.push({
        key: "fonds/animes", section: "fonds", name: "Fonds animés", kind: "background",
        hint: `Le fond bouge doucement · ${ANIMATED_PRICE} crédits chacun`,
        cover: <Mosaic layers={ANIMATED_BACKGROUNDS.map(a => a.base)}/>,
        items: ANIMATED_BACKGROUNDS.map(a => ({
            id: a.id,
            name: a.name,
            price: ANIMATED_PRICE,
            description: a.description,
            thumb: <AnimatedBackground id={a.id} className="shop-art-fill"/>,
            preview: <Previews backdrop={<AnimatedBackground id={a.id}/>}/>,
        })),
    });

    // Noël : dégradés et fonds animés gagnés dans le calendrier de l'avent (pas en vente)
    const noelEvent = {price: 0, event: "advent" as const};
    categories.push({
        key: "fonds/noel", section: "fonds", name: "Noël", kind: "background",
        hint: "À gagner dans le calendrier de l'avent, en décembre",
        cover: <Mosaic layers={NOEL_GRADIENTS.map(gradientCss)}/>,
        items: [
            ...NOEL_GRADIENTS.map(gr => gradientItem(gr, {...noelEvent, description: "Un dégradé de Noël, à gagner dans le calendrier de l'avent."})),
            ...NOEL_ANIMATED_BACKGROUNDS.map(a => ({
                id: a.id,
                name: a.name,
                ...noelEvent,
                description: `${a.description} À gagner dans le calendrier de l'avent.`,
                thumb: <AnimatedBackground id={a.id} className="shop-art-fill"/>,
                preview: <Previews backdrop={<AnimatedBackground id={a.id}/>}/>,
            })),
        ],
    });

    // Hiver : dégradé et fonds animés gagnés dans le passe de saison (pas en vente)
    const seasonEvent = {price: 0, event: "season" as const};
    const seasonHint = "À gagner dans le passe de saison Hiver.";
    categories.push({
        key: "fonds/hiver", section: "fonds", name: "Hiver", kind: "background",
        hint: "À gagner dans le passe de saison Hiver, jusqu'au 28 février",
        cover: <Mosaic layers={[...SEASON_GRADIENTS.map(gradientCss), ...SEASON_ANIMATED_BACKGROUNDS.map(a => a.base)]}/>,
        items: [
            ...SEASON_GRADIENTS.map(gr => gradientItem(gr, {...seasonEvent, description: `Un dégradé d'hiver. ${seasonHint}`})),
            ...SEASON_ANIMATED_BACKGROUNDS.map(a => ({
                id: a.id,
                name: a.name,
                ...seasonEvent,
                description: `${a.description} ${seasonHint}`,
                thumb: <AnimatedBackground id={a.id} className="shop-art-fill"/>,
                preview: <Previews backdrop={<AnimatedBackground id={a.id}/>}/>,
            })),
        ],
    });

    // Motifs et leurs couleurs : un motif se porte avec deux couleurs (voir PatternsView)
    categories.push({
        key: "fonds/motifs", section: "fonds", name: "Motifs", kind: "pattern",
        hint: `Choisis un motif et ses deux couleurs · ${PATTERN_PRICE} crédits le motif`,
        cover: <span className="shop-art-fill" style={{background: patternCss("losanges", "indigo", "nuit", {size: 12, veil: false})}}/>,
        items: PATTERNS.map(pattern => ({
            id: pattern.id,
            name: pattern.name,
            ...pattern.season ? seasonEvent : {price: PATTERN_PRICE},
            thumb: <span className="shop-art-fill" style={{background: patternCss(pattern.slug, ...DEFAULT_PATTERN_COLORS, {size: 22})}}/>,
            preview: <Previews background={patternCss(pattern.slug, ...DEFAULT_PATTERN_COLORS, {size: 14})}/>,
        })),
    });
    categories.push({
        key: "fonds/couleurs", section: "fonds", name: "Couleurs des motifs", kind: "color",
        hint: `À combiner dans les motifs · ${PATTERN_COLOR_PRICE} crédits chacune, Nuit et Ardoise offertes`,
        cover: <Mosaic layers={["rubis", "ambre", "emeraude", "ciel", "violet", "rose"].map(slug => PATTERN_COLORS.find(c => c.slug === slug)!.hex)}/>,
        items: PATTERN_COLORS.map(color => ({
            id: color.id,
            name: color.name,
            price: color.free || color.season ? 0 : PATTERN_COLOR_PRICE,
            free: color.free,
            ...color.season ? {event: "season" as const} : {},
            description: `Une couleur pour les fonds à motifs : en fond ou pour le motif.${color.season ? ` ${seasonHint}` : ""}`,
            thumb: <span className="shop-art-fill" style={{background: color.hex}}/>,
            // la couleur en motif, puis en fond, avec une couleur offerte qui la fait ressortir
            preview: (
                <div className="shop-color-preview">
                    <span className="shop-color-big" style={{background: color.hex}}/>
                    {(["rayures", "pois", "losanges"] as const).map((slug, i) => {
                        const partner = color.slug === "nuit" ? "ardoise" : "nuit";
                        return (
                            <span key={slug} style={{background: i === 1
                                ? patternCss(slug, color.slug, partner, {size: 18, veil: false})
                                : patternCss(slug, partner, color.slug, {size: 18, veil: false})}}/>
                        );
                    })}
                </div>
            ),
        })),
    });

    for (const set of balls?.sets ?? []) {
        categories.push({
            key: `plinko/${set.set}`, section: "plinko", name: `Billes ${set.name.toLowerCase()}`, kind: "ball",
            hint: set.balls.some(b => b.price > 0) ? `La bille lâchée au Plinko · ${set.price} crédits chacune` : "La bille lâchée au Plinko",
            cover: <span className="shop-art-balls">{set.balls.slice(0, 6).map(b => <img key={b.id} src={b.file} alt=""/>)}</span>,
            items: set.balls.map(b => ({
                id: b.id,
                name: b.name,
                price: b.price,
                free: b.id === DEFAULT_BALL_ID || (b.price === 0 && !b.event),
                event: b.event,
                ...b.event ? {description: `Une bille d'hiver. ${seasonHint}`} : {},
                thumb: <span className="shop-art-ball"><img src={b.file} alt=""/></span>,
                // une nouvelle disposition des billes à chaque couleur
                preview: <PlinkoPreview key={b.id} balls={[b.file]} className="shop-plinko-preview"/>,
            })),
        });
    }

    // Effets de victoire : joués en fin de grille ; la fiche permet de les voir en vrai
    categories.push({
        key: "victoire", section: "victoire", name: "Effets de victoire", kind: "victory",
        hint: `Ce qui se passe à l'écran quand tu termines une grille · ${VICTORY_PRICE} crédits chacun, les confettis offerts`,
        cover: <VictoryThumb slug="artifice" className="shop-art-fill"/>,
        items: VICTORY_EFFECTS.map(effect => ({
            id: effect.id,
            name: effect.name,
            price: effect.free || effect.event ? 0 : VICTORY_PRICE,
            free: effect.free,
            event: effect.event,
            description: effect.description,
            thumb: <VictoryThumb slug={effect.slug} className="shop-art-fill"/>,
            preview: <VictoryPreview id={effect.id} slug={effect.slug}/>,
        })),
    });

    // Dés du Yams : la fiche les fait rouler
    categories.push({
        key: "des", section: "des", name: "Dés du Yams", kind: "dice",
        hint: `Les dés de ton tour au Yams, vus par tous les joueurs · ${DICE_PRICE} crédits chacun, les classiques offerts`,
        cover: <DiceThumb skin={DICE_SKINS.find(s => s.slug === "rubis")!}/>,
        items: DICE_SKINS.map(skin => ({
            id: skin.id,
            name: skin.name,
            price: skin.free || skin.season ? 0 : DICE_PRICE,
            free: skin.free,
            ...skin.season ? {event: "season" as const} : {},
            description: skin.description,
            thumb: <DiceThumb skin={skin}/>,
            preview: <DicePreview key={skin.id} skin={skin}/>,
        })),
    });

    // Tapis du Yams : la fiche y lance mes dés
    categories.push({
        key: "tapis-yams", section: "tapis-yams", name: "Tapis du Yams", kind: "yams-felt",
        hint: `Ta table de Yams (chacun voit la sienne) · ${YAMS_FELT_PRICE} crédits chacun, le classique offert`,
        cover: <FeltThumb felt={YAMS_FELTS.find(f => f.slug === "casino")!}/>,
        items: YAMS_FELTS.map(felt => ({
            id: felt.id, name: felt.name, price: felt.free ? 0 : YAMS_FELT_PRICE, free: felt.free, description: felt.description,
            thumb: <FeltThumb felt={felt}/>,
            preview: <FeltPreview key={felt.id} felt={felt}/>,
        })),
    });

    // Billard : tapis, billes et queues (chacun voit son tapis et ses billes ; la queue est celle du joueur qui tire)
    categories.push({
        key: "tapis-billard", section: "tapis-billard", name: "Tapis de billard", kind: "pool-table",
        hint: `Ta table de billard (chacun voit la sienne) · ${POOL_TABLE_PRICE} crédits chacun, le classique offert`,
        cover: <PoolTableArt table={POOL_TABLES.find(t => t.slug === "tournoi")!}/>,
        items: POOL_TABLES.map(table => ({
            id: table.id, name: table.name, price: table.free ? 0 : POOL_TABLE_PRICE, free: table.free, description: table.description,
            thumb: <PoolTableArt table={table}/>,
            preview: <PoolTableArt key={table.id} table={table} preview/>,
        })),
    });
    categories.push({
        key: "billes-billard", section: "billes-billard", name: "Billes de billard", kind: "pool-balls",
        hint: `Les billes de ta table de billard · ${POOL_BALLS_PRICE} crédits chaque jeu, les classiques offertes`,
        cover: <PoolBallsArt set={POOL_BALLS.find(b => b.slug === "neon")!}/>,
        items: POOL_BALLS.map(set => ({
            id: set.id, name: set.name, price: set.free ? 0 : POOL_BALLS_PRICE, free: set.free, description: set.description,
            thumb: <PoolBallsArt set={set}/>,
            preview: <PoolBallsArt key={set.id} set={set} preview/>,
        })),
    });
    categories.push({
        key: "queues", section: "queues", name: "Queues de billard", kind: "pool-cue",
        hint: `Ta queue au billard, vue par tous les joueurs · ${POOL_CUE_PRICE} crédits chacune, la classique offerte`,
        cover: <PoolCueArt cue={POOL_CUES.find(c => c.slug === "ebene")!}/>,
        items: POOL_CUES.map(cue => ({
            id: cue.id, name: cue.name, price: cue.free ? 0 : POOL_CUE_PRICE, free: cue.free, description: cue.description,
            thumb: <PoolCueArt cue={cue}/>,
            preview: <PoolCueArt key={cue.id} cue={cue} preview/>,
        })),
    });

    if (chipSets) {
        const classic = chipSets.sets.find(s => s.id === DEFAULT_CHIP_SET_ID) ?? chipSets.sets[0];
        categories.push({
            key: "jetons", section: "jetons", name: "Jetons", kind: "chips",
            hint: "Le jeu de six jetons de la roulette et des mises du Plinko",
            cover: <span className="shop-art-icon"><img src={classic?.chips["100"]} alt=""/></span>,
            items: chipSets.sets.map(set => ({
                id: set.id,
                name: set.name,
                price: set.price,
                free: set.price === 0 && !set.event,
                event: set.event,
                description: `Les six jetons, utilisés à la roulette (tapis et mises) et au Plinko (mises).${set.event ? ` ${seasonHint}` : ""}`,
                thumb: (
                    <span className="shop-art-chips">
                        {CHIP_VALUES.map(v => <img key={v} src={set.chips[String(v)]} alt=""/>)}
                    </span>
                ),
                preview: (
                    <div className="shop-chip-felt">
                        <div className="shop-chip-row">
                            {CHIP_VALUES.map(v => <img key={v} src={set.chips[String(v)]} alt={`Jeton de ${v}`}/>)}
                        </div>
                        <div className="shop-chip-stacks">
                            {SAMPLE_STACKS.map((chips, i) => (
                                <span key={i} className="shop-chip-stack-slot">
                                    <ChipStack chips={chips} set={set.id} style={{left: "50%", top: "50%"}}/>
                                </span>
                            ))}
                        </div>
                    </div>
                ),
            })),
        });
    }

    // Améliorations : ce qui change le jeu lui-même, une rubrique par jeu ; chaque objet est une amélioration
    // (ses niveaux s'achètent l'un après l'autre, voir UpgradesView)
    for (const section of UPGRADE_SECTIONS) {
        categories.push({
            key: section.key, section: section.key as SectionKey, name: section.name, kind: "upgrade",
            hint: "Chaque amélioration se monte niveau par niveau",
            cover: <GameIcon game={section.game}/>,
            items: UPGRADES.filter(u => u.game === section.game).map(u => ({
                id: u.id,
                name: u.name,
                price: u.levels[0]!.price,
                description: u.description,
                thumb: <UpgradeIcon id={u.id}/>,
                preview: <div className="shop-reels-stage"><UpgradeIcon id={u.id} value={u.levels.at(-1)!.value} big/></div>,
            })),
        });
    }

    return categories;
}

/*
 * Met en place un objet possédé : le fond (setBackground : celui de la session), la bille, les jetons,
 * l'effet de victoire ou un style de jeu (dés, tapis, billes, queue). Le serveur vérifie qu'on le possède.
 */
export async function equip(kind: Kind, id: string, setBackground: (id: string | null) => void) {
    if (kind === "background") {
        const background = id === DEFAULT_BACKGROUND.id ? null : id;
        await shopService.setBackground(background);
        setBackground(background);
    } else if (kind === "ball") {
        await shopService.setPlinkoBall(id === DEFAULT_BALL_ID ? null : id);
        setMyPlinkoBall(id);
    } else if (kind === "chips") {
        await shopService.setChipSet(id === DEFAULT_CHIP_SET_ID ? null : id);
        setMyChipSet(id);
    } else if (kind === "victory") {
        await shopService.setVictoryEffect(id === DEFAULT_VICTORY_ID ? null : id);
        setMyVictoryEffect(id);
    } else {
        const style = STYLE_OF[kind];
        if (style) await equipStyle(style, id);
    }
}
