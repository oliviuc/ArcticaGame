import { BOOTHS } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import type { Point } from "@/game/core/math/vec2";

/** A cobbled path: a smooth curve through `points`, `width` metres wide. */
export interface PathDef {
    readonly points: readonly Point[];
    readonly width: number;
}

const { customerRoad, gate, houseDoor, market, storage } = MAP;
const lanesZ = (customerRoad.enterLaneZ + customerRoad.exitLaneZ) / 2;
/** Behind the booths, clear of their operators' spots. */
const marketWalkZ = 5.3;
const WIDTH = 1.9;

/**
 * Narrow paths to the places that matter and nowhere else: a walk behind the market booths
 * from the docks' shore, with the house door and the storage joining it, and the customers'
 * road in through the gate to their lanes, with a short stretch up to each booth where its queue
 * forms. Everything else stays snow. Visual only: nothing
 * blocks or slows anyone on them.
 */
export const PATHS: readonly PathDef[] = [
    // Behind the booths, from the docks' shore to the last booth.
    {
        points: [
            { x: -10.9, z: 3.8 },
            { x: -7.6, z: marketWalkZ },
            { x: -3, z: marketWalkZ + 0.2 },
            { x: 2.5, z: marketWalkZ },
            { x: 6.8, z: marketWalkZ + 0.2 },
        ],
        width: WIDTH,
    },
    // The house door down to it.
    {
        points: [
            { x: houseDoor.x, z: houseDoor.z + 0.4 },
            { x: houseDoor.x - 0.2, z: 1.8 },
            { x: 1.4, z: 3.8 },
            { x: 0.9, z: marketWalkZ },
        ],
        width: WIDTH,
    },
    // The storage's pads down to it.
    {
        points: [
            { x: storage.takePad.x + 1.2, z: storage.takePad.z + 0.2 },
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
            { x: 7.8, z: lanesZ },
        ],
        width: 2,
    },
    ...Object.values(BOOTHS).map(({ position }) => ({
        points: [
            { x: position.x, z: position.z + market.frontOffsetZ - 0.4 },
            { x: position.x, z: lanesZ },
        ],
        width: 1.6,
    })),
];
