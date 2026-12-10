import * as v from "valibot";

/**
 * Versioned save format. Shape only: ids and numbers are checked against content when
 * restoring (persistence.ts). To change the shape: add SaveV2, bump SAVE_VERSION and add a
 * migration from 1 to 2 below. Never edit an existing migration.
 */
export const SAVE_VERSION = 1;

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
export type CurrentSave = SaveV1;

const VersionedSchema = v.object({ version: v.pipe(v.number(), v.integer()) });

/** Migrations keyed by the version they upgrade from. */
const MIGRATIONS: Readonly<Record<number, (save: unknown) => unknown>> = {};

export type ParseSaveFailure = "not_a_save" | "unsupported_version" | "invalid";

/** Migrates and validates raw JSON into the current save shape. */
export function parseSave(
    raw: unknown,
): { ok: true; save: CurrentSave } | { ok: false; reason: ParseSaveFailure } {
    const versioned = v.safeParse(VersionedSchema, raw);
    if (!versioned.success) return { ok: false, reason: "not_a_save" };
    let data = raw;
    for (let version = versioned.output.version; version < SAVE_VERSION; version++) {
        const migrate = MIGRATIONS[version];
        if (!migrate) return { ok: false, reason: "unsupported_version" };
        data = migrate(data);
    }
    if (versioned.output.version > SAVE_VERSION)
        return { ok: false, reason: "unsupported_version" };
    const parsed = v.safeParse(SaveV1Schema, data);
    return parsed.success ? { ok: true, save: parsed.output } : { ok: false, reason: "invalid" };
}
