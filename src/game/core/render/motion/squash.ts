import type { Object3D } from "three";

/**
 * Something on the ground squashing into it or springing up out of it: at `size` 1 it stands
 * as built, at 0 it is flat and gone. Low, it is spread wide like a heap; past full size (a
 * pop's overshoot, a leave's hop) it is a little slender.
 */
export const SQUASH = {
    /** How much wider than built a piece is as it lies flat. */
    spread: 0.35,
    /**
     * Below this size its footprint shrinks too, to a point at 0: seen from above, a piece only
     * flattened would still show its whole footprint until it vanished.
     */
    footprint: 0.3,
    /** Never quite flat: a zero scale leaves raycasts and matrix inverses nothing to work with. */
    minSize: 0.001,
} as const;

/**
 * How a piece moves while it squashes: its `size` (0 gone, 1 as built) and how far from where it
 * is drawn it shows (the place it stood before it moved), in metres.
 */
export interface SquashMove {
    size: number;
    offsetX: number;
    offsetZ: number;
}

export function createSquashMove(): SquashMove {
    return { size: 1, offsetX: 0, offsetZ: 0 };
}

/**
 * Scales `object` about its own origin (on the ground) to `size`: low and wide, or slender;
 * the last of it shrinks to a point.
 */
export function squashScale(object: Object3D, size: number): void {
    const wide = squashWidth(size);
    object.scale.set(wide, Math.max(size, SQUASH.minSize), wide);
}

/** How wide (x and z) something squashed to `size` is; its height is `size`. */
export function squashWidth(size: number): number {
    const up = Math.max(size, SQUASH.minSize);
    const t = Math.min(up / SQUASH.footprint, 1);
    return Math.max((1 + (1 - up) * SQUASH.spread) * t * (2 - t), SQUASH.minSize);
}

/**
 * Squashes `group` about its own origin to `size` and shifts it by the offset. Hidden at
 * nothing, so a gone piece costs no draw calls.
 */
export function applySquash(group: Object3D, size: number, offsetX = 0, offsetZ = 0): void {
    group.visible = size > SQUASH.minSize;
    squashScale(group, size);
    group.position.set(offsetX, 0, offsetZ);
}
