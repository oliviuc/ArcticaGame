import type { ResourceId } from "@/game/content/resources";
import type { StackLayout } from "./UnitStack";

export interface ResourceVisual {
    /** Emoji shown in the HUD and on world labels. */
    readonly icon: string;
    /** Node in props.glb. */
    readonly prop: string;
    /** Rotation (radians, XYZ) that lays one unit flat for stacking. */
    readonly flat: readonly [number, number, number];
    /** Height of one flat unit, for stacking. */
    readonly thickness: number;
    /** Size of a displayed unit relative to its model, the same wherever it is stacked. */
    readonly scale: number;
}

export const RESOURCE_VISUALS: Readonly<Record<ResourceId, ResourceVisual>> = {
    fish: { icon: "🐟", prop: "fish", flat: [Math.PI / 2, 0, 0], thickness: 0.22, scale: 4 / 3 },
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
