import { BALANCE } from "@/game/content/balance";
import { MAP_LEVELS } from "@/game/content/mapLevels";
import { isWithin } from "@/game/core/math/vec2";
import { earnMoney } from "@/game/features/economy";
import { acceptsResource, removeResource } from "@/game/features/inventory";
import type { Game } from "@/game/state/game";

const plaza = MAP_LEVELS[2].plaza;
export const boardPosition = { x: plaza.center.x, z: plaza.center.z + plaza.board.offsetZ };
const rules = BALANCE.orders;

export function byBoard(game: Game) {
    return (
        game.store.getState().terrain.level === 2 &&
        game.world.player.faintedUntil === 0 &&
        isWithin(game.world.player.x, game.world.player.z, boardPosition, rules.reach)
    );
}

export function currentOrder(game: Game) {
    return rules.requests[game.world.aurora.order] ?? rules.requests[0];
}

export function orderOffer(game: Game) {
    const order = currentOrder(game);
    const deliveries = game.world.aurora.deliveries;
    const feast = (deliveries + 1) % rules.deliveriesPerFeast === 0;
    return { order, deliveries, feast, price: order.price + (feast ? rules.feastBonus : 0) };
}

/** Trading is explicit so carrying construction materials across the square is always safe.
 * Skip goods the settlement can't yet produce. The first two requests are always available. */
export function fillOrder(game: Game) {
    if (!byBoard(game)) return false;
    const { order, feast, price } = orderOffer(game);
    if (!removeResource(game, "player", order.resource, order.amount).ok) return false;
    const a = game.world.aurora;
    do {
        a.order = (a.order + 1) % rules.requests.length;
    } while (
        currentOrder(game).resource !== "log" &&
        !acceptsResource(game.store.getState(), "storage", currentOrder(game).resource)
    );
    a.deliveries++;
    if (feast) a.until = game.world.time + BALANCE.aurora.duration;
    earnMoney(game, price);
    game.events.emit("orderFilled", {
        deliveries: a.deliveries,
        resource: order.resource,
        amount: order.amount,
        price,
        feast,
    });
    return true;
}
