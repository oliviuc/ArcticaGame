import { MAP } from "@/game/content/map";
import { createConvexPolygon, pushCircleOut, signedDistance } from "@/game/core/math/convexPolygon";
import type { Mover } from "@/game/core/movement/mover";
import type { Game } from "@/game/state/game";
import type { Box, TerrainWorld } from "@/game/state/gameWorld";

/** The pond's open water, which nobody walks into. */
const POND = createConvexPolygon(MAP.pond.shore);

/** Metres from (x, z) to the pond's shore: negative over the water. */
export function distanceFromPond(x: number, z: number): number {
    return signedDistance(POND, x, z);
}

export function boxAround(x: number, z: number, halfWidth: number, halfDepth: number): Box {
    return { minX: x - halfWidth, maxX: x + halfWidth, minZ: z - halfDepth, maxZ: z + halfDepth };
}

/** Buildings that exist from the start. Booths add their counters when built. */
export function createTerrainWorld(): TerrainWorld {
    const { base, storage } = MAP;
    return {
        obstacles: [
            boxAround(base.center.x, base.center.z, base.halfWidth, base.halfDepth),
            boxAround(storage.center.x, storage.center.z, storage.halfWidth, storage.halfDepth),
        ],
    };
}

export function addObstacle(game: Game, box: Box): void {
    game.world.terrain.obstacles.push(box);
}

/** Pushes a circle of `radius` out of a box, along the shallowest axis. */
function pushOutOfBox(mover: Mover, radius: number, box: Box): void {
    const closestX = Math.min(Math.max(mover.x, box.minX), box.maxX);
    const closestZ = Math.min(Math.max(mover.z, box.minZ), box.maxZ);
    const dx = mover.x - closestX;
    const dz = mover.z - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq >= radius * radius) return;
    if (distSq > 1e-9) {
        const dist = Math.sqrt(distSq);
        mover.x = closestX + (dx / dist) * radius;
        mover.z = closestZ + (dz / dist) * radius;
        return;
    }
    // Centre is inside the box: leave through the nearest edge.
    const left = mover.x - box.minX;
    const right = box.maxX - mover.x;
    const top = mover.z - box.minZ;
    const bottom = box.maxZ - mover.z;
    const min = Math.min(left, right, top, bottom);
    if (min === left) mover.x = box.minX - radius;
    else if (min === right) mover.x = box.maxX + radius;
    else if (min === top) mover.z = box.minZ - radius;
    else mover.z = box.maxZ + radius;
}

/** Keeps a walking circle inside the map, out of solid buildings and out of the pond. */
export function constrainToTerrain(game: Game, mover: Mover, radius: number): void {
    for (const box of game.world.terrain.obstacles) pushOutOfBox(mover, radius, box);
    pushCircleOut(POND, mover, radius);
    const { bounds } = MAP;
    mover.x = Math.min(Math.max(mover.x, bounds.minX), bounds.maxX);
    mover.z = Math.min(Math.max(mover.z, bounds.minZ), bounds.maxZ);
}
