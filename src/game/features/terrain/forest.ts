import { MAP } from "@/game/content/map";
import type { ForestDef, Rect } from "@/game/content/mapLevels";
import { signedDistance, type ConvexPolygon } from "@/game/core/math/convexPolygon";
import { createRng } from "@/game/core/random/rng";
import type { GateFrame } from "./mapShapes";

/** One tree: solid out to `radius`, drawn at `size` (1 = a 4.8 m snowy pine). */
export interface Tree {
    readonly x: number;
    readonly z: number;
    readonly size: number;
    readonly radius: number;
}

/** A round patch of ground kept free of trees (the quarry, the ground round an ore rock). */
export interface Clearing {
    readonly x: number;
    readonly z: number;
    readonly radius: number;
}

function isInClearing(clearings: readonly Clearing[], x: number, z: number, margin: number) {
    for (const clearing of clearings) {
        const reach = clearing.radius + margin;
        if ((x - clearing.x) ** 2 + (z - clearing.z) ** 2 < reach * reach) return true;
    }
    return false;
}

/** Is (x, z) on the straight path out of a side gate (the south gate's road is outside the world)? */
function isOnGatePath(
    gates: readonly GateFrame[],
    x: number,
    z: number,
    halfWidth: number,
): boolean {
    for (const gate of gates) {
        if (gate.side === "south") continue;
        const dx = x - gate.x;
        const dz = z - gate.z;
        const out = dx * gate.outX + dz * gate.outZ;
        const along = dx * gate.alongX + dz * gate.alongZ;
        if (out > 0 && Math.abs(along) < halfWidth) return true;
    }
    return false;
}

/**
 * Trees on a jittered grid over the world, leaving free: a walking ring all round the fence,
 * a straight path out of each side gate, the `clearings` (the quarry, the ground round ore rocks)
 * and a margin along the world's edge. Built from a fixed seed, so every game (and every reload)
 * has the same forest.
 */
export function growForest(
    forest: ForestDef,
    world: Rect,
    settlement: ConvexPolygon,
    gates: readonly GateFrame[],
    clearings: readonly Clearing[] = [],
): Tree[] {
    const rng = createRng(forest.seed);
    const trees: Tree[] = [];
    const { spacing, size: sizes, trunkRadius, edgeMargin } = forest;
    const ringEdge = MAP.fence.offset * 2 + forest.clearing;
    for (let cellZ = world.minZ; cellZ < world.maxZ; cellZ += spacing) {
        for (let cellX = world.minX; cellX < world.maxX; cellX += spacing) {
            // Always draw the same four numbers per square, so one rule never shifts the rest.
            const skip = rng.next();
            const x = cellX + (0.15 + 0.7 * rng.next()) * spacing;
            const z = cellZ + (0.15 + 0.7 * rng.next()) * spacing;
            const size = sizes[0] + (sizes[1] - sizes[0]) * rng.next();
            const radius = trunkRadius * size;
            if (skip < forest.emptyShare) continue;
            const margin = edgeMargin + radius;
            if (x < world.minX + margin || x > world.maxX - margin) continue;
            if (z < world.minZ + margin || z > world.maxZ - margin) continue;
            if (signedDistance(settlement, x, z) < ringEdge + radius) continue;
            if (isOnGatePath(gates, x, z, forest.pathWidth / 2 + radius)) continue;
            if (isInClearing(clearings, x, z, radius)) continue;
            trees.push({ x, z, size, radius });
        }
    }
    return trees;
}
