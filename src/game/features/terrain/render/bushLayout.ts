import type { MapLevel } from "@/game/content/mapLevels";
import { MAP } from "@/game/content/map";
import { signedDistance, createConvexPolygon } from "@/game/core/math/convexPolygon";
import { hashNoise } from "@/game/core/random/hashNoise";
import { MAP_SHAPES } from "@/game/features/terrain/mapShapes";

export interface Bush {
    readonly x: number;
    readonly z: number;
    readonly scale: number;
    readonly turn: number;
    /** Berries on it (0 = a plain snowy bush). */
    readonly berries: number;
}

const POND = createConvexPolygon(MAP.pond.shore);

/** Bushes sit this far inside the fence line, where nobody needs to stand. */
const INSET = 0.55;
const SPACING = 3.1;
/** Kept clear of gates and of the lake's shore. */
const GATE_CLEARANCE = MAP.gate.halfWidth + 1.6;
const POND_CLEARANCE = 1.7;

function hash(n: number): number {
    return hashNoise(n, 17.3, 91.9);
}

/**
 * Snowy berry bushes along the inside of the fence, in loose clumps. Deterministic per level, so
 * they are the same on every load.
 */
export function layoutBushes(level: MapLevel): Bush[] {
    const { settlement, gates } = MAP_SHAPES[level];
    const bushes: Bush[] = [];
    const points = settlement.points;
    let carried = 0;
    let n = 0;
    points.forEach((a, i) => {
        const b = points[(i + 1) % points.length] ?? a;
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        // Inward normal (the polygon runs clockwise on screen, so inside is on the right).
        const nx = -(b.z - a.z) / length;
        const nz = (b.x - a.x) / length;
        let t = carried;
        while (t < length) {
            n++;
            const jitter = (hash(n) - 0.5) * 1.6;
            const x = a.x + ((b.x - a.x) * t) / length + nx * (INSET + hash(n + 0.5) * 0.5);
            const z = a.z + ((b.z - a.z) * t) / length + nz * (INSET + hash(n + 0.5) * 0.5);
            t += SPACING + jitter;
            const nearGate = gates.some((g) => Math.hypot(g.x - x, g.z - z) < GATE_CLEARANCE);
            if (nearGate || signedDistance(POND, x, z) < POND_CLEARANCE) continue;
            // Every other spot stays empty, so they read as clumps rather than a hedge.
            if (hash(n + 3) < 0.35) continue;
            bushes.push({
                x,
                z,
                scale: 0.8 + hash(n + 1) * 0.6,
                turn: hash(n + 2) * Math.PI * 2,
                berries: hash(n + 4) < 0.6 ? 3 + Math.floor(hash(n + 5) * 4) : 0,
            });
        }
        carried = t - length;
    });
    return bushes;
}
