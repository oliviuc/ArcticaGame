import type { ResourceId } from "@/game/content/resources";
import type { BuiltModelId } from "./resourceMesh";
import type { StackLayout } from "./UnitStack";

export interface ResourceVisual {
    /** Emoji shown in the HUD and on world labels. */
    readonly icon: string;
    /** Drawn instead of the emoji, where no emoji fits (planks). */
    readonly picture?: ResourcePicture;
    /** A node in props.glb, or a model built in code (`resourceMesh.ts`). */
    readonly model: { readonly prop: string } | { readonly built: BuiltModelId };
    /** Rotation (radians, XYZ) that lays one unit flat for stacking. */
    readonly flat: readonly [number, number, number];
    /** Height of one flat unit, for stacking. */
    readonly thickness: number;
    /** Size of a displayed unit relative to its model, the same wherever it is stacked. */
    readonly scale: number;
    /**
     * Set for long goods (logs, planks) that ride on a back as a tower, one across the shoulders
     * per layer, whatever the carrier's usual stack: the most units shown there (a bigger load
     * grows in proportion up to that).
     */
    readonly towerShown?: number;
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
    fish: {
        icon: "🐟",
        model: { prop: "fish" },
        flat: [Math.PI / 2, 0, 0],
        thickness: 0.22,
        scale: 4 / 3,
    },
    /**
     * The built log (`logModel.ts`): 1.35 m long, 0.38 m thick, lying across. Laid a little lower
     * than its thickness so stacked logs nestle.
     */
    log: {
        icon: "🪵",
        model: { built: "log" },
        flat: [0, Math.PI / 2, 0],
        thickness: 0.35,
        scale: 1,
        towerShown: 20,
    },
    /** The built plank (`plankModel.ts`): one board, 1.3 m long, 0.42 m wide, 0.18 m thick. */
    plank: {
        icon: "🪵",
        picture: PLANK_PICTURE,
        model: { built: "plank" },
        flat: [0, Math.PI / 2, 0],
        thickness: 0.18,
        scale: 1,
        towerShown: 20,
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
