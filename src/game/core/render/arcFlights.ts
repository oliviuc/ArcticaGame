import { Vector3 } from "three";

/**
 * One object thrown along an arc (a fish, a bill): a reusable slot in a fixed pool, so
 * effects never allocate while playing. Purely visual. `data` holds the effect's own fields.
 */
export interface ArcFlight<D = unknown> {
    active: boolean;
    /** 0..1 along the flight; below 0 while a delayed start is still waiting. */
    t: number;
    duration: number;
    /** Peak height added above the straight line from `from` to `to`. */
    arc: number;
    /** A random starting rotation, so flights in a row don't look identical. */
    spin: number;
    from: Vector3;
    to: Vector3;
    data: D;
}

/** A pool of `size` idle flights, each with its own `data()`. */
export function createFlightPool<D>(size: number, data: () => D): ArcFlight<D>[] {
    return Array.from({ length: size }, () => ({
        active: false,
        t: 0,
        duration: 1,
        arc: 0,
        spin: 0,
        from: new Vector3(),
        to: new Vector3(),
        data: data(),
    }));
}

/**
 * Takes a free flight from the pool, or null when every one is in the air. It starts after
 * `delay` seconds; the caller sets `from` and `to`.
 */
export function launchFlight<D>(
    pool: readonly ArcFlight<D>[],
    duration: number,
    arc: number,
    delay = 0,
): ArcFlight<D> | null {
    for (const flight of pool) {
        if (flight.active) continue;
        flight.active = true;
        flight.t = -delay / duration;
        flight.duration = duration;
        flight.arc = arc;
        flight.spin = Math.random() * Math.PI * 2;
        return flight;
    }
    return null;
}

/**
 * Moves a flight on by `delta` seconds. Returns true while it is visibly in the air; it is
 * freed once it lands.
 */
export function advanceFlight(flight: ArcFlight, delta: number): boolean {
    flight.t += delta / flight.duration;
    if (flight.t >= 1) flight.active = false;
    return flight.active && flight.t >= 0;
}

/** Where a flight is now: on the line from `from` to `to`, lifted by its arc. */
export function arcPosition(flight: ArcFlight, out: Vector3): Vector3 {
    out.lerpVectors(flight.from, flight.to, flight.t);
    out.y += Math.sin(flight.t * Math.PI) * flight.arc;
    return out;
}
