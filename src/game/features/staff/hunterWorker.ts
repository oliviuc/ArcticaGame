import { BALANCE } from "@/game/content/balance";
import { WORKER_TYPES, type HunterWorkerDef } from "@/game/content/workers";
import { HUNTER_ROUTE_IDS, HUNTER_ROUTES, type HunterRouteId } from "@/game/content/wilds";
import type { Point } from "@/game/core/math/vec2";
import { recordFrom } from "@/game/core/records";
import { faceTowards, followRoute, moveTowards, setRoute } from "@/game/core/movement/mover";
import { getBearPosition, getBears, isBearAbout, stepClub } from "@/game/features/hunting";
import {
    getCount,
    getFreeSpace,
    hopperInventoryId,
    stepTransferStream,
    workerInventoryId,
} from "@/game/features/inventory";
import { getProductionPlace, getSupplierSlot } from "@/game/features/production";
import type { Game } from "@/game/state/game";
import type { HunterEntity } from "@/game/state/gameWorld";
import { gateWayTowards } from "./gateWays";
import { startPhase } from "./workerRoutines";

const HOPPER = hopperInventoryId("grill");
const { radius: BODY_RADIUS } = BALANCE.player;
const { meatPerBear, reach, bearRadius } = BALANCE.hunting;
/** Close enough to a bear to bonk it, with a little to spare as it roams. */
const STRIKE_DISTANCE = BODY_RADIUS + reach + bearRadius - 0.35;

/** Ways from the grill to the woods and back. */
interface HunterRoutes {
    readonly out: readonly Point[];
    readonly back: readonly Point[];
}

const ROUTES = recordFrom(HUNTER_ROUTE_IDS, (route): HunterRoutes => {
    const { center, fromGrill } = HUNTER_ROUTES[route];
    const gate = gateWayTowards(center);
    const out = [...fromGrill, gate.inside, gate.outside];
    return { out, back: [...out].reverse() };
});

const position = { x: 0, z: 0 };

/** Of the bears of `route` that are about (indices at the current map level), the nearest to `from`. */
function nearestBear(game: Game, route: HunterRouteId, from: Point): number {
    const bears = getBears(game);
    const scratch = position;
    let best = -1;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let i = 0; i < bears.length; i++) {
        if (bears[i]?.route !== route || !isBearAbout(game, i)) continue;
        getBearPosition(game, i, scratch);
        const distance = Math.hypot(scratch.x - from.x, scratch.z - from.z);
        if (distance < bestDistance) {
            bestDistance = distance;
            best = i;
        }
    }
    return best;
}

function sendToForest(entity: HunterEntity, def: HunterWorkerDef): void {
    startPhase(entity, "walkingToForest");
    entity.bear = -1;
    const { center } = HUNTER_ROUTES[def.route];
    setRoute(entity, ROUTES[def.route].out, center.x, center.z);
}

function sendToHopper(entity: HunterEntity, def: HunterWorkerDef): void {
    startPhase(entity, "walkingToHopper");
    entity.bear = -1;
    entity.swing = 0;
    const slot = getSupplierSlot("grill", def.storageSlot);
    setRoute(entity, ROUTES[def.route].back, slot.x, slot.z);
}

/** In the woods: after the nearest bear, bonking it once in reach; back once the bag is full. */
function stepHunting(game: Game, entity: HunterEntity, def: HunterWorkerDef, dt: number): void {
    const inventory = workerInventoryId(entity.id);
    if (getFreeSpace(game.store.getState(), inventory) < meatPerBear) {
        sendToHopper(entity, def);
        return;
    }
    if (!isBearAbout(game, entity.bear)) entity.bear = nearestBear(game, def.route, entity);
    if (entity.bear < 0) {
        entity.swing = 0;
        return;
    }
    getBearPosition(game, entity.bear, position);
    const distance = Math.hypot(position.x - entity.x, position.z - entity.z);
    if (distance > STRIKE_DISTANCE) {
        moveTowards(entity, position.x, position.z, WORKER_TYPES[def.type].walkSpeed * dt);
    } else {
        faceTowards(entity, position);
    }
    const result = stepClub(game, inventory, entity, BODY_RADIUS, entity.swing, dt);
    entity.swing = result.swing;
}

/**
 * Hunter cycle: from the grill's basket out through their gate → after the nearest bear
 * there, bonking it until it is knocked out and its meat is in the bag → the next, until the bag
 * is full → back to the basket → unload one by one → out again. While the basket is full they wait
 * beside it with what they carry.
 */
export function stepHunter(game: Game, entity: HunterEntity, def: HunterWorkerDef, dt: number) {
    const type = WORKER_TYPES[def.type];
    const inventory = workerInventoryId(entity.id);
    switch (entity.phase) {
        case "walkingToForest": {
            if (followRoute(entity, type.walkSpeed, dt)) startPhase(entity, "hunting");
            return;
        }
        case "hunting": {
            stepHunting(game, entity, def, dt);
            return;
        }
        case "walkingToHopper": {
            if (!followRoute(entity, type.walkSpeed, dt)) return;
            startPhase(entity, "unloading");
            faceTowards(entity, getProductionPlace("grill").hopper);
            return;
        }
        case "unloading":
        case "waitingAtHopper": {
            if (getCount(game.store.getState(), inventory, "meat") === 0) {
                sendToForest(entity, def);
                return;
            }
            const result = stepTransferStream(
                game,
                entity.timer,
                dt,
                BALANCE.transfers.interval,
                inventory,
                HOPPER,
                "meat",
            );
            entity.timer = result.timer;
            // Between attempts (every transfer interval) the phase stays as the last one left it.
            if (result.blocked === "full") entity.phase = "waitingAtHopper";
            else if (result.moved > 0) entity.phase = "unloading";
            return;
        }
    }
}

/** Where a hunter works from: their slot at the grill's basket. */
export function hunterHome(def: HunterWorkerDef): Point {
    return getSupplierSlot("grill", def.storageSlot);
}
