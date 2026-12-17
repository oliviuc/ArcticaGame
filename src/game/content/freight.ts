/** Stable port indices are saved in the current tour's passport, in travel order. */
export const PORTS = [
    { id: "cape", perk: "wind", color: "#1d9ed9" },
    { id: "mill", perk: "harvest", color: "#149971" },
    { id: "bazaar", perk: "trade", color: "#e16c27" },
    { id: "summit", perk: "wind", color: "#7c65db" },
    { id: "orchard", perk: "harvest", color: "#dd4775" },
    { id: "harbor", perk: "trade", color: "#166fac" },
] as const;
export type Port = (typeof PORTS)[number];
export const FREIGHT = {
    expressSeconds: 60,
    streakRate: 0.1,
    maxStreakBonus: 5,
    tourPrize: 150,
    growthCap: 5,
    speed: 1.35,
    saleMultiplier: 1.5,
    shortPremium: 1.35,
    longPremium: 1.8,
    cargo: { fish: 5, log: 6, steak: 3, can: 3 },
} as const;
