import { cupCredit } from "@/game/features/freight/cup";
import { BALANCE } from "@/game/content/balance";
import { earnMoney } from "@/game/features/economy";
import type { Game } from "@/game/state/game";
import type { SkillChainWorld } from "@/game/state/gameWorld";

export function createSkillChainWorld(): SkillChainWorld {
    return { chain: 0, chainUntil: 0 };
}

/** Perfect reels and batches extend a chain. Ordinary automatic gathering keeps its full yield. */
export function skillHit(game: Game) {
    cupCredit(game, "perfect");
    const { time, skillChain: s } = game.world;
    const rules = BALANCE.skill;
    s.chain = time < s.chainUntil ? s.chain + 1 : 1;
    s.chainUntil = time + rules.chainSeconds;
    const bonus = Math.min(rules.maxBonus, s.chain - 1);
    if (bonus > 0) earnMoney(game, bonus);
    game.events.emit("skillHit", { chain: s.chain, bonus });
}

export function breakChain(game: Game) {
    game.world.skillChain.chainUntil = 0;
}
