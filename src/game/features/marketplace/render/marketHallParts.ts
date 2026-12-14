import type { BufferGeometry } from "three";
import { marketWidth, type MarketLevel } from "@/game/content/buildings";
import { mergeParts } from "@/game/core/render/models/paintGeometry";
import { HALL, HALL_COLORS as C, HALL_STYLES, type HallStyle } from "./marketHallStyle";

/**
 * What every part of the market hall's geometry builds on: the pieces collected per material,
 * and a hall's layout at one level (its size, its canvas and its gable roof), in the hall's own
 * space (`HALL`: x from its middle, z from the counters' line, +z to the customers).
 */

/** One group's merged meshes, by material: painted wood, gold trim and glowing lights. */
export interface HallMeshes {
    readonly wood: BufferGeometry | null;
    readonly gold: BufferGeometry | null;
    readonly glow: BufferGeometry | null;
}

export interface Parts {
    readonly wood: BufferGeometry[];
    readonly gold: BufferGeometry[];
    readonly glow: BufferGeometry[];
}

export const createParts = (): Parts => ({ wood: [], gold: [], glow: [] });

/** Merges each material's pieces into one geometry (null where there are none). */
export function mergeHall(parts: Parts): HallMeshes {
    const of = (list: BufferGeometry[]) => (list.length ? mergeParts(list) : null);
    return { wood: of(parts.wood), gold: of(parts.gold), glow: of(parts.glow) };
}

/** Gold where the hall has gold trim, else painted `instead` with the wood. */
export function trimmed(parts: Parts, style: HallStyle, instead: string) {
    return style.gold ? { list: parts.gold, color: C.gold } : { list: parts.wood, color: instead };
}

/** A slope of roof, from its eave (`baseY` high) up `rise` to its top edge. */
export interface Slope {
    readonly eaveZ: number;
    readonly topZ: number;
    readonly baseY: number;
    readonly rise: number;
}

/** Everything about one hall that the pieces below need. */
export interface Hall {
    readonly market: MarketLevel;
    readonly style: HallStyle;
    readonly sellsLogs: boolean;
    readonly width: number;
    readonly half: number;
    /** The striped canvas over the front, which the sign stands on. */
    readonly canvas: Slope;
    /**
     * The gable roof on top: its front slope (the canvas itself, or upstairs a snowy one) and
     * its back slope, meeting at the ridge, and the front wall it stands on.
     */
    readonly roof: { readonly front: Slope; readonly back: Slope; readonly wallZ: number };
    /** The top of the walls the roof stands on: the hall's, or upstairs. */
    readonly roofBase: number;
    readonly ridgeY: number;
}

/** Turns an x in the market's frame (from the west wall) into the hall's own space. */
export const hallX = (hall: Hall, x: number) => x - hall.half;

/** A slope's height at `z`, between its eave and its top. */
export function slopeY(slope: Slope, z: number): number {
    return slope.baseY + (slope.rise * (slope.eaveZ - z)) / (slope.eaveZ - slope.topZ);
}

/** A slope's tilt about x (tipped down towards its eave, either way), length and normal. */
export function slopeShape(slope: Slope) {
    const run = slope.eaveZ - slope.topZ;
    const angle = Math.sign(run) * Math.atan2(slope.rise, Math.abs(run));
    return {
        angle,
        length: Math.hypot(slope.rise, run),
        ny: Math.cos(angle),
        nz: Math.sin(angle),
        y: slope.baseY + slope.rise / 2,
        z: (slope.eaveZ + slope.topZ) / 2,
    };
}

/** A hall's layout: its canvas, and the gable roof over it or over its upstairs. */
export function describeHall(market: MarketLevel, sellsLogs: boolean): Hall {
    const style = HALL_STYLES[market];
    const width = marketWidth(market);
    const { wallHeight, roofRise, upperFloor } = style;
    const eaveZ = HALL.wallFront + HALL.overhangFront;
    const wallZ = upperFloor ? HALL.upper.frontZ : HALL.wallFront;
    const roofBase = upperFloor ? wallHeight + HALL.upper.height : wallHeight;
    const ridgeZ = (wallZ + HALL.back) / 2;
    const back: Slope = {
        eaveZ: HALL.back - HALL.overhangBack,
        topZ: ridgeZ,
        baseY: roofBase,
        rise: roofRise,
    };
    const canvas: Slope = upperFloor
        ? { eaveZ, topZ: HALL.upper.frontZ, baseY: wallHeight, rise: HALL.upper.canvasRise }
        : { eaveZ, topZ: ridgeZ, baseY: wallHeight, rise: roofRise };
    const front: Slope = upperFloor
        ? { eaveZ: wallZ + HALL.overhangBack, topZ: ridgeZ, baseY: roofBase, rise: roofRise }
        : canvas;
    return {
        market,
        style,
        sellsLogs,
        width,
        half: width / 2,
        canvas,
        roof: { front, back, wallZ },
        roofBase,
        ridgeY: roofBase + roofRise,
    };
}
