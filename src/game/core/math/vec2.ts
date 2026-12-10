/** A point on the ground plane (y is up and not simulated). */
export interface Point {
    readonly x: number;
    readonly z: number;
}

export function distanceSq(ax: number, az: number, bx: number, bz: number): number {
    const dx = bx - ax;
    const dz = bz - az;
    return dx * dx + dz * dz;
}

export function isWithin(ax: number, az: number, b: Point, radius: number): boolean {
    return distanceSq(ax, az, b.x, b.z) <= radius * radius;
}
