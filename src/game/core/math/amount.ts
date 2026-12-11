/** A positive whole number of units or money: the only amounts commands accept. */
export function isWholeAmount(amount: number): boolean {
    return Number.isInteger(amount) && amount > 0;
}

/**
 * How much of `total` to move in one step of `dt` seconds so all of it moves in about
 * `seconds`. Always at least 1, so small totals still finish.
 */
export function amountPerStep(total: number, seconds: number, dt: number): number {
    return Math.max(1, Math.ceil((total * dt) / seconds));
}
