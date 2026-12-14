import { useEffect, useRef } from "react";
import type { ResourceId } from "@/game/content/resources";
import type { Game } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";

export const LEAP_SECONDS = 0.74;
export const TRANSFER_SECONDS = 0.3;

/**
 * Goods a customer buys leave the market's shelves together, sail high over the counter and land
 * on their back one after another: each later unit flies a little longer and higher, so they
 * patter in like a catch.
 */
export const SALE_FLIGHT = { seconds: 0.56, extraSeconds: 0.13, arc: 2.3, extraArc: 0.4 };

/** Seconds the `index`-th unit of one sale is in the air. */
export function saleFlightSeconds(index: number): number {
    return SALE_FLIGHT.seconds + index * SALE_FLIGHT.extraSeconds;
}

/** A catch or delivery belongs to its inventory immediately. Only its model waits to land. */
export function useStackCount(
    game: Game,
    inventory: InventoryId,
    count: (resource: ResourceId) => number,
) {
    const queue = useRef<{ at: number; resource: ResourceId; amount: number }[]>([]);
    useEffect(() => {
        const pending = queue.current;
        const caught = game.events.on("resourceGathered", (event) => {
            if (event.inventory === inventory && event.resource === "fish")
                pending.push({
                    at: game.world.time + LEAP_SECONDS,
                    resource: event.resource,
                    amount: event.amount,
                });
        });
        const delivered = game.events.on("resourceTransferred", ({ to, resource, amount }) => {
            if (to === inventory)
                pending.push({ at: game.world.time + TRANSFER_SECONDS, resource, amount });
        });
        return () => {
            caught();
            delivered();
            pending.length = 0;
        };
    }, [game, inventory]);
    return (resource: ResourceId) => {
        const pending = queue.current;
        let result = count(resource);
        let kept = 0;
        for (const arrival of pending) {
            if (game.world.time + 1e-9 >= arrival.at) continue;
            if (arrival.resource === resource) result -= arrival.amount;
            pending[kept++] = arrival;
        }
        pending.length = kept;
        return Math.max(0, result);
    };
}
