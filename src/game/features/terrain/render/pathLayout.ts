import { BOOTHS } from "@/game/content/buildings";
import { MAP_LEVELS, type MapLevel } from "@/game/content/mapLevels";
import { MAP } from "@/game/content/map";
import type { Point } from "@/game/core/math/vec2";
import { getGateFrames } from "../mapShapes";

/** A cobbled path: a smooth curve through `points`, `width` metres wide. */
export interface PathDef {
    readonly points: readonly Point[];
    readonly width: number;
}

const { customerRoad, gate, market, sawmill, storage, woodYard } = MAP;
const lanesZ = (customerRoad.enterLaneZ + customerRoad.exitLaneZ) / 2;
/** Behind the market stall, clear of its operators' spots. */
const marketWalkZ = 7.5;
const WIDTH = 1.9;

/**
 * Paths in from the side gates of the bigger settlement (map level 2), each joining the paths
 * of the base: from the north gate past the house to the fish basket's pads, from the east gate
 * past the campsite to the house door's path, and from the west gate past the lumber camp to
 * the north one, with branches to the sawmill's and the wood yard's plates.
 */
function gatePaths(level: MapLevel): PathDef[] {
    const paths: PathDef[] = [];
    for (const gate of getGateFrames(level)) {
        // Starts at the gate's posts, so it meets the trodden path outside.
        const at = (d: number) => ({ x: gate.x - gate.outX * d, z: gate.z - gate.outZ * d });
        if (gate.side === "north") {
            paths.push({
                points: [
                    at(0.6),
                    { x: gate.x + 1.2, z: -14 },
                    { x: -3.5, z: -9.5 },
                    { x: -3.8, z: -5.6 },
                    { x: -5.4, z: -2.4 },
                    { x: -6.6, z: 0.6 },
                    { x: storage.dropPad.x, z: storage.dropPad.z },
                ],
                width: WIDTH,
            });
        } else if (gate.side === "east") {
            paths.push({
                points: [
                    at(0.6),
                    { x: 16, z: -0.2 },
                    { x: 9.2, z: 0.4 },
                    { x: 4.2, z: 0.3 },
                    { x: 2.3, z: 0.6 },
                ],
                width: WIDTH,
            });
        } else if (gate.side === "west") {
            const road = { x: -22.5, z: -3.6 };
            const yardFork = { x: -16.4, z: -5.8 };
            paths.push(
                {
                    points: [
                        at(0.6),
                        { x: -28, z: -1.6 },
                        road,
                        yardFork,
                        { x: -11.6, z: -4 },
                        { x: -7.4, z: -3.2 },
                        { x: -5.4, z: -2.4 },
                    ],
                    width: WIDTH,
                },
                {
                    points: [road, { x: sawmill.plotPad.x, z: sawmill.plotPad.z + 0.4 }],
                    width: WIDTH - 0.3,
                },
                {
                    points: [yardFork, { x: woodYard.dropPad.x, z: woodYard.dropPad.z + 1 }],
                    width: WIDTH - 0.3,
                },
            );
        }
    }
    return paths;
}

/**
 * Narrow paths to the places that matter and nowhere else: a walk from the fish basket by the
 * docks to behind the market stall, with the house door's path joining it, and the customers'
 * road in through the gate to their lanes, with a short stretch up to each counter where its queue
 * forms. Everything else stays snow. Visual only: nothing blocks or slows anyone on them. The
 * paths reach the counters of the map level (the market grows east at level 2).
 */
export function pathsFor(level: MapLevel): readonly PathDef[] {
    const booths = Object.values(BOOTHS).filter((booth) => booth.level <= level);
    const { door } = MAP_LEVELS[level].house;
    const lastX = Math.max(...booths.map((booth) => booth.position.x));
    return [
        // From the fish basket's pads, behind the market to where the house door's path joins it.
        {
            points: [
                { x: storage.dropPad.x, z: storage.dropPad.z },
                { x: storage.takePads.fish.x, z: storage.takePads.fish.z + 0.6 },
                { x: -6.4, z: marketWalkZ },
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
        ...gatePaths(level),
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
