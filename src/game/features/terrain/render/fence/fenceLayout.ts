import { MAP } from "@/game/content/map";
import { MAP_LEVELS, type MapLevel } from "@/game/content/mapLevels";
import { superellipseOutline } from "@/game/core/math/superellipse";
import type { Point } from "@/game/core/math/vec2";
import { hashNoise } from "@/game/core/random/hashNoise";
import { getGateFrames } from "@/game/features/terrain/mapShapes";

/**
 * The settlement's palisade, in metres: pointed log stakes held by rails on the inside, a
 * lantern post every few metres, and always-open gates (mapLevels.ts). It follows the rounded
 * outline of the settlement just outside it (MAP.fence.offset); terrain.ts keeps people off it.
 */
export const FENCE = {
    /**
     * Far enough out that the south side, between the camera and the player, only hides feet.
     */
    offset: MAP.fence.offset,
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
    gatePost: { radius: MAP.fence.gatePostRadius, height: 2.9 },
} as const;

/** From the settlement's outline to the fence's outer side. */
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

/**
 * A gate's two posts. From `from` to `to` is the gate's along direction (GateFrame): out of the
 * settlement is that direction turned a quarter clockwise on screen.
 */
export interface FenceGate {
    readonly from: Point;
    readonly to: Point;
}

export interface FenceLayout {
    readonly stakes: readonly FenceStake[];
    /** Every post, each topped by a lantern; each run's first and last are gate posts. */
    readonly posts: readonly FencePost[];
    readonly rails: readonly FenceRail[];
    readonly gates: readonly FenceGate[];
}

/** Points around the outline: dense enough that stakes sit on a smooth curve. */
const OUTLINE_POINTS = 480;

/** The settlement's outline moved FENCE.offset outwards, clockwise from its east end. */
function fenceLine(level: MapLevel): Point[] {
    const outline = superellipseOutline(MAP_LEVELS[level].settlement, OUTLINE_POINTS);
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

/** Distance along the closed path to the point on it nearest (x, z). */
function distanceTo(path: MeasuredPath, x: number, z: number): number {
    let best = Infinity;
    let distance = 0;
    for (let i = 1; i < path.points.length; i++) {
        const a = path.points[i - 1];
        const b = path.points[i];
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const lengthSq = dx * dx + dz * dz || 1;
        const t = Math.min(Math.max(((x - a.x) * dx + (z - a.z) * dz) / lengthSq, 0), 1);
        const gap = Math.hypot(a.x + dx * t - x, a.z + dz * t - z);
        if (gap < best) {
            best = gap;
            distance = (path.at[i - 1] ?? 0) + t * Math.sqrt(lengthSq);
        }
    }
    return distance;
}

/** The piece of the closed path from `from` to `to` (distances along it, wrapping round). */
function stretch(path: MeasuredPath, from: number, to: number): Point[] {
    const end = to > from ? to : to + path.length;
    const points: Point[] = [pointAlong(path, from)];
    for (let lap = 0; lap <= 1; lap++) {
        // The last point closes the loop: it is the first one again.
        for (let i = 0; i < path.points.length - 1; i++) {
            const at = (path.at[i] ?? 0) + lap * path.length;
            const point = path.points[i];
            if (point && at > from && at < end) points.push(point);
        }
    }
    points.push(pointAlong(path, end % path.length));
    return points.map(({ x, z }) => ({ x, z }));
}

function hash(n: number): number {
    return hashNoise(n, 63.7, 19.1);
}

/**
 * Posts, stakes and rails along one run of fence, from one gate post to the next. Returns its
 * first and last posts: the gate posts.
 */
function addRun(layout: MutableLayout, run: MeasuredPath): readonly [FencePost, FencePost] {
    const segments = Math.ceil(run.length / FENCE.post.maxSpacing);
    const postAt: number[] = [];
    const posts: FencePost[] = [];
    for (let i = 0; i <= segments; i++) {
        const distance = (run.length * i) / segments;
        const { radius, height } = i === 0 || i === segments ? FENCE.gatePost : FENCE.post;
        const { x, z } = pointAlong(run, distance);
        postAt.push(distance);
        posts.push({ x, z, radius, height });
    }
    layout.posts.push(...posts);

    const inset = FENCE.stake.radius + FENCE.rail.size / 2;
    for (let i = 0; i < segments; i++) {
        const start = postAt[i] ?? 0;
        const end = postAt[i + 1] ?? start;
        // Stakes spread evenly between the two posts, leaving each post's radius clear.
        const first = start + (posts[i]?.radius ?? 0);
        const free = end - (posts[i + 1]?.radius ?? 0) - first;
        const count = Math.max(Math.round(free / FENCE.stake.spacing), 0);
        for (let k = 0; k < count; k++) {
            const { x, z } = pointAlong(run, first + (free * (k + 0.5)) / count);
            const seed = layout.stakes.length;
            const [low, high] = FENCE.stake.height;
            layout.stakes.push({
                x,
                z,
                height: low + (high - low) * hash(seed * 2),
                turn: hash(seed * 2 + 1) * (Math.PI / 3),
            });
        }
        // Rails in short straight pieces, moved to the inside (on the right, going clockwise).
        const pieces = Math.ceil((end - start) / FENCE.rail.maxLength);
        for (let k = 0; k < pieces; k++) {
            const a = pointAlong(run, start + ((end - start) * k) / pieces);
            const b = pointAlong(run, start + ((end - start) * (k + 1)) / pieces);
            const middle = pointAlong(run, start + ((end - start) * (k + 0.5)) / pieces);
            const inX = -middle.dirZ * inset;
            const inZ = middle.dirX * inset;
            layout.rails.push({
                from: { x: a.x + inX, z: a.z + inZ },
                to: { x: b.x + inX, z: b.z + inZ },
            });
        }
    }
    const first = posts[0];
    const last = posts[posts.length - 1];
    if (!first || !last) throw new Error("A run of fence has no posts");
    return [first, last];
}

interface MutableLayout {
    readonly stakes: FenceStake[];
    readonly posts: FencePost[];
    readonly rails: FenceRail[];
}

/**
 * The fence at one map level: the closed line, cut open at each gate (MAP.gate.halfWidth either
 * side of its middle, measured along the line), with a run of fence between each gate and the
 * next.
 */
function buildLayout(level: MapLevel): FenceLayout {
    const line = fenceLine(level);
    const first = line[0];
    const path = measure(first ? [...line, first] : line);
    const half = MAP.gate.halfWidth;
    // Clockwise order. Along the line distance grows clockwise; a gate's own direction
    // (GateFrame.along) is anticlockwise, so it runs from the post further round to the nearer one.
    const openings = getGateFrames(level)
        .map((gate) => distanceTo(path, gate.x, gate.z))
        .sort((a, b) => a - b);
    const layout: MutableLayout = { stakes: [], posts: [], rails: [] };
    // Run i leaves gate i and ends at gate i + 1.
    const runs = openings.map((middle, i) => {
        const next = openings[(i + 1) % openings.length] ?? middle;
        const from = (middle + half) % path.length;
        const to = (next - half + path.length) % path.length;
        return addRun(layout, measure(stretch(path, from, to)));
    });
    const gates = runs.map(([leaving], i): FenceGate => {
        const [, arriving] = runs[(i + runs.length - 1) % runs.length] ?? [leaving, leaving];
        return { from: leaving, to: arriving };
    });
    return { ...layout, gates };
}

/** Built at load for every level (a few hundred stakes each); only the current one is drawn. */
export const FENCE_LAYOUTS: { readonly [L in MapLevel]: FenceLayout } = {
    1: buildLayout(1),
    2: buildLayout(2),
};
