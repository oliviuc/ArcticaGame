import type { ResourceId } from "@/game/content/resources";
import { FISH_THICKNESS } from "@/game/core/render/models/fishModel";
import type { BuiltModelId } from "./resourceMesh";
import type { StackLayout } from "./UnitStack";

export interface ResourceVisual {
    /** Emoji shown in the HUD, on world labels and on canvases. */
    readonly icon: string;
    /** A node in props.glb, or a model built in code (`resourceMesh.ts`). */
    readonly model: { readonly prop: string } | { readonly built: BuiltModelId };
    /** Rotation (radians, XYZ) that lays one unit flat for stacking. */
    readonly flat: readonly [number, number, number];
    /** Height of one flat unit, for stacking. */
    readonly thickness: number;
    /** Size of a displayed unit relative to its model, the same wherever it is stacked. */
    readonly scale: number;
    /**
     * Set for long goods (logs) that ride on a back as a tower, one across the shoulders
     * per layer, whatever the carrier's usual stack: the most units shown there (a bigger load
     * grows in proportion up to that).
     */
    readonly towerShown?: number;
}

export const RESOURCE_VISUALS: Readonly<Record<ResourceId, ResourceVisual>> = {
    fish: {
        icon: "🐟",
        model: { built: "fish" },
        flat: [0, 0, 0],
        thickness: FISH_THICKNESS,
        scale: 1,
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
    spacingX: 0.64,
    yaw: Math.PI / 2,
    spacingZ: 0,
    origin: [0, 0.95, -0.62],
};

/** The salesperson's larger bag has two columns. */
export function backLayout(capacity: number): StackLayout {
    return capacity > 10 ? WIDE_BACK_STACK : BACK_STACK;
}
