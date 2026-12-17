import { createRng } from "@/game/core/random/rng";
import { earnMoney, spendMoney } from "@/game/features/economy";
import type { Game } from "@/game/state/game";
import type { CupState, CupEventId, GameState } from "@/game/state/gameState";

export const CUP = {
    entry: 250,
    gold: 60,
    silver: 120,
    first: 950,
    second: 600,
    finish: 350,
} as const;
export interface CupSnapshot {
    seed: number;
    rounds: number;
    best: number | null;
    last: number | null;
    seconds: number | null;
    counts: number[];
}

/** Each draw features a player skill, a village business, and one wildcard.
 * A seed determines all goals. Only progress needs to be restored from disk. */
export function createCup(seed: number, saved?: CupSnapshot): CupState {
    const rng = createRng(seed);
    const skill = rng.next() < 0.5 ? "perfect" : "timber";
    const business = rng.next() < 0.5 ? "orders" : "flights";
    const wildcard: CupEventId[] = [
        "batches",
        skill === "perfect" ? "timber" : "perfect",
        business === "orders" ? "flights" : "orders",
    ];
    const course: CupEventId[] = [skill, business, wildcard[rng.int(0, 2)]!];
    const targets = {
        perfect: rng.int(4, 7),
        timber: rng.int(4, 6),
        orders: rng.int(12, 18),
        flights: rng.int(3, 5),
        batches: rng.int(8, 12),
    };
    const whole = (n: number) => Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(n)));
    const seconds = saved?.seconds == null ? null : whole(saved.seconds);
    return {
        seed: seed >>> 0,
        rounds: whole(saved?.rounds ?? 0),
        best: saved?.best ? Math.max(1, whole(saved.best)) : null,
        last: saved?.last ? Math.max(1, whole(saved.last)) : null,
        seconds,
        goals: course.map((id, i) => ({
            id,
            target: targets[id],
            done: seconds === null ? 0 : Math.min(targets[id], whole(saved?.counts[i] ?? 0)),
        })),
    };
}

export function goldBalloon(s: GameState) {
    return s.cup.best !== null && s.cup.best <= CUP.gold;
}

export function cupOpen(s: GameState) {
    return s.freight.tours > 0 && !!s.inventories.storage.limits?.can;
}

export function startCup(game: Game) {
    const s = game.store.getState();
    if (!cupOpen(s) || s.cup.seconds !== null || !spendMoney(game, CUP.entry).ok) return false;
    game.world.cupTime = 0;
    game.store.setState({ cup: { ...s.cup, seconds: 0 } });
    return true;
}

export function cupSystem(game: Game, dt: number) {
    const c = game.store.getState().cup;
    if (c.seconds === null) return;
    game.world.cupTime += dt;
    if (game.world.cupTime + 1e-8 < 1) return;
    game.world.cupTime -= 1;
    game.store.setState({ cup: { ...c, seconds: c.seconds + 1 } });
}

/** Credit successful actions at their simulation source, including sales and
 * factory work completed by staff. No listener or renderer is needed to win. */
export function cupCredit(game: Game, id: CupEventId, units = 1) {
    const c = game.store.getState().cup;
    if (c.seconds === null) return;
    const goal = c.goals.find((g) => g.id === id);
    if (!goal || goal.done === goal.target) return;
    const goals = c.goals.map((g) =>
        g === goal ? { ...g, done: Math.min(g.target, g.done + units) } : g,
    );
    if (goals.some((g) => g.done < g.target)) {
        game.store.setState({ cup: { ...c, goals } });
        return;
    }
    const seconds = c.seconds + 1;
    const money = seconds <= CUP.gold ? CUP.first : seconds <= CUP.silver ? CUP.second : CUP.finish;
    const next = createCup(Math.imul(c.seed, 1664525) + 1013904223);
    game.store.setState({
        cup: {
            ...next,
            rounds: c.rounds + 1,
            last: seconds,
            best: Math.min(c.best ?? seconds, seconds),
        },
    });
    earnMoney(game, money);
    game.events.emit("cupWon", { seconds, money });
}
