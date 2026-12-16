import type { Point } from "@/game/core/math/vec2";
import { getGateFrames } from "@/game/features/terrain";

/** Through a gate: this far inside it, and this far out past it into the forest. */
const GATE_INSIDE = 2.5;
const GATE_OUTSIDE = 3;

/** A way through a side gate, so nobody walks through the fence. */
export interface GateWay {
    /** Just inside the gate. */
    readonly inside: Point;
    /** Out past it in the forest. */
    readonly outside: Point;
}

/**
 * The way through the side gate nearest `to` (something out in the forest), at map level 2,
 * where workers go out into the forest.
 */
export function gateWayTowards(to: Point): GateWay {
    let best: GateWay = { inside: to, outside: to };
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const gate of getGateFrames(2)) {
        if (gate.side === "south") continue;
        const distance = Math.hypot(gate.x - to.x, gate.z - to.z);
        if (distance >= bestDistance) continue;
        bestDistance = distance;
        best = {
            inside: { x: gate.x - gate.outX * GATE_INSIDE, z: gate.z - gate.outZ * GATE_INSIDE },
            outside: { x: gate.x + gate.outX * GATE_OUTSIDE, z: gate.z + gate.outZ * GATE_OUTSIDE },
        };
    }
    return best;
}
