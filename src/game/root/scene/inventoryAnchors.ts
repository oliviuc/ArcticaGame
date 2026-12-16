import type { Vector3 } from "three";
import {
    marketOrigin,
    PRODUCTION_IDS,
    PRODUCTIONS,
    type ProductionId,
} from "@/game/content/buildings";
import { GATHER_SPOTS, type GatherSpotId } from "@/game/content/gatherSpots";
import { MAP } from "@/game/content/map";
import { BALANCE } from "@/game/content/balance";
import { RESOURCE_IDS, type ResourceId } from "@/game/content/resources";
import { WORKER_IDS, workerCapacity, type WorkerId } from "@/game/content/workers";
import type { Mover } from "@/game/core/movement/mover";
import { recordFrom } from "@/game/core/records";
import { interpolateMover, type GroundPose } from "@/game/core/render/motion/interpolate";
import { carryLayout, shownUnits, stackBase } from "@/game/core/render/stacks/carriedLayout";
import { getCarryOrder } from "@/game/core/render/stacks/carryOrder";
import { BACK_STACK, RESOURCE_VISUALS } from "@/game/core/render/stacks/resourceVisuals";
import {
    displayedUnits,
    stackPosition,
    type StackLayout,
} from "@/game/core/render/stacks/stackLayout";
import { getMarketLevel, MARKET_INVENTORY } from "@/game/features/marketplace";
import { getShelfDisplay, shelfGoods } from "@/game/features/marketplace/render/marketShelves";
import {
    HOPPER_PILES,
    machinePoint,
    SITE_PILES,
} from "@/game/features/production/render/productionLayout";
import { PURCHASES } from "@/game/content/purchases";
import { PRODUCED_PILES } from "@/game/features/storage/render/ProducedGoods";
import { PILE_LAYOUT, PILE_UNITS } from "@/game/features/storage/render/StorageYard";
import { STACK as CRIB_STACK } from "@/game/features/storage/render/WoodYard";
import {
    getLimit,
    getCount,
    hopperInventoryId,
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
import type { CustomerResolver, MachineAnchors } from "@/game/features/inventory/render/TransferFx";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getWorkerEntity } from "@/game/features/staff";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import type { Game, RenderClock } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";

/** Where flying units land on the lumber yard's plot. */
const PILE_HEIGHT = 0.5;

/** Where the logs brought to the lumber yard's plot pile up. */
const SITE_PILE = MAP.lumberYard.site.pile;
const YARD_SITE = siteInventoryId("lumber_yard");

/** The log crib's pile, by the good lying there. */
const YARD_PILES: Partial<Record<ResourceId, { x: number; z: number }>> = MAP.woodYard.piles;

const WORKER_BY_INVENTORY = new Map<InventoryId, WorkerId>(
    WORKER_IDS.map((worker) => [workerInventoryId(worker), worker]),
);

/** The grill's and the cannery's hoppers and plots, by their inventories. */
const BUILDING_BY_HOPPER = new Map<InventoryId, ProductionId>(
    PRODUCTION_IDS.map((building) => [hopperInventoryId(building), building]),
);
const BUILDING_BY_SITE = new Map<InventoryId, ProductionId>(
    PRODUCTION_IDS.map((building) => [siteInventoryId(building), building]),
);

/**
 * Where each inventory "is" in the world right now, for transfer effects. Composes several
 * features' positions, so it lives in the game root. Allocation-free per call.
 */
export function createAnchorResolver(game: Game, clock: RenderClock) {
    const pose: GroundPose = { x: 0, z: 0, heading: 0 };
    // How each good rides in each back layout, built once (`carryLayout` makes a new object).
    const carried = new Map<StackLayout, Record<ResourceId, StackLayout>>();
    const rideIn = (layout: StackLayout, resource: ResourceId) => {
        let byGood = carried.get(layout);
        if (!byGood) {
            byGood = recordFrom(RESOURCE_IDS, (good) => carryLayout(good, layout));
            carried.set(layout, byGood);
        }
        return byGood[resource];
    };
    let held: InventoryId = PLAYER_INVENTORY;
    const countHeld = (resource: ResourceId) => getCount(game.store.getState(), held, resource);
    /** A unit's slot on a back: above the goods picked up before it (`CarriedStack`). */
    const onBack = (
        mover: Mover,
        inventory: InventoryId,
        out: Vector3,
        units: number,
        resource: ResourceId,
        capacity: number,
        layout: StackLayout,
    ) => {
        interpolateMover(mover, clock.alpha, pose);
        const visual = RESOURCE_VISUALS[resource];
        const thickness = visual.thickness * visual.scale;
        const index = Math.max(0, shownUnits(resource, units, capacity) - 1);
        stackPosition(out, rideIn(layout, resource), index, thickness);
        held = inventory;
        const order = getCarryOrder(game, inventory);
        out.y += stackBase(order, resource, countHeld, capacity, layout);
        if (resource === "fish") out.y += thickness / 2;
        const { x, z } = out;
        const sin = Math.sin(pose.heading);
        const cos = Math.cos(pose.heading);
        out.set(pose.x + x * cos + z * sin, out.y, pose.z + z * cos - x * sin);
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
            const capacity = BALANCE.player.carryPerGood;
            onBack(game.world.player, inventory, out, units, resource, capacity, BACK_STACK);
            return true;
        }
        if (inventory === STORAGE_INVENTORY) {
            // Fish go in the fish basket, logs onto the pile in the log crib, steaks onto the
            // grill's table and cans onto the cannery's pallet.
            if (resource === "steak" || resource === "can") {
                const section = resource === "steak" ? "grill" : "cannery";
                const { layout, shown } = PRODUCED_PILES[section];
                onPile(inventory, resource, out, units, layout, shown, MAP[section].output);
                return true;
            }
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
        const hopper = BUILDING_BY_HOPPER.get(inventory);
        if (hopper) {
            const { layout, shown } = HOPPER_PILES[hopper];
            onPile(inventory, resource, out, units, layout, shown, MAP[hopper].center);
            return true;
        }
        const site = BUILDING_BY_SITE.get(inventory);
        if (site) {
            const needed = PURCHASES[site].materials?.amount ?? 1;
            onPile(inventory, resource, out, units, SITE_PILES[site], needed, MAP[site].center);
            return true;
        }
        if (inventory === MARKET_INVENTORY) {
            // The market's storage: its goods on the shelves behind the counters.
            const state = game.store.getState();
            const shelf = getShelfDisplay(getMarketLevel(state), shelfGoods(state), resource);
            const origin = marketOrigin(state.terrain.level);
            onPile(inventory, resource, out, units, shelf.layout, shelf.shown, origin);
            return true;
        }
        const worker = WORKER_BY_INVENTORY.get(inventory);
        const entity = worker && getWorkerEntity(game, worker);
        if (!entity || !worker) return false;
        const capacity = workerCapacity(worker);
        onBack(entity, inventory, out, units, resource, capacity, BACK_STACK);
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

/** The grill's and the cannery's machines, and where they take their ingredients from. */
export const MACHINE_ANCHORS: MachineAnchors = {
    point: machinePoint,
    ingredientFrom: (building, resource) => {
        const { input, extra } = PRODUCTIONS[building];
        if (resource === input) return hopperInventoryId(building);
        return resource === extra ? STORAGE_INVENTORY : null;
    },
};

/** The water in a fishing hole, where caught fish jump out. */
export function resolveSpotSource(spot: GatherSpotId, out: Vector3): void {
    const { x, z } = GATHER_SPOTS[spot].source;
    out.set(x, MAP.pond.waterY, z);
}
