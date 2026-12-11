export { createEconomyState, earnMoney, getMoney, getTotalEarned, spendMoney } from "./economy";
export type { SpendFailure } from "./economy";
export {
    cashCollectionSystem,
    collectCash,
    createEconomyWorld,
    depositCash,
    getFullestPile,
    getPileCash,
    getUncollectedCash,
} from "./cashPiles";
export type { CollectFailure } from "./cashPiles";
