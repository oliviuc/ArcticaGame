import { cupCredit } from "@/game/features/freight/cup";
import { FREIGHT, PORTS, type Port } from "@/game/content/freight";
import { RESOURCES } from "@/game/content/resources";
import { createRng } from "@/game/core/random/rng";
import { earnMoney } from "@/game/features/economy";
import { getCount, removeCargo } from "@/game/features/inventory";
import type { Game } from "@/game/state/game";
import type { FreightState, GameState } from "@/game/state/gameState";

type Good = keyof typeof FREIGHT.cargo;
export interface Cargo {
    readonly resource: Good;
    readonly amount: number;
}
export interface Flight {
    readonly port: Port;
    readonly cargo: readonly Cargo[];
    readonly price: number;
}

export function createFreightState(seed: number): FreightState {
    return { seed: seed >>> 0, visited: [], tours: 0, streak: 0, best: 0, seconds: 0 };
}

export function freightOpen(s: GameState) {
    return s.terrain.level === 2 || s.staff.hired.includes("fisherman_1");
}

export function activePerk(s: GameState) {
    return PORTS[s.freight.visited.at(-1) ?? -1]?.perk;
}

export function shippingTier(s: GameState) {
    const limits = s.inventories.storage.limits;
    return limits?.can ? 4 : limits?.steak ? 3 : limits?.log ? 2 : 1;
}

export function available(s: GameState, good: Good) {
    return getCount(s, "player", good) + getCount(s, "storage", good) + getCount(s, "market", good);
}

export function canShip(s: GameState, flight: Flight) {
    return flight.cargo.every(({ resource, amount }) => available(s, resource) >= amount);
}

const goods = ["fish", "log", "steak", "can"] as const;
export function tourPrize(tours: number) {
    return FREIGHT.tourPrize * (1 + Math.min(FREIGHT.growthCap, tours));
}

/** Independent stream: checking the board never changes the next fishing zone or forest. */
export function offers(
    f: Pick<FreightState, "seed" | "visited" | "tours" | "streak">,
    tier: number,
): readonly [Flight, Flight] {
    const rng = createRng(f.seed);
    const remaining = PORTS.filter(
        (_, i) => f.visited.length === PORTS.length || !f.visited.includes(i),
    );
    const local = remaining[rng.int(0, remaining.length - 1)]!;
    const others = remaining.filter((p) => p.perk !== local.perk);
    const far = others.length
        ? others[rng.int(0, others.length - 1)]!
        : (remaining.find((p) => p !== local) ?? local);
    const difficulty = Math.min(f.tours, FREIGHT.growthCap);
    const leg = f.visited.length % PORTS.length;
    const quickGood = goods[rng.int(0, Math.min(tier, 2) - 1)]!;
    const cargo = (resource: Good, extra = 0): Cargo => ({
        resource,
        amount:
            FREIGHT.cargo[resource] + rng.int(0, 1) + extra + Math.floor((difficulty + leg) / 3),
    });
    // One route is always within reach with a starter bag. The other showcases the
    // newest industry and can ask for a third good towards the end of a tour.
    const small = [cargo(quickGood)];
    const mixed = [cargo(goods[tier - 1]!, tier === 1 ? 4 : 1)];
    if (tier > 1) {
        const second = rng.int(0, tier - 2);
        mixed.push(cargo(goods[second]!));
        if (tier > 2 && leg >= 3) mixed.push(cargo(goods[(second + 1) % (tier - 1)]!));
    }
    const quote = (port: Port, goods: Cargo[], premium: number): Flight => {
        const value = goods.reduce(
            (sum, item) => sum + item.amount * RESOURCES[item.resource].sellPrice,
            0,
        );
        const bonus = FREIGHT.streakRate * Math.min(f.streak, FREIGHT.maxStreakBonus);
        const finale = leg === PORTS.length - 1 ? tourPrize(f.tours) : 0;
        return { port, cargo: goods, price: Math.round(value * premium * (1 + bonus)) + finale };
    };
    return [quote(local, small, FREIGHT.shortPremium), quote(far, mixed, FREIGHT.longPremium)];
}

/** Only advance the clock while playing. Publish at most once per second, never per frame. */
export function freightSystem(game: Game, dt: number) {
    const f = game.store.getState().freight;
    if (!f.seconds) return;
    game.world.flightTime += dt;
    if (game.world.flightTime + 1e-8 < 1) return;
    game.world.flightTime -= 1;
    game.store.setState({
        freight: { ...f, seconds: f.seconds - 1, streak: f.seconds === 1 ? 0 : f.streak },
    });
}

/** Requote from the live board. Never accept prices or stock counts from the interface. */
export function dispatch(game: Game, index: 0 | 1, seed: number): boolean {
    const s = game.store.getState();
    const f = s.freight;
    if (!freightOpen(s) || f.seed !== seed) return false;
    const flight = offers(f, shippingTier(s))[index];
    if (!flight || !removeCargo(game, flight.cargo).ok) return false;
    const visited = f.visited.length === PORTS.length ? [] : [...f.visited];
    visited.push(PORTS.indexOf(flight.port));
    const complete = visited.length === PORTS.length;
    const streak = f.streak + 1;
    // Full-period LCG advances this stream once per flight, including across reloads.
    const nextSeed = (Math.imul(f.seed, 1664525) + 1013904223) >>> 0;
    game.world.flightTime = 0;
    game.store.setState({
        freight: {
            seed: nextSeed,
            visited,
            tours: f.tours + Number(complete),
            seconds: FREIGHT.expressSeconds,
            streak,
            best: Math.max(f.best, streak),
        },
    });
    earnMoney(game, flight.price);
    game.events.emit("dispatched", { money: flight.price, complete, port: flight.port, streak });
    cupCredit(game, "flights");
    return true;
}
