/**
 * `Object.keys` typed to the record's own keys. Only use on `as const` content records,
 * where the keys are known at compile time and no extra keys can exist.
 */
export function keysOf<T extends object>(record: T): (keyof T & string)[] {
    return Object.keys(record) as (keyof T & string)[];
}

/** Builds a record with one entry per key. */
export function recordFrom<K extends string, V>(
    keys: readonly K[],
    value: (key: K) => V,
): Record<K, V> {
    const record = {} as Record<K, V>;
    for (const key of keys) record[key] = value(key);
    return record;
}

/** Type guard: `key` is one of the record's own keys (for validating untrusted ids). */
export function isKeyOf<T extends object>(record: T, key: string): key is keyof T & string {
    return Object.hasOwn(record, key);
}
