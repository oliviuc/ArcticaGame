import { BALANCE } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { MAP_LEVELS } from "@/game/content/mapLevels";
import { WORKER_TYPES, type ChopperWorkerDef } from "@/game/content/workers";
import type { Point } from "@/game/core/math/vec2";
import { faceTowards, followRoute, NO_ROUTE, setRoute } from "@/game/core/movement/mover";
import { getPlayerChoppingTree, stepChopping } from "@/game/features/gathering";
import {
    getCount,
    getFreeSpace,
    getFreeSpaceFor,
    stepTransferStream,
    workerInventoryId,
} from "@/game/features/inventory";
import { getStorageSlot, STORAGE_INVENTORY } from "@/game/features/storage";
import { getForestTrees, getGateFrames, isTreeStanding } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { ChopperEntity } from "@/game/state/gameWorld";
import { startAtStorage, startPhase } from "./workerRoutines";

/** How far from a trunk's solid edge a lumberjack stands to chop it. */
const CHOP_STAND_OFF = 0.45;
/** Through the gate: this far inside it, and this far out past it into the forest. */
const GATE_INSIDE = 2.5;
const GATE_OUTSIDE = 3;

/**
 * The way out to the forest and back: through the side gate nearest the lumber camp, so they
 * never walk through the fence. Fixed per map level (lumberjacks only work from level 2).
 */
function gateRoutes(): { toForest: readonly Point[]; fromForest: readonly Point[] } {
    const { center } = MAP.lumberCamp;
    let best: { inside: Point; outside: Point } = { inside: center, outside: center };
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const gate of getGateFrames(2)) {
        if (gate.side === "south") continue;
        const distance = Math.hypot(gate.x - center.x, gate.z - center.z);
        if (distance >= bestDistance) continue;
        bestDistance = distance;
        best = {
            inside: { x: gate.x - gate.outX * GATE_INSIDE, z: gate.z - gate.outZ * GATE_INSIDE },
            outside: { x: gate.x + gate.outX * GATE_OUTSIDE, z: gate.z + gate.outZ * GATE_OUTSIDE },
        };
    }
    return { toForest: [best.inside, best.outside], fromForest: [best.outside, best.inside] };
}

const { toForest: TO_FOREST, fromForest: FROM_FOREST } = gateRoutes();
const FOREST_EDGE: Point = TO_FOREST[1] ?? MAP.lumberCamp.center;

/** Is `tree` someone else's: another lumberjack's target, or the tree the player is chopping? */
function isTaken(game: Game, self: ChopperEntity, tree: number): boolean {
    if (getPlayerChoppingTree(game) === tree) return true;
    for (const other of game.world.staff.workers) {
        if (other !== self && other.kind === "chopper" && other.tree === tree) return true;
    }
    return false;
}

/** The free standing tree nearest `from`, or -1. Allocation-free. */
function findTree(game: Game, self: ChopperEntity, from: Point): number {
    const trees = getForestTrees(game);
    let best = -1;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let i = 0; i < trees.length; i++) {
        const tree = trees[i];
        if (!tree || !isTreeStanding(game, i) || isTaken(game, self, i)) continue;
        const distance = Math.hypot(tree.x - from.x, tree.z - from.z) - tree.radius;
        if (distance < bestDistance) {
            bestDistance = distance;
            best = i;
        }
    }
    return best;
}

/** Heads for a free tree near `from` (through the gate when `viaGate`); false if none stands. */
function sendToTree(game: Game, entity: ChopperEntity, from: Point, viaGate: boolean): boolean {
    const index = findTree(game, entity, from);
    const tree = getForestTrees(game)[index];
    if (!tree) return false;
    // Stand on the near side of the trunk, seen from where they come from.
    const dx = from.x - tree.x;
    const dz = from.z - tree.z;
    const length = Math.hypot(dx, dz) || 1;
    const reach = tree.radius + CHOP_STAND_OFF;
    entity.tree = index;
    startPhase(entity, "walkingToTree");
    setRoute(
        entity,
        viaGate ? TO_FOREST : NO_ROUTE,
        tree.x + (dx / length) * reach,
        tree.z + (dz / length) * reach,
    );
    return true;
}

function restSpot(def: ChopperWorkerDef): Point {
    return MAP.lumberCamp.restSpots[def.restSpot] ?? MAP.lumberCamp.center;
}

/** Back to the camp to rest (in from the forest through the gate when `viaGate`). */
function sendToRest(entity: ChopperEntity, def: ChopperWorkerDef, viaGate: boolean): void {
    entity.tree = -1;
    startPhase(entity, "walkingToRest");
    const spot = restSpot(def);
    setRoute(entity, viaGate ? FROM_FOREST : NO_ROUTE, spot.x, spot.z);
}

/** In from the forest to the worker's slot at the wood yard. */
function sendToYard(entity: ChopperEntity, def: ChopperWorkerDef, viaGate: boolean): void {
    entity.tree = -1;
    startPhase(entity, "walkingToStorage");
    const slot = getStorageSlot("chopper", def.storageSlot, "yard");
    setRoute(entity, viaGate ? FROM_FOREST : NO_ROUTE, slot.x, slot.z);
}

/**
 * Lumberjack cycle: from the camp out through the gate to the nearest free tree → chop it
 * (its logs go in the bag) → the next nearest, until the bag is full → in through the gate to
 * the wood yard → unload one by one → out again. While the wood yard has no room for logs they
 * rest at the camp (with whatever they carry), and set off again once it has.
 */
export function stepLumberjack(
    game: Game,
    entity: ChopperEntity,
    def: ChopperWorkerDef,
    dt: number,
): void {
    const type = WORKER_TYPES[def.type];
    const inventory = workerInventoryId(entity.id);
    const state = game.store.getState();
    const yardHasRoom = getFreeSpaceFor(state, STORAGE_INVENTORY, "log") > 0;
    const carrying = getCount(state, inventory, "log");
    // Trees grow only from map level 2; before that there is nothing to do but rest.
    const forest = MAP_LEVELS[state.terrain.level].forest !== null;

    switch (entity.phase) {
        case "walkingToRest": {
            if (!followRoute(entity, type.walkSpeed, dt)) return;
            startPhase(entity, "resting");
            faceTowards(entity, MAP.lumberCamp.center);
            return;
        }
        case "resting": {
            if (!forest || !yardHasRoom) return;
            if (carrying > 0) sendToYard(entity, def, false);
            else sendToTree(game, entity, FOREST_EDGE, true);
            return;
        }
        case "walkingToTree": {
            if (!isTreeStanding(game, entity.tree)) {
                // Someone else felled it on the way: the next one, from here.
                if (!sendToTree(game, entity, entity, false)) sendToRest(entity, def, true);
                return;
            }
            if (!followRoute(entity, type.walkSpeed, dt)) return;
            startPhase(entity, "chopping");
            const tree = getForestTrees(game)[entity.tree];
            if (tree) faceTowards(entity, tree);
            return;
        }
        case "chopping": {
            if (!isTreeStanding(game, entity.tree)) {
                if (!sendToTree(game, entity, entity, false)) sendToRest(entity, def, true);
                return;
            }
            const progress = stepChopping(
                game,
                entity.tree,
                inventory,
                entity.timer,
                dt,
                type.chopSeconds,
                entity,
            );
            if (progress >= 0) {
                entity.timer = progress;
                return;
            }
            // Felled. Another tree while the bag has room for one's logs and the yard for any.
            const room = getFreeSpace(game.store.getState(), inventory);
            const roomForTree = room >= BALANCE.forest.logsPerTree;
            if (!yardHasRoom) sendToRest(entity, def, true);
            else if (!roomForTree || !sendToTree(game, entity, entity, false)) {
                sendToYard(entity, def, true);
            }
            return;
        }
        case "walkingToStorage": {
            if (followRoute(entity, type.walkSpeed, dt))
                startAtStorage(entity, "depositing", "yard");
            return;
        }
        case "depositing": {
            if (carrying === 0) {
                if (!sendToTree(game, entity, FOREST_EDGE, true)) sendToRest(entity, def, false);
                return;
            }
            const result = stepTransferStream(
                game,
                entity.timer,
                dt,
                BALANCE.transfers.interval,
                inventory,
                STORAGE_INVENTORY,
                "log",
            );
            entity.timer = result.timer;
            if (result.blocked === "full") {
                // The yard is full: rest at the camp until it has room again.
                sendToRest(entity, def, false);
                return;
            }
            if (getCount(game.store.getState(), inventory, "log") > 0) return;
            if (!sendToTree(game, entity, FOREST_EDGE, true)) sendToRest(entity, def, false);
            return;
        }
    }
}
