import * as z from "zod/mini";

/**
 * Versioned save format. Shape only: ids and numbers are checked against content when
 * restoring (persistence.ts). To change the shape: add a new schema, bump SAVE_VERSION and
 * add a migration from the previous version below. Never edit an existing schema or migration.
 *
 * Uses `zod/mini` (same schemas as `zod`, functional API, a fraction of the bundle size).
 * Zod numbers reject NaN and Infinity, so `z.number()` is a finite count.
 */
export const SAVE_VERSION = 10;

const Count = z.number();

export const SaveV1Schema = z.object({
    version: z.literal(1),
    economy: z.object({ money: Count, totalEarned: Count }),
    /** Inventory id → resource id → count. */
    inventories: z.record(z.string(), z.record(z.string(), Count)),
    purchases: z.object({ paid: z.record(z.string(), Count) }),
    marketplace: z.object({ built: z.array(z.string()) }),
    staff: z.object({ hired: z.array(z.string()) }),
    tutorial: z.object({ step: z.string() }),
    progression: z.object({ levelComplete: z.boolean() }),
});

export type SaveV1 = z.infer<typeof SaveV1Schema>;

/** V2: uncollected money waiting at cash piles (`economy.cash`, pile id → amount). */
export const SaveV2Schema = z.object({
    ...SaveV1Schema.shape,
    version: z.literal(2),
    economy: z.object({ money: Count, totalEarned: Count, cash: z.record(z.string(), Count) }),
});

export type SaveV2 = z.infer<typeof SaveV2Schema>;

/** V3: upgraded workers' levels (`staff.levels`, worker id → level). */
export const SaveV3Schema = z.object({
    ...SaveV2Schema.shape,
    version: z.literal(3),
    staff: z.object({ hired: z.array(z.string()), levels: z.record(z.string(), Count) }),
});

export type SaveV3 = z.infer<typeof SaveV3Schema>;

/** V4: the map level (`terrain.level`), raised by upgrading the house. */
export const SaveV4Schema = z.object({
    ...SaveV3Schema.shape,
    version: z.literal(4),
    terrain: z.object({ level: Count }),
});

export type SaveV4 = z.infer<typeof SaveV4Schema>;

/** V5: whether the sawmill (map level 2) is built (`sawmill.built`). */
export const SaveV5Schema = z.object({
    ...SaveV4Schema.shape,
    version: z.literal(5),
    sawmill: z.object({ built: z.boolean() }),
});

export type SaveV5 = z.infer<typeof SaveV5Schema>;

/** V6: workers no longer have levels (fisherman upgrades were removed), so no `staff.levels`. */
export const SaveV6Schema = z.object({
    ...SaveV5Schema.shape,
    version: z.literal(6),
    staff: z.object({ hired: z.array(z.string()) }),
});

export type SaveV6 = z.infer<typeof SaveV6Schema>;

/** V7: the sawmill and planks were removed, so no `sawmill` slice. */
export const SaveV7Schema = z.object({
    version: z.literal(7),
    economy: SaveV6Schema.shape.economy,
    inventories: SaveV6Schema.shape.inventories,
    purchases: SaveV6Schema.shape.purchases,
    marketplace: SaveV6Schema.shape.marketplace,
    staff: SaveV6Schema.shape.staff,
    tutorial: SaveV6Schema.shape.tutorial,
    progression: SaveV6Schema.shape.progression,
    terrain: SaveV6Schema.shape.terrain,
});

export type SaveV7 = z.infer<typeof SaveV7Schema>;

/**
 * V8: same shape. The lumber yard (log crib and lumber camp) became a construction built in
 * logs and money (`site:lumber_yard`), so V7 saves that used it get it built (migration 7).
 */
export const SaveV8Schema = z.object({
    ...SaveV7Schema.shape,
    version: z.literal(8),
});

export type SaveV8 = z.infer<typeof SaveV8Schema>;

/**
 * V9: the market became one hall bought up through levels (`marketplace.level`), with one
 * storage (`market`) that every counter sells from, instead of separately built counters
 * (`marketplace.built`) each with its own stock (`booth:booth_N`).
 */
export const SaveV9Schema = z.object({
    ...SaveV8Schema.shape,
    version: z.literal(9),
    marketplace: z.object({ level: Count }),
});

export type SaveV9 = z.infer<typeof SaveV9Schema>;
/** V10 adds the freight passport, Polar Cup and batches already deducted from their hoppers. */
export const SaveV10Schema = z.object({
    ...SaveV9Schema.shape,
    version: z.literal(10),
    cup: z.optional(
        z.object({
            seed: Count,
            rounds: Count,
            last: z.nullable(Count),
            best: z.nullable(Count),
            seconds: z.nullable(Count),
            counts: z.array(Count),
        }),
    ),
    batches: z.optional(z.record(z.string(), z.enum(["idle", "waiting", "hit", "miss"]))),
    freight: z.object({
        seed: Count,
        visited: z.array(Count),
        tours: Count,
        seconds: Count,
        streak: Count,
        best: Count,
    }),
});
export type CurrentSave = z.infer<typeof SaveV10Schema>;

/** The fisherman upgrade purchases V5 saves could hold (`fisherman_2_level_3`). */
const RETIRED_UPGRADE_PURCHASE = /^fisherman_\d+_level_\d+$/;

/**
 * What V6 saves held that V7 no longer has, refunded at the prices they had: the sawmill's
 * purchase, its plot and log pile (logs, $3 each), and planks anywhere ($4 each).
 */
const RETIRED_SAWMILL = {
    purchase: "sawmill",
    logInventories: ["site:sawmill", "sawmill:logs"],
    inventories: ["site:sawmill", "sawmill:logs", "sawmill:planks"],
    logPrice: 3,
    plankPrice: 4,
} as const;

/** The V6 → V7 refund: the sawmill's money, the logs it held and every plank, as money. */
function sawmillRefund(save: SaveV6): number {
    const count = (n: number | undefined) => Math.max(Math.floor(n ?? 0), 0);
    let refund = count(save.purchases.paid[RETIRED_SAWMILL.purchase]);
    for (const [id, items] of Object.entries(save.inventories)) {
        refund += count(items.plank) * RETIRED_SAWMILL.plankPrice;
        if (RETIRED_SAWMILL.logInventories.some((retired) => retired === id)) {
            refund += count(items.log) * RETIRED_SAWMILL.logPrice;
        }
    }
    return refund;
}

/** The lumber yard's construction as V8 introduced it: its purchase, price and plot. */
const LUMBER_YARD_V8 = {
    purchase: "lumber_yard",
    cost: 250,
    site: "site:lumber_yard",
    logs: 20,
    lumberjack: /^lumberjack_\d+$/,
} as const;

/** A V7 save already used the log crib or the camp: it had lumberjacks or logs in storage. */
function usedLumberYard(save: SaveV7): boolean {
    const hasLumberjack = save.staff.hired.some((w) => LUMBER_YARD_V8.lumberjack.test(w));
    return hasLumberjack || (save.inventories.storage?.log ?? 0) > 0;
}

/**
 * What V8 called the market's counters, and what V9 has instead: each counter bought was a level
 * of the hall (`booth_N` → `market_N`), and every counter's stock moves onto its one storage.
 */
const RETIRED_BOOTHS = {
    built: /^booth_[1-4]$/,
    inventory: /^booth:booth_\d+$/,
    purchase: /^booth_(\d+)$/,
    marketInventory: "market",
    levels: 4,
} as const;

/** The V8 → V9 market: its level, its counters' stock together and its purchases renamed. */
function marketFromBooths(save: SaveV8): SaveV9 {
    const built = new Set(save.marketplace.built.filter((id) => RETIRED_BOOTHS.built.test(id)));
    const level = Math.min(Math.max(built.size, 1), RETIRED_BOOTHS.levels);
    const inventories: Record<string, Record<string, number>> = {};
    const stock: Record<string, number> = {};
    for (const [id, items] of Object.entries(save.inventories)) {
        if (!RETIRED_BOOTHS.inventory.test(id)) {
            inventories[id] = items;
            continue;
        }
        for (const [resource, count] of Object.entries(items)) {
            stock[resource] = (stock[resource] ?? 0) + count;
        }
    }
    inventories[RETIRED_BOOTHS.marketInventory] = stock;
    const paid: Record<string, number> = {};
    for (const [purchase, amount] of Object.entries(save.purchases.paid)) {
        const booth = RETIRED_BOOTHS.purchase.exec(purchase);
        paid[booth ? `market_${booth[1]}` : purchase] = amount;
    }
    return {
        ...save,
        version: 9,
        inventories,
        purchases: { paid },
        marketplace: { level },
    };
}

const VersionedSchema = z.object({ version: z.int() });

/**
 * Migrations keyed by the version they upgrade from. Each returns its input unchanged when it
 * doesn't match the old shape, so the final validation reports it as invalid.
 */
const MIGRATIONS: Readonly<Record<number, (save: unknown) => unknown>> = {
    /** Before V2 all income went straight to the wallet, so no cash was waiting anywhere. */
    1: (save) => {
        const old = SaveV1Schema.safeParse(save);
        if (!old.success) return save;
        return { ...old.data, version: 2, economy: { ...old.data.economy, cash: {} } };
    },
    /** Before V3 nobody could be upgraded, so every worker was level 1. */
    2: (save) => {
        const old = SaveV2Schema.safeParse(save);
        if (!old.success) return save;
        return { ...old.data, version: 3, staff: { ...old.data.staff, levels: {} } };
    },
    /** Before V4 the house could not be upgraded, so the map was level 1. */
    3: (save) => {
        const old = SaveV3Schema.safeParse(save);
        if (!old.success) return save;
        return { ...old.data, version: 4, terrain: { level: 1 } };
    },
    /** Before V5 there was no sawmill. */
    4: (save) => {
        const old = SaveV4Schema.safeParse(save);
        if (!old.success) return save;
        return { ...old.data, version: 5, sawmill: { built: false } };
    },
    /**
     * V6 removed fisherman upgrades: worker levels are dropped, and the money put towards the
     * upgrade purchases (bought or part-paid) goes back to the wallet.
     */
    5: (save) => {
        const old = SaveV5Schema.safeParse(save);
        if (!old.success) return save;
        const paid: Record<string, number> = {};
        let refund = 0;
        for (const [purchase, amount] of Object.entries(old.data.purchases.paid)) {
            if (RETIRED_UPGRADE_PURCHASE.test(purchase)) refund += Math.max(amount, 0);
            else paid[purchase] = amount;
        }
        return {
            ...old.data,
            version: 6,
            economy: { ...old.data.economy, money: old.data.economy.money + refund },
            purchases: { paid },
            staff: { hired: old.data.staff.hired },
        };
    },
    /**
     * V7 removed the sawmill and planks: what was put into them (the sawmill's price, logs
     * brought to it and every plank) goes back to the wallet as money.
     */
    6: (save) => {
        const old = SaveV6Schema.safeParse(save);
        if (!old.success) return save;
        const { economy, marketplace, staff, tutorial, progression, terrain } = old.data;
        const inventories: Record<string, Record<string, number>> = {};
        for (const [id, items] of Object.entries(old.data.inventories)) {
            if (RETIRED_SAWMILL.inventories.some((retired) => retired === id)) continue;
            inventories[id] = Object.fromEntries(
                Object.entries(items).filter(([resource]) => resource !== "plank"),
            );
        }
        const paid = Object.fromEntries(
            Object.entries(old.data.purchases.paid).filter(
                ([purchase]) => purchase !== RETIRED_SAWMILL.purchase,
            ),
        );
        return {
            version: 7,
            economy: { ...economy, money: economy.money + sawmillRefund(old.data) },
            inventories,
            purchases: { paid },
            marketplace,
            staff,
            tutorial,
            progression,
            terrain,
        };
    },
    /**
     * V8 made the lumber yard (the log crib and the lumber camp) a construction, built in logs
     * and money: saves that already used it get it built (paid, its logs on the plot). Otherwise
     * a finished level 2 tutorial picks up again to guide its building.
     */
    7: (save) => {
        const old = SaveV7Schema.safeParse(save);
        if (!old.success) return save;
        const yard = LUMBER_YARD_V8;
        if (!usedLumberYard(old.data)) {
            const { step } = old.data.tutorial;
            return {
                ...old.data,
                version: 8,
                tutorial: { step: step === "finished" ? "chop_logs" : step },
            };
        }
        return {
            ...old.data,
            version: 8,
            inventories: { ...old.data.inventories, [yard.site]: { log: yard.logs } },
            purchases: { paid: { ...old.data.purchases.paid, [yard.purchase]: yard.cost } },
        };
    },
    /**
     * V9 made the market one hall with levels and one storage: the counters built become its
     * level, their stock goes onto its shelves and their purchases become its level purchases.
     */
    8: (save) => {
        const old = SaveV8Schema.safeParse(save);
        if (!old.success) return save;
        return marketFromBooths(old.data);
    },
    9: (save) => {
        const old = SaveV9Schema.safeParse(save);
        if (!old.success) return save;
        return {
            ...old.data,
            version: 10,
            freight: {
                seed: old.data.economy.totalEarned,
                visited: [],
                tours: 0,
                seconds: 0,
                streak: 0,
                best: 0,
            },
        };
    },
};

export type ParseSaveFailure = "not_a_save" | "unsupported_version" | "invalid";

/** Migrates and validates raw JSON into the current save shape. */
export function parseSave(
    raw: unknown,
): { ok: true; save: CurrentSave } | { ok: false; reason: ParseSaveFailure } {
    const versioned = VersionedSchema.safeParse(raw);
    if (!versioned.success) return { ok: false, reason: "not_a_save" };
    if (versioned.data.version > SAVE_VERSION) return { ok: false, reason: "unsupported_version" };
    let data = raw;
    for (let version = versioned.data.version; version < SAVE_VERSION; version++) {
        const migrate = MIGRATIONS[version];
        if (!migrate) return { ok: false, reason: "unsupported_version" };
        data = migrate(data);
    }
    const parsed = SaveV10Schema.safeParse(data);
    return parsed.success ? { ok: true, save: parsed.data } : { ok: false, reason: "invalid" };
}
