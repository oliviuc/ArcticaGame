import { MAP } from "@/game/content/map";
import type { MarketLevel } from "@/game/content/buildings";

/**
 * The market hall's look at each level: every level is bigger and grander than the one before.
 * 1: a plain wooden shop with a red and white striped roof. 2: twice as wide, with lanterns,
 * planters and strings of lights along the eave. 3: an upstairs behind a blue striped canvas,
 * with lit windows and shutters, a snowy roof with bunting along its eave and pennants on its
 * gables, and barrels and crates out front. 4: a clock tower with a golden fish weather vane,
 * gold trim, banners, a red and gold canvas and an ice sculpture of a leaping fish.
 */
export interface HallStyle {
    /** Height of the hall's walls, and how far its roof's ridge rises above its eaves. */
    readonly wallHeight: number;
    readonly roofRise: number;
    /** The roof canvas's two stripe colours (the first also paints shutters, banners, pennants). */
    readonly stripes: readonly [string, string];
    /** Stars on the sign, one per level. */
    readonly stars: number;
    readonly lanterns: boolean;
    readonly planters: boolean;
    readonly stringLights: boolean;
    readonly upperFloor: boolean;
    readonly bunting: boolean;
    readonly flags: boolean;
    readonly porch: boolean;
    readonly tower: boolean;
    readonly banners: boolean;
    readonly sculpture: boolean;
    /** Gold trim: the sign's frame, the registers, the beams. */
    readonly gold: boolean;
}

const RED = "#e0473c";
const WHITE = "#fbf1e4";

export const HALL_STYLES: Readonly<Record<MarketLevel, HallStyle>> = {
    1: {
        wallHeight: 2.5,
        roofRise: 1.05,
        stripes: [RED, WHITE],
        stars: 1,
        lanterns: false,
        planters: false,
        stringLights: false,
        upperFloor: false,
        bunting: false,
        flags: false,
        porch: false,
        tower: false,
        banners: false,
        sculpture: false,
        gold: false,
    },
    2: {
        wallHeight: 2.6,
        roofRise: 1.2,
        stripes: [RED, WHITE],
        stars: 2,
        lanterns: true,
        planters: true,
        stringLights: true,
        upperFloor: false,
        bunting: false,
        flags: false,
        porch: false,
        tower: false,
        banners: false,
        sculpture: false,
        gold: false,
    },
    3: {
        wallHeight: 2.7,
        roofRise: 1.3,
        stripes: ["#2b6cc4", WHITE],
        stars: 3,
        lanterns: true,
        planters: true,
        stringLights: true,
        upperFloor: true,
        bunting: true,
        flags: true,
        porch: true,
        tower: false,
        banners: false,
        sculpture: false,
        gold: false,
    },
    4: {
        wallHeight: 2.7,
        roofRise: 1.4,
        stripes: [RED, "#ffc93c"],
        stars: 4,
        lanterns: true,
        planters: true,
        stringLights: true,
        upperFloor: true,
        bunting: true,
        flags: true,
        porch: true,
        tower: true,
        banners: true,
        sculpture: true,
        gold: true,
    },
};

/** Kenney palette colours, so the hall sits with the cabin, docks and fence. */
export const HALL_COLORS = {
    deck: "#9c6b45",
    deckAlt: "#8d603e",
    deckEdge: "#6f4529",
    post: "#8a5a3c",
    beam: "#7a4c32",
    wall: "#a8693f",
    wallAlt: "#9a5f38",
    wallSide: "#8c5533",
    trim: "#5e361f",
    roof: "#5e3822",
    fascia: "#b06f3d",
    snow: "#ffffff",
    stand: "#b77b4f",
    standAlt: "#a86d43",
    standPaint: "#2f6fa3",
    ice: "#e6f4fb",
    iceChunk: "#cfe9f7",
    rack: "#6b4329",
    counter: "#a86d43",
    counterTop: "#d39a63",
    counterTrim: "#7a4c32",
    register: "#3c4a5c",
    registerKeys: "#e8e2d4",
    screen: "#7dffb0",
    bulb: "#ffd37a",
    window: "#ffcf7a",
    glass: "#ffd98a",
    iron: "#3a3432",
    gold: "#ffc42e",
    planter: "#7a4c32",
    pine: "#2f7d4f",
    pineDark: "#256b42",
    stone: "#8f949c",
    clockFace: "#fff4d6",
    barrel: "#9a5d34",
    hoop: "#4a4340",
    crate: "#c08a55",
    sculpture: "#8fd3ff",
    sculptureDeep: "#4fa8e0",
    bell: "#d9a441",
} as const;

/** Colours of the bunting, the string lights' bulbs and the confetti, in turn. */
export const FESTIVE_COLORS = ["#e0473c", "#ffc93c", "#3aa0ff", "#4cd964", "#ff8fd1"] as const;

/**
 * The hall's layout in its own space: its centre at x 0, the counters' line at z 0 (+z to the
 * customers), from the shelves' front (`MAP.market.shelvesOffsetZ`) back to its back wall.
 *
 * Nothing hangs over the operators' lane or the counters: the camera (55 degrees down, from
 * the south) must see who is selling, every good on the shelves and the goods flying to the
 * customers. So the striped awning is the canvas over the front of the roof, its scalloped edge
 * hangs just below the eave, and the string lights sag along that edge, all high enough above
 * the shelves' back step that its goods still show.
 */
export const HALL = {
    deckFront: 0.75,
    /** The hall's front wall, behind the shelves, and its back. */
    wallFront: -3.4,
    back: MAP.market.backOffsetZ,
    /** How far the roof juts out over the front wall and the back. */
    overhangFront: 0.35,
    overhangBack: 0.3,
    /** The striped canvas: width of one stripe, and how far its edge hangs below the eave. */
    canvas: { stripe: 0.5, valance: 0.2 },
    /** Lamp posts at the deck's front corners: in from the sides, out front, lantern height. */
    lamp: { inset: 0.2, z: 0.5, height: 2.2 },
    counter: { width: 2.6, depth: 0.9, height: 0.92 },
    /**
     * Upstairs (levels 3 and 4): a storey behind the canvas, which slopes up to its front wall
     * from the hall's eave: where that wall stands, how tall it is and how far the canvas rises.
     */
    upper: { frontZ: -3.75, height: 2, canvasRise: 0.6 },
    /**
     * The sign leans back this far from upright, to face the camera; less in front of an
     * upstairs, which stands close behind it.
     */
    signTilt: { plain: 0.6, upstairs: 0.35 },
} as const;
