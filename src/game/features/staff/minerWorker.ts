import { BALANCE } from "@/game/content/balance";
import { WORKER_TYPES, type MinerWorkerDef } from "@/game/content/workers";
import { QUARRY } from "@/game/content/wilds";
import type { Point } from "@/game/core/math/vec2";
import { faceTowards, followRoute, NO_ROUTE, setRoute } from "@/game/core/movement/mover";
import {
    getCount,
    getFreeSpace,
    hopperInventoryId,
    stepTransferStream,
    workerInventoryId,
} from "@/game/features/inventory";
import { getRocks, hasOre, stepPickaxe } from "@/game/features/mining";
import { getProductionPlace, getSupplierSlot } from "@/game/features/production";
import type { Game } from "@/game/state/game";
import type { MinerEntity } from "@/game/state/gameWorld";
import { gateWayTowards } from "./gateWays";
import { startPhase } from "./workerRoutines";

const HOPPER = hopperInventoryId("cannery");
const { radius: BODY_RADIUS } = BALANCE.player;
/** How far from a rock's solid edge a miner stands to mine it. */
const STAND_OFF = BODY_RADIUS + 0.15;
/** Where miners come into the quarry and wait there for ore. */
const QUARRY_EDGE: Point = QUARRY.entry;
const GATE = gateWayTowards(QUARRY.center);
/** From the hopper out through the west gate to the quarry's edge, and back. */
const TO_QUARRY: readonly Point[] = [...QUARRY.way, GATE.inside, GATE.outside, QUARRY_EDGE];
const FROM_QUARRY: readonly Point[] = [...TO_QUARRY].reverse();

/** Another miner is mining it or on the way to it. */
function isTaken(game: Game, self: MinerEntity, rock: number): boolean {
    for (const other of game.world.staff.workers) {
        if (other !== self && other.kind === "miner" && other.rock === rock) return true;
    }
    return false;
}

/** The quarry rock with ore nearest `from` that no other miner has, or -1. Allocation-free. */
function findRock(game: Game, self: MinerEntity, from: Point): number {
    const rocks = getRocks(game);
    let best = -1;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let i = 0; i < rocks.length; i++) {
        const rock = rocks[i];
        if (!rock || !hasOre(game, i)) continue;
        const fromQuarry = Math.hypot(rock.x - QUARRY.center.x, rock.z - QUARRY.center.z);
        if (fromQuarry > QUARRY.radius) continue;
        const distance = Math.hypot(rock.x - from.x, rock.z - from.z);
        if (distance < bestDistance && !isTaken(game, self, i)) {
            bestDistance = distance;
            best = i;
        }
    }
    return best;
}

/** Heads for a free quarry rock near `from` along `route`; false if none has ore. */
function sendToRock(
    game: Game,
    entity: MinerEntity,
    from: Point,
    route: readonly Point[],
): boolean {
    const index = findRock(game, entity, from);
    const rock = getRocks(game)[index];
    if (!rock) return false;
    // Stand on the near side of the rock, seen from where they come from.
    const dx = from.x - rock.x;
    const dz = from.z - rock.z;
    const length = Math.hypot(dx, dz) || 1;
    const reach = rock.radius + STAND_OFF;
    entity.rock = index;
    startPhase(entity, "walkingToRock");
    setRoute(entity, route, rock.x + (dx / length) * reach, rock.z + (dz / length) * reach);
    return true;
}

function sendToHopper(entity: MinerEntity, def: MinerWorkerDef): void {
    startPhase(entity, "walkingToHopper");
    entity.rock = -1;
    entity.swing = 0;
    const slot = getSupplierSlot("cannery", def.storageSlot);
    setRoute(entity, FROM_QUARRY, slot.x, slot.z);
}

/** Off from the hopper to the quarry: to a rock with ore, or to its edge to wait for some. */
function leaveHopper(game: Game, entity: MinerEntity): void {
    if (sendToRock(game, entity, QUARRY_EDGE, TO_QUARRY)) return;
    entity.rock = -1;
    startPhase(entity, "walkingToRock");
    setRoute(entity, TO_QUARRY, QUARRY_EDGE.x, QUARRY_EDGE.z);
}

/** The bag can't take another chip of metal. */
function isFull(game: Game, entity: MinerEntity): boolean {
    return getFreeSpace(game.store.getState(), workerInventoryId(entity.id)) === 0;
}

/**
 * Miner cycle: from the cannery's hopper out of the west gate to the quarry → the nearest rock
 * with ore that no other miner has → mine it out, a chip of metal a swing → the next nearest,
 * until the bag is full → back to the hopper → unload one by one → out again. While no quarry
 * rock has ore they wait at the quarry; while the hopper is full, beside it.
 */
export function stepMiner(game: Game, entity: MinerEntity, def: MinerWorkerDef, dt: number) {
    const type = WORKER_TYPES[def.type];
    const inventory = workerInventoryId(entity.id);
    switch (entity.phase) {
        case "walkingToRock": {
            if (entity.rock >= 0 && !hasOre(game, entity.rock)) {
                // Mined out by someone else on the way: the next one from here.
                if (!sendToRock(game, entity, entity, NO_ROUTE)) entity.rock = -1;
            }
            if (!followRoute(entity, type.walkSpeed, dt)) return;
            const rock = getRocks(game)[entity.rock];
            if (rock) {
                startPhase(entity, "mining");
                faceTowards(entity, rock);
            } else {
                startPhase(entity, "waitingForOre");
            }
            return;
        }
        case "mining": {
            const result = stepPickaxe(game, inventory, entity, BODY_RADIUS, entity.swing, dt);
            entity.swing = result.swing;
            if (isFull(game, entity)) {
                sendToHopper(entity, def);
                return;
            }
            if (hasOre(game, entity.rock)) return;
            entity.swing = 0;
            if (!sendToRock(game, entity, entity, NO_ROUTE)) {
                if (getCount(game.store.getState(), inventory, "metal") > 0) {
                    sendToHopper(entity, def);
                } else {
                    entity.rock = -1;
                    startPhase(entity, "waitingForOre");
                }
            }
            return;
        }
        case "waitingForOre": {
            sendToRock(game, entity, entity, NO_ROUTE);
            return;
        }
        case "walkingToHopper": {
            if (!followRoute(entity, type.walkSpeed, dt)) return;
            startPhase(entity, "unloading");
            faceTowards(entity, getProductionPlace("cannery").hopper);
            return;
        }
        case "unloading":
        case "waitingAtHopper": {
            if (getCount(game.store.getState(), inventory, "metal") === 0) {
                leaveHopper(game, entity);
                return;
            }
            const result = stepTransferStream(
                game,
                entity.timer,
                dt,
                BALANCE.transfers.interval,
                inventory,
                HOPPER,
                "metal",
            );
            entity.timer = result.timer;
            // Between attempts (every transfer interval) the phase stays as the last one left it.
            if (result.blocked === "full") entity.phase = "waitingAtHopper";
            else if (result.moved > 0) entity.phase = "unloading";
            return;
        }
    }
}

/** Where a miner works from: their slot at the cannery's hopper. */
export function minerHome(def: MinerWorkerDef): Point {
    return getSupplierSlot("cannery", def.storageSlot);
}
