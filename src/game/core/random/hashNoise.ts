/**
 * Deterministic 0..1 noise for a number, so procedural layouts (shore, scenery) come out the
 * same on every load. `scale` and `offset` pick an independent sequence per use.
 */
export function hashNoise(n: number, scale: number, offset: number): number {
    const s = Math.sin(n * scale + offset) * 43758.5453;
    return s - Math.floor(s);
}
