import { BOOTHS } from "@/game/content/buildings";
import { MAP_LEVELS, type MapLevel } from "@/game/content/mapLevels";
import { MAP } from "@/game/content/map";
import type { Point } from "@/game/core/math/vec2";

/** A cobbled path: a smooth curve through `points`, `width` metres wide. */
export interface PathDef {
    readonly points: readonly Point[];
    readonly width: number;
}

const { customerRoad, gate, market, storage } = MAP;
const lanesZ = (customerRoad.enterLaneZ + customerRoad.exitLaneZ) / 2;
/** Behind the market stall, clear of its operators' spots. */
const marketWalkZ = 7.5;
const WIDTH = 1.9;

/**
 * Narrow paths to the places that matter and nowhere else: a walk behind the market stall
 * from the docks' shore, with the house door and the storage joining it, and the customers'
 * road in through the gate to their lanes, with a short stretch up to each counter where its queue
 * forms. Everything else stays snow. Visual only: nothing blocks or slows anyone on them. The
 * paths reach the counters of the map level (the market grows east at level 2).
 */
export function pathsFor(level: MapLevel): readonly PathDef[] {
    const booths = Object.values(BOOTHS).filter((booth) => booth.level <= level);
    const { door } = MAP_LEVELS[level].house;
    const lastX = Math.max(...booths.map((booth) => booth.position.x));
    return [
        // Behind the market, from the docks' shore to where the house door's path joins it.
        {
            points: [
                { x: -10.9, z: 3.8 },
                { x: -7.6, z: marketWalkZ },
                { x: -3, z: marketWalkZ + 0.2 },
                { x: Math.max(1.4, lastX + 0.8), z: marketWalkZ },
            ],
            width: WIDTH,
        },
        // The house door down to it.
        {
            points: [
                { x: door.x, z: door.z + 0.4 },
                { x: door.x - 0.2, z: 1.8 },
                { x: 1.4, z: 3.8 },
                { x: 0.9, z: marketWalkZ },
            ],
            width: WIDTH,
        },
        // The storage's pads down to it.
        {
            points: [
                { x: storage.takePads.fish.x + 1.2, z: storage.takePads.fish.z + 0.2 },
                { x: -5.9, z: 1.4 },
                { x: -5.4, z: 3.5 },
                { x: -4.8, z: marketWalkZ + 0.1 },
            ],
            width: WIDTH - 0.2,
        },
        // The customers' road in through the gate, and their lanes along the queues.
        {
            points: [
                { x: gate.x, z: lanesZ + 30 },
                { x: gate.x, z: lanesZ },
            ],
            width: 2.6,
        },
        {
            points: [
                { x: -7.4, z: lanesZ },
                { x: lastX + 1.2, z: lanesZ },
            ],
            width: 2,
        },
        ...booths.map(({ position }) => ({
            points: [
                { x: position.x, z: position.z + market.frontOffsetZ - 0.4 },
                { x: position.x, z: lanesZ },
            ],
            width: 1.6,
        })),
    ];
}
