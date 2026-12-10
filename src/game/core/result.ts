/** Typed outcome for expected failures (can't afford, inventory full...). Not for bugs. */
export type Result<Reason extends string> = { readonly ok: true } | Failure<Reason>;

export interface Failure<Reason extends string> {
    readonly ok: false;
    readonly reason: Reason;
}

export const OK = { ok: true } as const;

export function fail<Reason extends string>(reason: Reason): Failure<Reason> {
    return { ok: false, reason };
}
