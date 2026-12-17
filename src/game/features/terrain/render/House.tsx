"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { MAP_LEVELS, type MapLevel } from "@/game/content/mapLevels";
import { MergedProps, type PropPiece } from "@/game/core/render/models/MergedProps";
import { popScale } from "@/game/core/render/motion/popIn";
import { applySquash } from "@/game/core/render/motion/squash";
import { leavingSize, MAP_TRANSITION } from "@/game/features/terrain/mapTransition";
import type { RevealClock } from "@/game/features/terrain/render/reveal/useMapReveal";

/** Holiday-kit tiles are 2.5 m after normalisation. */
const TILE = 2.5;

type Piece = readonly [id: string, tileX: number, tileZ: number, rotation: number];

/** A half-gable triangle (tall on its local -x edge), optionally mirrored. */
type Gable = readonly [tileX: number, tileZ: number, rotation: number, mirror: boolean];

/**
 * A house built from cabin tiles. Wall pieces sit on a tile's +z edge, so each is rotated to face
 * out (pi: north, -pi/2: west, pi/2: east). A roof slope piece has its ridge on its local -x
 * edge, so the west half is turned around. The front (+z) faces the market.
 */
interface HouseDesign {
    readonly walls: readonly Piece[];
    readonly roof: readonly Piece[];
    readonly gables: readonly Gable[];
    /** The boards in front of the door. */
    readonly porch: PropPiece;
    /** Dressing around it (x, z in metres from the house's centre). */
    readonly extras: readonly PropPiece[];
}

/**
 * Level 1: a plain 2 x 1 tile hut. One window, no chimney, an old plank doorstep. Its front is
 * where the cabin's will be, so the door never moves.
 */
const HUT: HouseDesign = {
    walls: [
        ["cabin-doorway", 0.5, 0, 0],
        ["cabin-window-a", -0.5, 0, 0],
        ["cabin-wall", -0.5, 0, Math.PI],
        ["cabin-wall", 0.5, 0, Math.PI],
        ["cabin-wall", -0.5, 0, -Math.PI / 2],
        ["cabin-wall", 0.5, 0, Math.PI / 2],
        ["cabin-corner", -0.5, 0, 0],
        ["cabin-corner", 0.5, 0, Math.PI / 2],
        ["cabin-corner", 0.5, 0, Math.PI],
        ["cabin-corner", -0.5, 0, -Math.PI / 2],
    ],
    roof: [
        ["cabin-roof-snow", -0.5, 0, Math.PI],
        ["cabin-roof-snow", 0.5, 0, 0],
    ],
    gables: [
        [0.5, 0, 0, false],
        [-0.5, 0, 0, true],
        [-0.5, 0, Math.PI, false],
        [0.5, 0, Math.PI, true],
    ],
    porch: { id: "floor-old", x: 0.5 * TILE, z: 0.75 * TILE, scale: [0.8, 1, 0.5] },
    extras: [],
};

/**
 * Level 2: a 2 x 2 tile log cabin with windows, a chimney and a snowy porch, dressed like a home:
 * a lantern either side of the door, a bench under the window, a barrel and a crate by the west wall and a snow pile by the east one.
 */
const CABIN: HouseDesign = {
    walls: [
        ["cabin-doorway", 0.5, 0.5, 0],
        ["cabin-window-a", -0.5, 0.5, 0],
        ["cabin-wall", -0.5, -0.5, Math.PI],
        ["cabin-wall", 0.5, -0.5, Math.PI],
        ["cabin-window-a", -0.5, -0.5, -Math.PI / 2],
        ["cabin-wall", -0.5, 0.5, -Math.PI / 2],
        ["cabin-window-a", 0.5, 0.5, Math.PI / 2],
        ["cabin-wall", 0.5, -0.5, Math.PI / 2],
        ["cabin-corner", -0.5, 0.5, 0],
        ["cabin-corner", 0.5, 0.5, Math.PI / 2],
        ["cabin-corner", 0.5, -0.5, Math.PI],
        ["cabin-corner", -0.5, -0.5, -Math.PI / 2],
    ],
    roof: [
        ["cabin-roof-snow", -0.5, -0.5, Math.PI],
        ["cabin-roof-snow", -0.5, 0.5, Math.PI],
        ["cabin-roof-snow-chimney", 0.5, -0.5, 0],
        ["cabin-roof-snow", 0.5, 0.5, 0],
    ],
    gables: [
        [0.5, 0.5, 0, false],
        [-0.5, 0.5, 0, true],
        [-0.5, -0.5, Math.PI, false],
        [0.5, -0.5, Math.PI, true],
    ],
    porch: { id: "floor-wood-snow", x: 0.5 * TILE, z: 1.2 * TILE, scale: [1, 1, 0.6] },
    extras: [
        { id: "lantern", x: 0.15, z: 3.5 },
        { id: "lantern", x: 2.35, z: 3.5 },
        { id: "bench", x: -1.25, z: 3.15, rotation: Math.PI },
        { id: "barrel", x: -3.3, z: 1.7 },
        { id: "box", x: -3.4, z: 0.7, rotation: 0.4 },
        // By the east wall, behind the backpack plate: in front of it, it would hide the plate.
        { id: "snow-pile", x: 3.7, z: -0.9, rotation: 0.6 },
    ],
};

const DESIGNS: { readonly [L in MapLevel]: HouseDesign } = { 1: HUT, 2: CABIN };

function buildHouse(level: MapLevel): PropPiece[] {
    const { center } = MAP_LEVELS[level].house;
    const design = DESIGNS[level];
    const at = ([id, tileX, tileZ, rotation]: Piece, y = 0): PropPiece => ({
        id,
        x: center.x + tileX * TILE,
        y,
        z: center.z + tileZ * TILE,
        rotation,
    });
    return [
        ...design.walls.map((piece) => at(piece)),
        ...design.gables.map(([tileX, tileZ, rotation, mirror]) => ({
            ...at(["cabin-wall-roof", tileX, tileZ, rotation], TILE),
            scale: [mirror ? -1 : 1, 1, 1] as const,
        })),
        ...design.roof.map((piece) => at(piece, TILE)),
        { ...design.porch, x: center.x + design.porch.x, z: center.z + design.porch.z },
        ...design.extras.map((piece) => ({
            ...piece,
            x: center.x + piece.x,
            z: center.z + piece.z,
        })),
    ];
}

const HOUSES: { readonly [L in MapLevel]: readonly PropPiece[] } = {
    1: buildHouse(1),
    2: buildHouse(2),
};

/** How big the house is `clock.elapsed` seconds into the map's transition. */
function houseSize(clock: RevealClock, center: { x: number; z: number }, leaving: boolean) {
    if (!leaving) {
        // The first thing of the new map, at the start of the placing.
        return popScale((clock.elapsed - MAP_TRANSITION.placeStart) / MAP_TRANSITION.house);
    }
    const distance = Math.hypot(center.x - clock.originX, center.z - clock.originZ);
    return leavingSize(clock.elapsed, distance, clock.leaveReach);
}

/**
 * The settlement's main building at the top of the map: a hut, upgraded to a log cabin with the
 * map. Merged into a few draw calls; see-through around the player when they walk behind it.
 * When the map grows the hut squashes away into the ground (`leaving`), and once the ground is
 * clear the cabin springs up out of a squashed heap (mapTransition.ts).
 */
export function House({
    level,
    reveal,
    leaving = false,
}: {
    level: MapLevel;
    reveal: RevealClock;
    leaving?: boolean;
}) {
    const group = useRef<Group>(null);
    const { center } = MAP_LEVELS[level].house;
    useFrame(() => {
        if (group.current) applySquash(group.current, houseSize(reveal, center, leaving));
    });
    return (
        <group position={[center.x, 0, center.z]}>
            <group ref={group}>
                <group position={[-center.x, 0, -center.z]}>
                    <MergedProps pieces={HOUSES[level]} seeThrough />
                </group>
            </group>
        </group>
    );
}
