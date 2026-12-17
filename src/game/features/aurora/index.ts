import type { GameEvents } from "@/game/state/gameEvents";
import { BALANCE } from "@/game/content/balance";
import { acceptsResource, hopperInventoryId } from "@/game/features/inventory";
import { earnMoney } from "@/game/features/economy";
import type { Game } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";
import type { AuroraWorld } from "@/game/state/gameWorld";

/** A lap takes the player back to the docks, through the woods and out to the mines.
 * Counts are small enough for one trip with an empty bag. */
export const TRAILS = [
    { resource: "fish", goal: 8 },
    { resource: "log", goal: 10 },
    { resource: "meat", goal: 6 },
    { resource: "metal", goal: 6 },
] as const;
type Harvest = (typeof TRAILS)[number]["resource"];

export function createAuroraWorld(): AuroraWorld {
    return {
        chain: 0,
        chainUntil: 0,
        impactAt: -Infinity,
        order: 0,
        deliveries: 0,
        charge: 0,
        until: 0,
        trail: 0,
        collected: 0,
    };
}

export function currentTrail(game: Game) {
    return TRAILS[game.world.aurora.trail % TRAILS.length] ?? TRAILS[0];
}

export function rushing(game: Game) {
    return game.world.time < game.world.aurora.until;
}

export function dashCooldown(game: Game) {
    const { player, aurora } = game.world;
    const cooldown = BALANCE.player.dash.cooldown * (rushing(game) ? 0.5 : 1);
    return aurora.impactAt > player.dashAt
        ? Math.min(cooldown, BALANCE.skill.impactCooldown)
        : cooldown;
}

/** Only goods actually gathered by hand count. Transferring them never earns points twice. */
export function recordHarvest(
    game: Game,
    inventory: InventoryId,
    resource: Harvest,
    amount: number,
) {
    if (inventory !== "player" || amount <= 0) return;
    const state = game.store.getState();
    if (state.terrain.level !== 2) return;
    const a = game.world.aurora;
    const rules = BALANCE.aurora;
    const trail = currentTrail(game);
    const challenge = acceptsResource(state, hopperInventoryId("cannery"), "metal");
    let prize = 0;
    if (challenge && resource === trail.resource) {
        a.collected += amount;
        if (a.collected >= trail.goal) {
            a.collected = 0;
            a.trail++;
            prize = rules.trailPrize;
        }
    }
    a.charge += amount * rules.points[resource];
    const burst = a.charge >= rules.capacity;
    if (burst) {
        a.charge -= rules.capacity;
        a.until = game.world.time + rules.duration;
        prize += rules.reward;
    }
    if (prize > 0) earnMoney(game, prize);
    game.events.emit("auroraCharged", { burst, prize });
}

/** Only deliberate actions extend a chain. Ordinary automatic gathering keeps its full yield. */
export function skillHit(game: Game, kind: GameEvents["skillHit"]["kind"]) {
    const { time, aurora: a } = game.world;
    const rules = BALANCE.skill;
    if (kind !== "reel" && kind !== "bullseye") a.impactAt = time;
    a.chain = time < a.chainUntil ? a.chain + 1 : 1;
    a.chainUntil = time + rules.chainSeconds;
    const bonus =
        Math.min(rules.maxBonus, a.chain - 1) + (kind === "bullseye" ? rules.bullseyeBonus : 0);
    if (bonus > 0) earnMoney(game, bonus);
    game.events.emit("skillHit", { kind, chain: a.chain, bonus });
}

export function breakChain(game: Game) {
    game.world.aurora.chainUntil = 0;
}

export { boardPosition, byBoard, currentOrder, orderOffer, fillOrder } from "./orders";
