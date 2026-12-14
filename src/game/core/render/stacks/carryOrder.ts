import { RESOURCE_IDS, type ResourceId } from "@/game/content/resources";
import type { Game } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";

/** Per game, per carrier: the goods carried, bottom of the back first. Purely visual. */
const ORDERS = new WeakMap<Game, Map<InventoryId, ResourceId[]>>();

/**
 * The goods `inventory` carries, in the order they were picked up: the first at the bottom of
 * the back, each new good on top. A good emptied out leaves; picked up again, it goes on top.
 * Kept in step with the store on every call (the back stack and the flights landing on it
 * share it). Goods already carried when it is first asked (after a load) go in content order.
 */
export function getCarryOrder(game: Game, inventory: InventoryId): readonly ResourceId[] {
    let orders = ORDERS.get(game);
    if (!orders) {
        orders = new Map();
        ORDERS.set(game, orders);
    }
    let goods = orders.get(inventory);
    if (!goods) {
        goods = [];
        orders.set(inventory, goods);
    }
    const items = game.store.getState().inventories[inventory]?.items;
    let kept = 0;
    for (const good of goods) if ((items?.[good] ?? 0) > 0) goods[kept++] = good;
    goods.length = kept;
    for (const resource of RESOURCE_IDS)
        if ((items?.[resource] ?? 0) > 0 && !goods.includes(resource)) goods.push(resource);
    return goods;
}
