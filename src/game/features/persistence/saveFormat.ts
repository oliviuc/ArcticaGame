import * as v from "valibot";

/**
 * Versioned save format. Shape only: ids and numbers are checked against content when
 * restoring (persistence.ts). To change the shape: add a new schema, bump SAVE_VERSION and
 * add a migration from the previous version below. Never edit an existing schema or migration.
 */
export const SAVE_VERSION = 2;

const Count = v.pipe(v.number(), v.finite());

export const SaveV1Schema = v.object({
    version: v.literal(1),
    economy: v.object({ money: Count, totalEarned: Count }),
    /** Inventory id → resource id → count. */
    inventories: v.record(v.string(), v.record(v.string(), Count)),
    purchases: v.object({ paid: v.record(v.string(), Count) }),
    marketplace: v.object({ built: v.array(v.string()) }),
    staff: v.object({ hired: v.array(v.string()) }),
    tutorial: v.object({ step: v.string() }),
    progression: v.object({ levelComplete: v.boolean() }),
});

export type SaveV1 = v.InferOutput<typeof SaveV1Schema>;

/** V2: uncollected money waiting at cash piles (`economy.cash`, pile id → amount). */
export const SaveV2Schema = v.object({
    ...SaveV1Schema.entries,
    version: v.literal(2),
    economy: v.object({ money: Count, totalEarned: Count, cash: v.record(v.string(), Count) }),
});

export type SaveV2 = v.InferOutput<typeof SaveV2Schema>;
export type CurrentSave = SaveV2;

const VersionedSchema = v.object({ version: v.pipe(v.number(), v.integer()) });

/**
 * Migrations keyed by the version they upgrade from. Each returns its input unchanged when it
 * doesn't match the old shape, so the final validation reports it as invalid.
 */
const MIGRATIONS: Readonly<Record<number, (save: unknown) => unknown>> = {
    /** Before V2 all income went straight to the wallet, so no cash was waiting anywhere. */
    1: (save) => {
        const old = v.safeParse(SaveV1Schema, save);
        if (!old.success) return save;
        return { ...old.output, version: 2, economy: { ...old.output.economy, cash: {} } };
    },
};

export type ParseSaveFailure = "not_a_save" | "unsupported_version" | "invalid";

/** Migrates and validates raw JSON into the current save shape. */
export function parseSave(
    raw: unknown,
): { ok: true; save: CurrentSave } | { ok: false; reason: ParseSaveFailure } {
    const versioned = v.safeParse(VersionedSchema, raw);
    if (!versioned.success) return { ok: false, reason: "not_a_save" };
    if (versioned.output.version > SAVE_VERSION)
        return { ok: false, reason: "unsupported_version" };
    let data = raw;
    for (let version = versioned.output.version; version < SAVE_VERSION; version++) {
        const migrate = MIGRATIONS[version];
        if (!migrate) return { ok: false, reason: "unsupported_version" };
        data = migrate(data);
    }
    const parsed = v.safeParse(SaveV2Schema, data);
    return parsed.success ? { ok: true, save: parsed.output } : { ok: false, reason: "invalid" };
}
