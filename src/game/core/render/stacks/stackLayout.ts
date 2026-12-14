import type { Vector3 } from "three";

/** How units are arranged relative to the holder. */
export interface StackLayout {
    readonly columns: number;
    readonly rows: number;
    readonly spacingX: number;
    readonly spacingZ: number;
    readonly origin: readonly [number, number, number];
    readonly yaw?: number;
    readonly yawJitter?: number;
    /** Nest round logs between the logs on the layer below. */
    readonly stagger?: "x" | "z";
    /** Fit a display basket, alternating head and tail on neighbouring rows. */
    readonly size?: number;
    readonly alternate?: boolean;
    /**
     * Several identical trays (shelves), each at this offset from `origin`: the stack fills them
     * a layer at a time, every tray's bottom layer before any second layer, so a long display
     * fills evenly and empties from the top. One tray at the origin when omitted.
     */
    readonly trays?: readonly (readonly [number, number, number])[];
}

/** Make each of the first bag-load visible, then compress the remaining stock into the room left. */
export function displayedUnits(count: number, capacity: number, fullAt: number): number {
    if (fullAt <= capacity) return Math.min(capacity, count);
    const first = Math.min(10, Math.floor(capacity / 2));
    if (count <= first) return count;
    return (
        first +
        Math.floor(((Math.min(count, fullAt) - first) * (capacity - first)) / (fullAt - first))
    );
}

const ONE_TRAY = [[0, 0, 0]] as const;

/** Most units a layout shows with `layers` layers on each of its trays. */
export function stackSlots(layout: StackLayout, layers: number): number {
    return layout.columns * layout.rows * (layout.trays ?? ONE_TRAY).length * layers;
}

/** A flight and the unit it becomes use exactly the same slot. Returns its yaw. */
export function stackPosition(out: Vector3, layout: StackLayout, index: number, thickness: number) {
    const perLayer = layout.columns * layout.rows;
    const trays = layout.trays ?? ONE_TRAY;
    const perRound = perLayer * trays.length;
    const layer = Math.floor(index / perRound);
    const tray = trays[Math.floor((index % perRound) / perLayer)] ?? ONE_TRAY[0];
    const within = index % perLayer;
    const column = within % layout.columns;
    const row = Math.floor(within / layout.columns);
    const shift = layout.stagger ? (layer % 2 === 0 ? -0.25 : 0.25) : 0;
    const shiftX = layout.stagger === "x" ? shift : 0;
    const shiftZ = layout.stagger === "z" ? shift : 0;
    out.set(
        layout.origin[0] + tray[0] + (column - (layout.columns - 1) / 2 + shiftX) * layout.spacingX,
        layout.origin[1] + tray[1] + layer * thickness,
        layout.origin[2] + tray[2] + (row - (layout.rows - 1) / 2 + shiftZ) * layout.spacingZ,
    );
    const wobble = ((index * 7919) % 13) / 6 - 1;
    const turn = layout.alternate && (row + layer) % 2 === 1 ? Math.PI : 0;
    return turn + (layout.yaw ?? 0) + wobble * (layout.yawJitter ?? 0);
}
