import { cottageCorners, COTTAGES } from "@/game/content/neighborhood";
import { MAP } from "@/game/content/map";
import type { MapLevel } from "@/game/content/mapLevels";
import {
    createConvexPolygon,
    keepCircleInside,
    pushCircleOut,
    signedDistance,
} from "@/game/core/math/convexPolygon";
import type { Mover } from "@/game/core/movement/mover";
import { fail, OK, type Result } from "@/game/core/result";
import { acceptsResource, hopperInventoryId } from "@/game/features/inventory";
import type { Game } from "@/game/state/game";
import type { GameState, TerrainState } from "@/game/state/gameState";
import type { Box, TerrainWorld } from "@/game/state/gameWorld";
import { MAP_SHAPES, type GateFrame } from "./mapShapes";
import type { Clearing, Tree } from "./forest";
import { createForestWorld, resetForest } from "./forestState";

/** The pond's open water, which nobody walks into. */
const POND = createConvexPolygon(MAP.pond.shore);

const { offset: FENCE_OFFSET, gatePostRadius } = MAP.fence;
/** Half the clear width between a gate's posts. */
const GATE_OPENING = MAP.gate.halfWidth - gatePostRadius;
/** Beside a gate, out to this far along the fence, the fence ends square at the gate posts. */
const GATE_REACH = MAP.gate.halfWidth + 2;

export type ExpandFailure = "not_bigger";

export function createTerrainState(): TerrainState {
    return { level: 1 };
}

export function getMapLevel(state: GameState): MapLevel {
    return state.terrain.level;
}

/**
 * Grows the map (the house, the fence, the world) to `level`. Never shrinks it. The new level
 * has its own forest, so every tree stands. Notes when, for the transition (mapTransition.ts).
 */
export function expandMap(game: Game, level: MapLevel): Result<ExpandFailure> {
    const from = getMapLevel(game.store.getState());
    if (level <= from) return fail("not_bigger");
    game.store.setState({ terrain: { level } });
    game.world.terrain.growth = { from, at: game.world.time };
    resetForest(game);
    game.events.emit("mapExpanded", { from, level });
    return OK;
}

/** Metres from (x, z) to the pond's shore: negative over the water. */
export function distanceFromPond(x: number, z: number): number {
    return signedDistance(POND, x, z);
}

/** Metres from (x, z) to the edge of the fenced settlement at `level`: negative inside. */
export function distanceFromSettlement(level: MapLevel, x: number, z: number): number {
    return signedDistance(MAP_SHAPES[level].settlement, x, z);
}

export function boxAround(x: number, z: number, halfWidth: number, halfDepth: number): Box {
    return { minX: x - halfWidth, maxX: x + halfWidth, minZ: z - halfDepth, maxZ: z + halfDepth };
}

/** The cottages' walls: polygons, as a cottage may stand at an angle. */
const homes = COTTAGES.map((home) => createConvexPolygon(cottageCorners(home)));

/** Buildings that exist from the start (the house is per level). The market adds its hall and counters. */
export function createTerrainWorld(): TerrainWorld {
    const { storage } = MAP;
    return {
        obstacles: [
            boxAround(storage.center.x, storage.center.z, storage.halfWidth, storage.halfDepth),
        ],
        forest: createForestWorld(),
        growth: null,
    };
}

export function addObstacle(game: Game, box: Box): void {
    game.world.terrain.obstacles.push(box);
}

/** Takes away a box added with `addObstacle` (the same object). */
export function removeObstacle(game: Game, box: Box): void {
    const { obstacles } = game.world.terrain;
    const index = obstacles.indexOf(box);
    if (index >= 0) obstacles.splice(index, 1);
}

/** Pushes a circle of `radius` out of a box, along the shallowest axis. */
function pushOutOfBox(point: { x: number; z: number }, radius: number, box: Box): void {
    const closestX = Math.min(Math.max(point.x, box.minX), box.maxX);
    const closestZ = Math.min(Math.max(point.z, box.minZ), box.maxZ);
    const dx = point.x - closestX;
    const dz = point.z - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq >= radius * radius) return;
    if (distSq > 1e-9) {
        const dist = Math.sqrt(distSq);
        point.x = closestX + (dx / dist) * radius;
        point.z = closestZ + (dz / dist) * radius;
        return;
    }
    // Centre is inside the box: leave through the nearest edge.
    const left = point.x - box.minX;
    const right = box.maxX - point.x;
    const top = point.z - box.minZ;
    const bottom = box.maxZ - point.z;
    const min = Math.min(left, right, top, bottom);
    if (min === left) point.x = box.minX - radius;
    else if (min === right) point.x = box.maxX + radius;
    else if (min === top) point.z = box.minZ - radius;
    else point.z = box.maxZ + radius;
}

/** Stumps (felled trees, flagged 1 in `felled`) are walked over. */
function pushOutOfTrees(
    mover: { x: number; z: number },
    radius: number,
    trees: readonly Tree[],
    felled: Uint8Array,
): void {
    for (let i = 0; i < trees.length; i++) {
        const tree = trees[i];
        if (!tree || felled[i] === 1) continue;
        const dx = mover.x - tree.x;
        const dz = mover.z - tree.z;
        const reach = radius + tree.radius;
        const distSq = dx * dx + dz * dz;
        if (distSq >= reach * reach) continue;
        const dist = Math.sqrt(distSq);
        if (dist < 1e-9) {
            mover.x = tree.x + reach;
            continue;
        }
        mover.x = tree.x + (dx / dist) * reach;
        mover.z = tree.z + (dz / dist) * reach;
    }
}

/** Pushes a circle of `radius` out of solid circles (ore rocks). */
function pushOutOfCircles(
    mover: { x: number; z: number },
    radius: number,
    circles: readonly Clearing[],
): void {
    for (let i = 0; i < circles.length; i++) {
        const circle = circles[i];
        if (!circle) continue;
        const dx = mover.x - circle.x;
        const dz = mover.z - circle.z;
        const reach = radius + circle.radius;
        const distSq = dx * dx + dz * dz;
        if (distSq >= reach * reach) continue;
        const dist = Math.sqrt(distSq);
        if (dist < 1e-9) {
            mover.x = circle.x + reach;
            continue;
        }
        mover.x = circle.x + (dx / dist) * reach;
        mover.z = circle.z + (dz / dist) * reach;
    }
}

/** The fence beside a gate, in the gate's frame (along the fence, out of the settlement). */
const GATE_SIDE_WALLS: readonly Box[] = [
    { minX: GATE_OPENING, maxX: GATE_REACH + 1, minZ: -FENCE_OFFSET, maxZ: FENCE_OFFSET },
    { minX: -GATE_REACH - 1, maxX: -GATE_OPENING, minZ: -FENCE_OFFSET, maxZ: FENCE_OFFSET },
];
/** A mover in a gate's frame: x along the fence, z out of the settlement. Reused, never kept. */
const local = { x: 0, z: 0 };

/**
 * Next to a gate, the fence is two straight wall ends with the opening between them: pushes
 * the mover off them and returns true. Returns false away from every gate.
 */
function passThroughGate(mover: Mover, radius: number, gates: readonly GateFrame[]): boolean {
    for (const gate of gates) {
        const dx = mover.x - gate.x;
        const dz = mover.z - gate.z;
        local.x = dx * gate.alongX + dz * gate.alongZ;
        local.z = dx * gate.outX + dz * gate.outZ;
        if (Math.abs(local.x) >= GATE_REACH || Math.abs(local.z) >= FENCE_OFFSET + radius) {
            continue;
        }
        for (const wall of GATE_SIDE_WALLS) pushOutOfBox(local, radius, wall);
        mover.x = gate.x + local.x * gate.alongX + local.z * gate.outX;
        mover.z = gate.z + local.x * gate.alongZ + local.z * gate.outZ;
        return true;
    }
    return false;
}

/**
 * The fence is solid out to MAP.fence.offset either side of its line (so nobody brushes the
 * stakes), apart from the gates. Whoever touches it is pushed back to the side they are on.
 */
function keepOffFence(mover: Mover, radius: number, level: MapLevel): void {
    const { settlement, gates } = MAP_SHAPES[level];
    const distance = signedDistance(settlement, mover.x, mover.z);
    const outerEdge = 2 * FENCE_OFFSET;
    if (distance <= -radius || distance >= outerEdge + radius) return;
    if (passThroughGate(mover, radius, gates)) return;
    if (distance < FENCE_OFFSET) keepCircleInside(settlement, mover, radius);
    else pushCircleOut(settlement, mover, outerEdge + radius);
}

function keepInsideWorld(mover: { x: number; z: number }, radius: number, level: MapLevel): void {
    const { world } = MAP_SHAPES[level];
    mover.x = Math.min(Math.max(mover.x, world.minX + radius), world.maxX - radius);
    mover.z = Math.min(Math.max(mover.z, world.minZ + radius), world.maxZ - radius);
}

/** Finishing the grill brings the bears. Its open basket also records this on reload. */
export function forestWildsUnlocked(state: GameState): boolean {
    return getMapLevel(state) === 2 && acceptsResource(state, hopperInventoryId("grill"), "meat");
}

/** Finishing the cannery reveals the ore rocks, which it needs metal from (its bin records it). */
export function oreUnlocked(state: GameState): boolean {
    return (
        getMapLevel(state) === 2 && acceptsResource(state, hopperInventoryId("cannery"), "metal")
    );
}

/**
 * Wildlife stays outside the fence even at a gate, `fenceRadius` clear of it (a long animal needs
 * more room there than between trunks). Stumps can be crossed.
 */
export function constrainWildlife(
    game: Game,
    point: { x: number; z: number },
    radius: number,
    fenceRadius = radius,
): void {
    const { settlement, trees, rocks } = MAP_SHAPES[2];
    pushOutOfTrees(point, radius, trees, game.world.terrain.forest.felled);
    if (oreUnlocked(game.store.getState())) pushOutOfCircles(point, radius, rocks);
    pushCircleOut(settlement, point, 2 * FENCE_OFFSET + fenceRadius);
    keepInsideWorld(point, radius, 2);
}

/**
 * Keeps a walking circle out of solid buildings and scenery, the pond, the trees, the ore rocks and
 * the fence (except through its gates), and inside the world.
 */
export function constrainToTerrain(game: Game, mover: Mover, radius: number): void {
    const level = getMapLevel(game.store.getState());
    const { house, trees, rocks } = MAP_SHAPES[level];
    pushOutOfBox(mover, radius, house);
    if (level === 2) for (const home of homes) pushCircleOut(home, mover, radius);
    for (const box of game.world.terrain.obstacles) pushOutOfBox(mover, radius, box);
    pushCircleOut(POND, mover, radius);
    pushOutOfTrees(mover, radius, trees, game.world.terrain.forest.felled);
    if (oreUnlocked(game.store.getState())) pushOutOfCircles(mover, radius, rocks);
    keepOffFence(mover, radius, level);
    keepInsideWorld(mover, radius, level);
}
