import type { Vector3 } from "three";
import { BOOTH_IDS, boothPosition, type BoothId } from "@/game/content/buildings";
import { GATHER_SPOTS, type GatherSpotId } from "@/game/content/gatherSpots";
import { MAP } from "@/game/content/map";
import type { ResourceId } from "@/game/content/resources";
import { WORKER_IDS, workerCapacity, type WorkerId } from "@/game/content/workers";
import type { Mover } from "@/game/core/movement/mover";
import { interpolateMover, type GroundPose } from "@/game/core/render/motion/interpolate";
import {
    BACK_STACK,
    backLayout,
    RESOURCE_VISUALS,
} from "@/game/core/render/stacks/resourceVisuals";
import {
    displayedUnits,
    stackPosition,
    type StackLayout,
} from "@/game/core/render/stacks/stackLayout";
import {
    DISPLAY_LAYOUT,
    FISH_SHOWN,
    LOG_DISPLAY_LAYOUT,
    LOGS_SHOWN,
} from "@/game/features/marketplace/render/Booths";
import { PILE_LAYOUT, PILE_UNITS } from "@/game/features/storage/render/StorageYard";
import { STACK as CRIB_STACK } from "@/game/features/storage/render/WoodYard";
import {
    getLimit,
    getCount,
    boothInventoryId,
    siteInventoryId,
    workerInventoryId,
} from "@/game/features/inventory";
import {
    backSlot,
    createBody,
    createBodyScratch,
    placeCustomerBody,
    slotLandingAt,
    type CustomerHauls,
} from "@/game/features/customers/render/customerHauls";
import type { CustomerResolver } from "@/game/features/inventory/render/TransferFx";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getWorkerEntity } from "@/game/features/staff";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import type { Game, RenderClock } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";

/** Heights where flying units land: a character's back, the storage, the counter, a pile. */
const BACK_HEIGHT = 1.6;
const PILE_HEIGHT = 0.5;

/** Where the logs brought to the lumber yard's plot pile up. */
const SITE_PILE = MAP.lumberYard.site.pile;
const YARD_SITE = siteInventoryId("lumber_yard");

/** The log crib's pile, by the good lying there. */
const YARD_PILES: Partial<Record<ResourceId, { x: number; z: number }>> = MAP.woodYard.piles;

const BOOTH_BY_INVENTORY = new Map<InventoryId, BoothId>(
    BOOTH_IDS.map((booth) => [boothInventoryId(booth), booth]),
);
const WORKER_BY_INVENTORY = new Map<InventoryId, WorkerId>(
    WORKER_IDS.map((worker) => [workerInventoryId(worker), worker]),
);

/**
 * Where each inventory "is" in the world right now, for transfer effects. Composes several
 * features' positions, so it lives in the game root. Allocation-free per call.
 */
export function createAnchorResolver(game: Game, clock: RenderClock) {
    const pose: GroundPose = { x: 0, z: 0, heading: 0 };
    const onBack = (
        mover: Mover,
        out: Vector3,
        units: number,
        resource: ResourceId,
        layout = BACK_STACK,
    ) => {
        interpolateMover(mover, clock.alpha, pose);
        if (resource === "fish") {
            const thickness = RESOURCE_VISUALS.fish.thickness;
            stackPosition(out, layout, Math.max(0, units - 1), thickness);
            const { x, z } = out;
            const sin = Math.sin(pose.heading);
            const cos = Math.cos(pose.heading);
            out.set(pose.x + x * cos + z * sin, out.y + thickness / 2, pose.z + z * cos - x * sin);
        } else out.set(pose.x, BACK_HEIGHT, pose.z);
    };
    const onPile = (
        inventory: InventoryId,
        resource: ResourceId,
        out: Vector3,
        units: number,
        layout: StackLayout,
        capacity: number,
        center: { x: number; z: number },
    ) => {
        const limit = getLimit(game.store.getState(), inventory, resource);
        const index = Math.max(0, displayedUnits(units, capacity, limit) - 1);
        const thickness = RESOURCE_VISUALS[resource].thickness * (layout.size ?? 1);
        stackPosition(out, layout, index, thickness);
        out.x += center.x;
        out.z += center.z;
        if (resource === "fish") out.y += thickness / 2;
    };
    return (
        inventory: InventoryId,
        resource: ResourceId,
        out: Vector3,
        units = getCount(game.store.getState(), inventory, resource),
    ): boolean => {
        if (inventory === PLAYER_INVENTORY) {
            onBack(game.world.player, out, units, resource);
            return true;
        }
        if (inventory === STORAGE_INVENTORY) {
            // Fish go in the fish basket; logs onto the pile in the log crib.
            const pile = YARD_PILES[resource] ?? MAP.storage.center;
            if (resource === "fish")
                onPile(inventory, resource, out, units, PILE_LAYOUT, PILE_UNITS, pile);
            else onPile(inventory, resource, out, units, CRIB_STACK.layout, CRIB_STACK.shown, pile);
            return true;
        }
        if (inventory === YARD_SITE) {
            out.set(SITE_PILE.x, PILE_HEIGHT, SITE_PILE.z);
            return true;
        }
        const booth = BOOTH_BY_INVENTORY.get(inventory);
        if (booth) {
            const center = boothPosition(game.store.getState().terrain.level, booth);
            if (resource === "fish")
                onPile(inventory, resource, out, units, DISPLAY_LAYOUT, FISH_SHOWN, center);
            else onPile(inventory, resource, out, units, LOG_DISPLAY_LAYOUT, LOGS_SHOWN, center);
            return true;
        }
        const worker = WORKER_BY_INVENTORY.get(inventory);
        const entity = worker && getWorkerEntity(game, worker);
        if (!entity || !worker) return false;
        onBack(entity, out, units, resource, backLayout(workerCapacity(worker)));
        return true;
    };
}

/**
 * Where a bought unit lands on its customer's back: the slot above every unit landing before
 * it, following the customer as they buckle, jump and walk off. Allocation-free per call.
 */
export function createCustomerResolver(
    game: Game,
    clock: RenderClock,
    hauls: CustomerHauls,
): CustomerResolver {
    const body = createBody();
    const scratch = createBodyScratch();
    return (slot, resource, landsAt, out) => {
        const customer = game.world.customers.slots[slot];
        const haul = hauls[slot];
        if (!customer || !haul || customer.phase === "inactive") return false;
        placeCustomerBody(game, customer, haul, clock.alpha, body, scratch);
        backSlot(body, resource, slotLandingAt(customer, haul, landsAt), out);
        return true;
    };
}

/** The water in a fishing hole, where caught fish jump out. */
export function resolveSpotSource(spot: GatherSpotId, out: Vector3): void {
    const { x, z } = GATHER_SPOTS[spot].source;
    out.set(x, MAP.pond.waterY, z);
}
