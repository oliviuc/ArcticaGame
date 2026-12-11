import type { ResourceId } from "@/game/content/resources";
import type { StackLayout } from "./UnitStack";

export interface ResourceVisual {
    /** Emoji shown in the HUD and on world labels. */
    readonly icon: string;
    /** Drawn instead of the emoji, where no emoji fits (planks). */
    readonly picture?: ResourcePicture;
    /** Node in props.glb. */
    readonly prop: string;
    /** Rotation (radians, XYZ) that lays one unit flat for stacking. */
    readonly flat: readonly [number, number, number];
    /** Height of one flat unit, for stacking. */
    readonly thickness: number;
    /** Size of a displayed unit relative to its model, the same wherever it is stacked. */
    readonly scale: number;
}

/** A filled outline in a resource picture's 32 x 32 box (SVG path data). */
export interface PictureShape {
    readonly d: string;
    readonly fill: string;
}

/** An icon drawn for the game, for resources no emoji fits: shapes with one dark outline. */
export interface ResourcePicture {
    readonly shapes: readonly PictureShape[];
    readonly outline: string;
}

/** One board's top, long side and end, its top-left corner `y` down the box. */
function board(y: number): PictureShape[] {
    return [
        { d: `M3 ${y + 4}l18-7 8 3-18 7z`, fill: "#f4c27c" },
        { d: `M11 ${y + 7}l18-7v3.5l-18 7z`, fill: "#c9843f" },
        { d: `M3 ${y + 4}l8 3v3.5l-8-3z`, fill: "#a8652c" },
    ];
}

/** Three boards stacked like the 🪵 emoji (no plank emoji exists). */
const PLANK_PICTURE: ResourcePicture = {
    shapes: [...board(18), ...board(12), ...board(6)],
    outline: "#5b3416",
};

export const RESOURCE_VISUALS: Readonly<Record<ResourceId, ResourceVisual>> = {
    fish: { icon: "🐟", prop: "fish", flat: [Math.PI / 2, 0, 0], thickness: 0.22, scale: 4 / 3 },
    /** A 2.7 m log drawn at a third: a 0.9 m log across the back, like the oversized fish. */
    log: { icon: "🪵", prop: "tree-log", flat: [0, Math.PI / 2, 0], thickness: 0.7, scale: 1 / 3 },
    /** A bundle of boards, lying across the back. */
    plank: {
        icon: "🪵",
        picture: PLANK_PICTURE,
        prop: "resource-planks",
        flat: [0, Math.PI / 2, 0],
        thickness: 0.25,
        scale: 0.45,
    },
};

/** On a character's back (characters face +z). */
export const BACK_STACK: StackLayout = {
    columns: 1,
    rows: 1,
    spacingX: 0,
    spacingZ: 0,
    origin: [0, 0.95, -0.62],
};

/** Two columns for big loads (salespeople carry 20). */
export const WIDE_BACK_STACK: StackLayout = {
    columns: 2,
    rows: 1,
    spacingX: 0.5,
    spacingZ: 0,
    origin: [0, 0.95, -0.62],
};
