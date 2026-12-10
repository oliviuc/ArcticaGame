export { createEconomyState, earnMoney, getMoney, spendMoney } from "./economy";
export type { SpendFailure } from "./economy";
export {
    cashCollectionSystem,
    collectCash,
    createEconomyWorld,
    depositCash,
    getPileCash,
    getUncollectedCash,
} from "./cashPiles";
export type { CollectFailure } from "./cashPiles";
