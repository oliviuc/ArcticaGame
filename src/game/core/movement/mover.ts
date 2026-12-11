import type { Point } from "@/game/core/math/vec2";

export type Foot = "left" | "right";

/**
 * Position and facing of something that walks on the ground plane. `prev*` hold the values
 * from the start of the current step so rendering can interpolate between steps.
 * `heading` is the rotation around +Y; 0 faces +z.
 */
export interface Mover {
    x: number;
    z: number;
    prevX: number;
    prevZ: number;
    heading: number;
    prevHeading: number;
    /** Metres walked since the last footstep. */
    strideDistance: number;
    /** The foot that steps next. */
    nextFoot: Foot;
}

/** A mover that walks a list of waypoints, then a final target. */
export interface RouteWalker extends Mover {
    route: readonly Point[];
    routeIndex: number;
    targetX: number;
    targetZ: number;
}

/** An empty route: walk straight to the target. */
export const NO_ROUTE: readonly Point[] = [];

export function createMover(x: number, z: number, heading = 0): Mover {
    return {
        x,
        z,
        prevX: x,
        prevZ: z,
        heading,
        prevHeading: heading,
        strideDistance: 0,
        nextFoot: "left",
    };
}

export function createRouteWalker(x: number, z: number, heading = 0): RouteWalker {
    return {
        ...createMover(x, z, heading),
        route: NO_ROUTE,
        routeIndex: 0,
        targetX: x,
        targetZ: z,
    };
}

/** Call once at the start of every step, before moving. */
export function beginStep(mover: Mover): void {
    mover.prevX = mover.x;
    mover.prevZ = mover.z;
    mover.prevHeading = mover.heading;
}

/**
 * Counts the distance covered this step (since `beginStep`) towards a footstep. Returns the
 * foot that lands, or null. Strides are longer than one step's travel, so at most one lands.
 */
export function takeStride(mover: Mover, strideLength: number): Foot | null {
    mover.strideDistance += Math.hypot(mover.x - mover.prevX, mover.z - mover.prevZ);
    if (mover.strideDistance < strideLength) return null;
    mover.strideDistance -= strideLength;
    const foot = mover.nextFoot;
    mover.nextFoot = foot === "left" ? "right" : "left";
    return foot;
}

/** Whether the mover changed position during the current step. */
export function isMoving(mover: Mover): boolean {
    return mover.x !== mover.prevX || mover.z !== mover.prevZ;
}

export function headingTowards(fromX: number, fromZ: number, toX: number, toZ: number): number {
    return Math.atan2(toX - fromX, toZ - fromZ);
}

/** Turns the mover to face a point. */
export function faceTowards(mover: Mover, point: Point): void {
    mover.heading = headingTowards(mover.x, mover.z, point.x, point.z);
}

/** Moves up to `maxDistance` towards (x, z) and faces that way. Returns true on arrival. */
export function moveTowards(mover: Mover, x: number, z: number, maxDistance: number): boolean {
    const dx = x - mover.x;
    const dz = z - mover.z;
    const distance = Math.hypot(dx, dz);
    if (distance <= maxDistance) {
        mover.x = x;
        mover.z = z;
        return true;
    }
    mover.x += (dx / distance) * maxDistance;
    mover.z += (dz / distance) * maxDistance;
    mover.heading = Math.atan2(dx, dz);
    return false;
}

/** Walk `route` (may be empty) and then to (targetX, targetZ). */
export function setRoute(
    walker: RouteWalker,
    route: readonly Point[],
    targetX: number,
    targetZ: number,
): void {
    walker.route = route;
    walker.routeIndex = 0;
    walker.targetX = targetX;
    walker.targetZ = targetZ;
}

/** Walk straight to a point. */
export function walkTo(walker: RouteWalker, point: Point): void {
    setRoute(walker, NO_ROUTE, point.x, point.z);
}

/** Moves along the route at `speed`. Returns true once standing on the final target. */
export function followRoute(walker: RouteWalker, speed: number, dt: number): boolean {
    let budget = speed * dt;
    while (budget > 0) {
        const waypoint = walker.route[walker.routeIndex];
        const tx = waypoint ? waypoint.x : walker.targetX;
        const tz = waypoint ? waypoint.z : walker.targetZ;
        const distance = Math.hypot(tx - walker.x, tz - walker.z);
        const arrived = moveTowards(walker, tx, tz, budget);
        if (!arrived) return false;
        budget -= distance;
        if (!waypoint) return true;
        walker.routeIndex++;
    }
    return isAtTarget(walker);
}

export function isAtTarget(walker: RouteWalker): boolean {
    return (
        walker.routeIndex >= walker.route.length &&
        walker.x === walker.targetX &&
        walker.z === walker.targetZ
    );
}
