import * as z from "zod/mini";

/**
 * Versioned save format. Shape only: ids and numbers are checked against content when
 * restoring (persistence.ts). To change the shape: add a new schema, bump SAVE_VERSION and
 * add a migration from the previous version below. Never edit an existing schema or migration.
 *
 * Uses `zod/mini` (same schemas as `zod`, functional API, a fraction of the bundle size).
 * Zod numbers reject NaN and Infinity, so `z.number()` is a finite count.
 */
export const SAVE_VERSION = 6;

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
export type CurrentSave = SaveV6;

/** The fisherman upgrade purchases V5 saves could hold (`fisherman_2_level_3`). */
const RETIRED_UPGRADE_PURCHASE = /^fisherman_\d+_level_\d+$/;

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
    const parsed = SaveV6Schema.safeParse(data);
    return parsed.success ? { ok: true, save: parsed.data } : { ok: false, reason: "invalid" };
}
