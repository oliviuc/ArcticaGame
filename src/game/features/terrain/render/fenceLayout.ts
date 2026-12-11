import { MAP } from "@/game/content/map";
import { superellipseOutline } from "@/game/core/math/superellipse";
import type { Point } from "@/game/core/math/vec2";
import { hashNoise } from "@/game/core/random/hashNoise";

/**
 * The settlement's palisade, in metres: pointed log stakes held by rails on the inside, a
 * lantern post every few metres, and an always-open gate in the middle of the south side
 * (MAP.gate). It follows the rounded outline of the walkable area (MAP.area) just outside it,
 * which already keeps the player in, so it needs no collision of its own.
 */
export const FENCE = {
    /**
     * The fence line runs this far outside the walkable area: clear of the player (radius 0.45),
     * and far enough that the south side, between the camera and the player, only hides feet.
     */
    offset: 1.15,
    stake: {
        radius: 0.2,
        spacing: 0.39,
        /** Height of the round part, [min, max]; the point adds `tip`. */
        height: [1.15, 1.35] as const,
        tip: 0.38,
    },
    /** Straight pieces at most `maxLength` long, so the rails follow the curves. */
    rail: { heights: [0.35, 1] as const, size: 0.12, maxLength: 1.6 },
    post: { radius: 0.26, height: 1.9, maxSpacing: 6.5 },
    gatePost: { radius: 0.32, height: 2.9 },
} as const;

/** From the walkable area to the fence's outer side: the rock walls start beyond this. */
export const FENCE_OUTER_EDGE = FENCE.offset + FENCE.gatePost.radius;

export interface FenceStake extends Point {
    readonly height: number;
    /** Around Y, so neighbouring stakes' facets catch the light differently. */
    readonly turn: number;
}

export interface FencePost extends Point {
    readonly radius: number;
    readonly height: number;
}

/** One straight piece of rail, already moved to the inside of the stakes. */
export interface FenceRail {
    readonly from: Point;
    readonly to: Point;
}

export interface FenceLayout {
    readonly stakes: readonly FenceStake[];
    /** Every post, each topped by a lantern; the first and last are the gate posts. */
    readonly posts: readonly FencePost[];
    readonly rails: readonly FenceRail[];
    /** Centres of the gate posts. */
    readonly gate: { readonly west: Point; readonly east: Point };
}

/** Points around the outline: dense enough that stakes sit on a smooth curve. */
const OUTLINE_POINTS = 480;

/** The walkable area's outline moved FENCE.offset outwards, clockwise from its east end. */
function fenceLine(): Point[] {
    const outline = superellipseOutline(MAP.area, OUTLINE_POINTS);
    return outline.map((p, i) => {
        const prev = outline[(i + outline.length - 1) % outline.length] ?? p;
        const next = outline[(i + 1) % outline.length] ?? p;
        const length = Math.hypot(next.x - prev.x, next.z - prev.z) || 1;
        // Going clockwise on screen, the outside is on the left.
        return {
            x: p.x + ((next.z - prev.z) / length) * FENCE.offset,
            z: p.z - ((next.x - prev.x) / length) * FENCE.offset,
        };
    });
}

/** Where the south side of the closed `line` crosses `x`: the segment index and the point. */
function southCrossing(line: readonly Point[], x: number): { index: number; point: Point } {
    for (let i = 0; i < line.length; i++) {
        const a = line[i];
        const b = line[(i + 1) % line.length];
        if (!a || !b || a.z < MAP.area.center.z || (a.x - x) * (b.x - x) > 0 || a.x === b.x) {
            continue;
        }
        const t = (x - a.x) / (b.x - a.x);
        return { index: i, point: { x, z: a.z + (b.z - a.z) * t } };
    }
    throw new Error("The gate is not on the fence's south side");
}

/** The fence as one open path: from the west gate post all the way round to the east one. */
function fenceRun(): Point[] {
    const line = fenceLine();
    const { gate } = MAP;
    // Clockwise, the south side runs east to west: the east post comes first in `line`.
    const east = southCrossing(line, gate.x + gate.halfWidth);
    const west = southCrossing(line, gate.x - gate.halfWidth);
    return [
        west.point,
        ...line.slice(west.index + 1),
        ...line.slice(0, east.index + 1),
        east.point,
    ];
}

/** A path measured along its length, to place things by distance along it. */
interface MeasuredPath {
    readonly points: readonly Point[];
    /** Distance along the path to each point. */
    readonly at: readonly number[];
    readonly length: number;
}

function measure(points: readonly Point[]): MeasuredPath {
    const at = [0];
    for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        const previous = at[i - 1] ?? 0;
        at.push(a && b ? previous + Math.hypot(b.x - a.x, b.z - a.z) : previous);
    }
    return { points, at, length: at[at.length - 1] ?? 0 };
}

/** The point `distance` along the path, and the unit direction of travel there. */
function pointAlong(path: MeasuredPath, distance: number) {
    let lo = 0;
    let hi = path.at.length - 1;
    while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if ((path.at[mid] ?? 0) <= distance) lo = mid;
        else hi = mid;
    }
    const a = path.points[lo] ?? { x: 0, z: 0 };
    const b = path.points[hi] ?? a;
    const from = path.at[lo] ?? 0;
    const span = (path.at[hi] ?? from) - from || 1;
    const t = Math.min(Math.max((distance - from) / span, 0), 1);
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return {
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        dirX: (b.x - a.x) / length,
        dirZ: (b.z - a.z) / length,
    };
}

function hash(n: number): number {
    return hashNoise(n, 63.7, 19.1);
}

function buildLayout(): FenceLayout {
    const path = measure(fenceRun());
    const segments = Math.ceil(path.length / FENCE.post.maxSpacing);
    const postAt: number[] = [];
    const posts: FencePost[] = [];
    for (let i = 0; i <= segments; i++) {
        const distance = (path.length * i) / segments;
        const { radius, height } = i === 0 || i === segments ? FENCE.gatePost : FENCE.post;
        const { x, z } = pointAlong(path, distance);
        postAt.push(distance);
        posts.push({ x, z, radius, height });
    }

    const stakes: FenceStake[] = [];
    const rails: FenceRail[] = [];
    const inset = FENCE.stake.radius + FENCE.rail.size / 2;
    for (let i = 0; i < segments; i++) {
        const start = postAt[i] ?? 0;
        const end = postAt[i + 1] ?? start;
        // Stakes spread evenly between the two posts, leaving each post's radius clear.
        const first = start + (posts[i]?.radius ?? 0);
        const free = end - (posts[i + 1]?.radius ?? 0) - first;
        const count = Math.max(Math.round(free / FENCE.stake.spacing), 0);
        for (let k = 0; k < count; k++) {
            const { x, z } = pointAlong(path, first + (free * (k + 0.5)) / count);
            const seed = stakes.length;
            const [low, high] = FENCE.stake.height;
            stakes.push({
                x,
                z,
                height: low + (high - low) * hash(seed * 2),
                turn: hash(seed * 2 + 1) * (Math.PI / 3),
            });
        }
        // Rails in short straight pieces, moved to the inside (on the right, going clockwise).
        const pieces = Math.ceil((end - start) / FENCE.rail.maxLength);
        for (let k = 0; k < pieces; k++) {
            const a = pointAlong(path, start + ((end - start) * k) / pieces);
            const b = pointAlong(path, start + ((end - start) * (k + 1)) / pieces);
            const middle = pointAlong(path, start + ((end - start) * (k + 0.5)) / pieces);
            const inX = -middle.dirZ * inset;
            const inZ = middle.dirX * inset;
            rails.push({
                from: { x: a.x + inX, z: a.z + inZ },
                to: { x: b.x + inX, z: b.z + inZ },
            });
        }
    }

    const west = posts[0] ?? { x: 0, z: 0 };
    const east = posts[posts.length - 1] ?? west;
    return { stakes, posts, rails, gate: { west, east } };
}

export const FENCE_LAYOUT: FenceLayout = buildLayout();
