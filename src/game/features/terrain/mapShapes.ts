import { MAP } from "@/game/content/map";
import {
    MAP_LEVELS,
    type GateSide,
    type MapLevel,
    type MapLevelDef,
    type Rect,
} from "@/game/content/mapLevels";
import { createConvexPolygon, type ConvexPolygon } from "@/game/core/math/convexPolygon";
import { superellipseOutline } from "@/game/core/math/superellipse";
import { growForest, type Tree } from "./forest";

/** A gate's middle on the fence line, with unit vectors along the fence and out of the settlement. */
export interface GateFrame {
    readonly side: GateSide;
    readonly x: number;
    readonly z: number;
    /** Along the fence (out = along turned a quarter clockwise on screen). */
    readonly alongX: number;
    readonly alongZ: number;
    readonly outX: number;
    readonly outZ: number;
}

/** Everything collision needs about one map level, built once. */
export interface MapShape {
    /** The settlement's outline (the fence runs MAP.fence.offset outside it). */
    readonly settlement: ConvexPolygon;
    readonly world: Rect;
    readonly house: Rect;
    readonly gates: readonly GateFrame[];
    readonly trees: readonly Tree[];
}

/** Fine enough to pass for the curve: within 5 mm of it everywhere. */
const OUTLINE_POINTS = 160;

function frame(side: GateSide, x: number, z: number, alongX: number, alongZ: number): GateFrame {
    return { side, x, z, alongX, alongZ, outX: -alongZ, outZ: alongX };
}

/** The west and east gates sit in the middle of their side; south and north at their own x. */
function gateFrame(def: MapLevelDef, side: GateSide): GateFrame {
    const { center, halfWidth: a, halfDepth: b, exponent } = def.settlement;
    const offset = MAP.fence.offset;
    /** How far north or south of the centre the outline runs at `x`. */
    const depthAt = (x: number) =>
        b * (1 - Math.abs((x - center.x) / a) ** exponent) ** (1 / exponent);
    switch (side) {
        case "south":
            return frame(side, MAP.gate.x, center.z + depthAt(MAP.gate.x) + offset, 1, 0);
        case "west":
            return frame(side, center.x - a - offset, center.z, 0, 1);
        case "north":
            return frame(
                side,
                MAP.gate.northX,
                center.z - depthAt(MAP.gate.northX) - offset,
                -1,
                0,
            );
        case "east":
            return frame(side, center.x + a + offset, center.z, 0, -1);
    }
}

export function getGateFrames(level: MapLevel): readonly GateFrame[] {
    const def = MAP_LEVELS[level];
    return def.gates.map((side) => gateFrame(def, side));
}

function buildShape(level: MapLevel): MapShape {
    const def: MapLevelDef = MAP_LEVELS[level];
    const settlement = createConvexPolygon(superellipseOutline(def.settlement, OUTLINE_POINTS));
    const gates = getGateFrames(level);
    const { center, halfWidth, halfDepth } = def.house;
    return {
        settlement,
        world: def.world,
        house: {
            minX: center.x - halfWidth,
            maxX: center.x + halfWidth,
            minZ: center.z - halfDepth,
            maxZ: center.z + halfDepth,
        },
        gates,
        trees: def.forest ? growForest(def.forest, def.world, settlement, gates) : [],
    };
}

export const MAP_SHAPES: { readonly [L in MapLevel]: MapShape } = {
    1: buildShape(1),
    2: buildShape(2),
};
