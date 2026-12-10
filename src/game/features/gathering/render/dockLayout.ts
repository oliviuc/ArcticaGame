import { GATHER_SPOTS, type GatherSpotId } from "@/game/content/gatherSpots";
import { keysOf } from "@/game/core/records";
import type { PropPiece } from "@/game/core/render/MergedProps";

interface Vec3 {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** Where a dock's parts go, derived from its spot (where the fisher stands and the hole). */
export interface DockPose {
    /** Rotation around Y that faces the water (0 faces +z). */
    readonly heading: number;
    /** Unit vector from the shore out over the water. */
    readonly outX: number;
    readonly outZ: number;
    /** The fishing rod, resting in a holder at the fisher's right hand. */
    readonly rodButt: Vec3;
    readonly rodTip: Vec3;
}

/** Plank sizes and offsets, in metres along the dock from where the fisher stands. */
const DOCK = {
    /** Two old-floor tiles (1.35 m each) end to end: from 0.8 m behind the fisher out over the water. */
    plankCentres: [-0.1, 1.25],
    plankWidthScale: 1.05,
    /** Plank tops sit just above the snow. */
    plankY: -0.09,
    rodButt: { along: 0.75, right: 0.45, y: 0.12 },
    rodTip: { along: 2.25, right: 0.15, y: 1.75 },
    /** A barrel on the shore beside the dock, on the fisher's left. */
    barrel: { along: -0.35, left: 1.4 },
} as const;

export function dockPose(spot: GatherSpotId): DockPose {
    const { position, source } = GATHER_SPOTS[spot];
    const dx = source.x - position.x;
    const dz = source.z - position.z;
    const length = Math.hypot(dx, dz) || 1;
    const outX = dx / length;
    const outZ = dz / length;
    // Facing (outX, outZ), the right hand is towards (-outZ, outX).
    const at = (along: number, right: number, y: number): Vec3 => ({
        x: position.x + outX * along - outZ * right,
        y,
        z: position.z + outZ * along + outX * right,
    });
    const { rodButt, rodTip } = DOCK;
    return {
        heading: Math.atan2(outX, outZ),
        outX,
        outZ,
        rodButt: at(rodButt.along, rodButt.right, rodButt.y),
        rodTip: at(rodTip.along, rodTip.right, rodTip.y),
    };
}

/** Planks, rod holders and barrels for every dock, merged into one static mesh. */
function dockPieces(): PropPiece[] {
    const pieces: PropPiece[] = [];
    for (const spot of keysOf(GATHER_SPOTS)) {
        const { position } = GATHER_SPOTS[spot];
        const pose = dockPose(spot);
        for (const along of DOCK.plankCentres) {
            pieces.push({
                id: "floor-old",
                x: position.x + pose.outX * along,
                z: position.z + pose.outZ * along,
                y: DOCK.plankY,
                rotation: pose.heading,
                scale: [DOCK.plankWidthScale, 1, 1],
            });
        }
        pieces.push({
            id: "box",
            x: pose.rodButt.x,
            z: pose.rodButt.z,
            y: 0.04,
            rotation: pose.heading,
            scale: 0.35,
        });
        const { along, left } = DOCK.barrel;
        pieces.push({
            id: "barrel",
            x: position.x + pose.outX * along + pose.outZ * left,
            z: position.z + pose.outZ * along - pose.outX * left,
            rotation: pose.heading,
        });
    }
    return pieces;
}

export const DOCK_PIECES: readonly PropPiece[] = dockPieces();
