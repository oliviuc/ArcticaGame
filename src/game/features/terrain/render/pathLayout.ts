import { cottagePoint, COTTAGES } from "@/game/content/neighborhood";
import {
    BOOTH_IDS,
    boothPosition,
    marketBackCorner,
    marketLaneEntrance,
} from "@/game/content/buildings";
import { MAP_LEVELS, type MapLevel, type PlazaDef } from "@/game/content/mapLevels";
import { MAP } from "@/game/content/map";
import type { Point } from "@/game/core/math/vec2";
import { getGateFrames } from "@/game/features/terrain/mapShapes";

/** A cobbled path: a smooth curve through `points`, `width` metres wide. */
export interface PathDef {
    readonly points: readonly Point[];
    readonly width: number;
}

const { customerRoad, gate, lumberCamp, market, storage, woodYard } = MAP;
const WIDTH = 2.55;

/**
 * The lumber camp's paved yard (map level 2): round the fire, wide enough for the seats, the
 * stumps, the picnic table and the chopping block, and on up to the log crib's plates.
 */
function campYard(): PathDef[] {
    const fire = lumberCamp.center;
    const front = woodYard.center.z + woodYard.halfDepth;
    return [
        {
            points: [
                { x: fire.x - 2.2, z: fire.z - 0.5 },
                { x: fire.x + 0.3, z: fire.z + 0.1 },
            ],
            width: 9.6,
        },
        {
            points: [
                { x: fire.x + 2.5, z: fire.z - 1.5 },
                { x: woodYard.center.x, z: front + 1.4 },
            ],
            width: 5.2,
        },
    ];
}

/**
 * Paths in from the side gates of the bigger settlement (map level 2), each joining the paths
 * of the base: from the north gate past the house to the fish basket's pads (with a branch to the
 * log crib, the lumberjacks' way in), from the east gate past the campsite to the house door's
 * path, and from the west gate past the lumber camp's yard to the north one.
 */
function gatePaths(level: MapLevel): PathDef[] {
    const paths: PathDef[] = [];
    for (const gate of getGateFrames(level)) {
        // Starts at the gate's posts, so it meets the trodden path outside.
        const at = (d: number) => ({ x: gate.x - gate.outX * d, z: gate.z - gate.outZ * d });
        if (gate.side === "north") {
            const fork = { x: gate.x + 0.3, z: -15.6 };
            paths.push(
                {
                    points: [
                        at(0.6),
                        fork,
                        { x: gate.x + 1.2, z: -12.6 },
                        { x: -3.5, z: -9.5 },
                        { x: -3.8, z: -5.6 },
                        { x: -5.4, z: -2.4 },
                        { x: -6.6, z: 0.6 },
                        { x: storage.dropPad.x, z: storage.dropPad.z },
                    ],
                    width: WIDTH,
                },
                {
                    points: [
                        fork,
                        { x: -8, z: -15 },
                        { x: woodYard.center.x + woodYard.halfWidth + 0.6, z: woodYard.center.z },
                    ],
                    width: WIDTH - 0.3,
                },
            );
        } else if (gate.side === "east") {
            paths.push({
                points: [
                    at(0.6),
                    { x: 19, z: -0.2 },
                    { x: 9.2, z: 0.4 },
                    { x: 4.2, z: 0.3 },
                    { x: 2.3, z: 0.6 },
                ],
                width: WIDTH,
            });
        } else if (gate.side === "west") {
            const yardFork = { x: -18.6, z: -4.1 };
            paths.push(
                {
                    points: [
                        at(0.6),
                        { x: -28.2, z: -1.8 },
                        { x: -23.8, z: -3.2 },
                        yardFork,
                        { x: -13.4, z: -4.4 },
                        { x: -11.6, z: -4 },
                        { x: -7.4, z: -3.2 },
                        { x: -5.4, z: -2.4 },
                    ],
                    width: WIDTH,
                },
                {
                    points: [
                        yardFork,
                        { x: lumberCamp.center.x + 1.2, z: lumberCamp.center.z + 3 },
                    ],
                    width: WIDTH - 0.3,
                },
                ...campYard(),
                // The factory apron connects straight to the quarry road.
                { points: [MAP.cannery.dropPad, MAP.cannery.takePad, yardFork], width: 3.1 },
            );
        }
    }
    if (level === 2) {
        const crossroads = { x: 7.2, z: 0.35 };
        const fork = { x: 7.25, z: -6.15 };
        paths.push(
            {
                points: [
                    { x: -4.25, z: -11.8 },
                    { x: 2.1, z: -10.95 },
                    { x: 9, z: -11.1 },
                    { x: 17.9, z: -11.3 },
                    { x: 18.6, z: -6.35 },
                    { x: 18.25, z: -0.25 },
                ],
                width: 2,
            },
            {
                points: [
                    { x: 6.9, z: -11 },
                    fork,
                    crossroads,
                    { x: 6.65, z: 3.2 },
                    { x: 6, z: 6.2 },
                    { x: 3.4, z: 6.4 },
                ],
                width: WIDTH,
            },
            {
                points: [fork, MAP.grill.takePad, MAP.grill.dropPad, { x: 18.45, z: -6.35 }],
                width: 2.8,
            },
            {
                points: [
                    { x: -7, z: 16.5 },
                    { x: -3.8, z: 16.4 },
                    { x: 0, z: 14.7 },
                ],
                width: 1.8,
            },
            {
                points: [
                    { x: -15.8, z: -4.1 },
                    { x: -15.1, z: -1.4 },
                    { x: -14.3, z: 1.7 },
                    { x: -12.4, z: 3.8 },
                ],
                width: 1.8,
            },
            // Straight out of each front door, as far as its lane.
            ...COTTAGES.map((home) => {
                const door = cottagePoint(home, 0, home.depth / 2);
                const reach = (home.lane - door.z) / Math.cos(home.turn);
                return {
                    points: [door, cottagePoint(home, 0, home.depth / 2 + reach)],
                    width: 1.55,
                };
            }),
        );
    }
    return paths;
}

/**
 * The village square's paving: a round of cobbles, joined to the walk round its north side and
 * to the customers' lanes south of it, with a road down its west side from the fish basket to
 * the customers' road.
 */
function plazaPaths({ center, radius }: PlazaDef, walkZ: number, lanesZ: number): PathDef[] {
    return [
        {
            points: [
                { x: center.x - 0.05, z: center.z },
                { x: center.x + 0.05, z: center.z },
            ],
            width: radius * 2,
        },
        {
            points: [
                { x: center.x, z: center.z - radius + 0.6 },
                { x: center.x + 0.2, z: walkZ },
            ],
            width: WIDTH,
        },
        {
            points: [
                { x: center.x, z: center.z + radius - 0.6 },
                { x: center.x - 0.2, z: lanesZ },
            ],
            width: WIDTH,
        },
        // Round the square's west side, from the customers' road up to the fish basket's plates.
        {
            points: [
                { x: gate.x - 0.3, z: lanesZ },
                { x: center.x - radius * 0.55, z: lanesZ - 1.1 },
                { x: center.x - radius - 1.6, z: center.z + radius * 0.55 },
                { x: center.x - radius - 2, z: center.z - 0.6 },
                { x: storage.takePads.fish.x, z: storage.takePads.fish.z + 0.6 },
            ],
            width: WIDTH,
        },
    ];
}

/**
 * The walk from the fish basket's pads round the back of the market hall and in at the west end
 * of its operators' lane, the way the salespeople go, with the house door's path joining it
 * behind the hall. With a village square in the way it goes round the square's north side.
 */
function marketWalk(level: MapLevel): PathDef[] {
    const { house, plaza } = MAP_LEVELS[level];
    const { door } = house;
    const back = marketBackCorner(level);
    const lane = marketLaneEntrance(level);
    const hall = [back, lane, { x: lane.x + 1.4, z: lane.z }];
    const pads = [
        { x: storage.dropPad.x, z: storage.dropPad.z },
        { x: storage.takePads.fish.x, z: storage.takePads.fish.z + 0.6 },
    ];
    if (!plaza) {
        return [
            { points: [...pads, ...hall], width: WIDTH },
            {
                points: [
                    { x: door.x, z: door.z + 1.3 },
                    { x: -1.8, z: 0.1 },
                    { x: -5.6, z: -1.1 },
                    MAP.arrival,
                    { x: -12.9, z: 1.1 },
                    { x: -14, z: 3.5 },
                ],
                width: WIDTH,
            },
            {
                points: [
                    { x: door.x, z: door.z + 0.4 },
                    { x: door.x - 0.2, z: 1.8 },
                    { x: 0.4, z: back.z - 0.9 },
                    { x: back.x + 4, z: back.z - 0.2 },
                    { x: back.x + 0.6, z: back.z },
                ],
                width: WIDTH,
            },
        ];
    }
    const { center, radius, passBasket } = plaza;
    return [
        {
            points: [
                pads[1] ?? passBasket,
                { x: center.x - radius - 0.4, z: passBasket.z + 1 },
                passBasket,
            ],
            width: WIDTH,
        },
        {
            points: [passBasket, { x: center.x + radius - 0.5, z: back.z + 0.2 }, ...hall],
            width: WIDTH,
        },
        {
            points: [
                { x: door.x, z: door.z + 0.4 },
                { x: door.x - 0.1, z: passBasket.z - 1.2 },
                { x: passBasket.x + 0.6, z: passBasket.z },
            ],
            width: WIDTH,
        },
    ];
}

/**
 * Narrow paths to the places that matter and nowhere else: a walk from the fish basket by the
 * docks round the back of the market hall and into its operators' lane, with the house door's
 * path joining it, and the customers' road in through the gate to their lanes, with a short
 * stretch up to each counter where its queue forms. Everything else stays snow. Visual only:
 * nothing blocks or slows anyone on them. The paths follow the market to where it stands at the
 * map level (at level 2 it moves east of the village square).
 */
export function pathsFor(level: MapLevel): readonly PathDef[] {
    const booths = BOOTH_IDS.map((booth) => boothPosition(level, booth));
    const { plaza, marketShift } = MAP_LEVELS[level];
    const lanesZ = (customerRoad.enterLaneZ + customerRoad.exitLaneZ) / 2 + marketShift.z;
    const firstX = Math.min(...booths.map((booth) => booth.x));
    const lastX = Math.max(...booths.map((booth) => booth.x));
    return [
        ...marketWalk(level),
        // The three piers share a waterfront walk from the hiring hut to the basket.
        {
            points: [
                MAP.fisherStop.pad,
                { x: -19.8, z: -0.78 },
                { x: -16.35, z: 0.39 },
                { x: -13.45, z: 2 },
                { x: -11.1, z: 1.14 },
                storage.dropPad,
            ],
            width: 2.05,
        },
        ...gatePaths(level),
        ...(plaza ? plazaPaths(plaza, plaza.passBasket.z, lanesZ) : []),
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
                { x: Math.min(firstX, gate.x) - 1.4, z: lanesZ },
                { x: lastX + 1.2, z: lanesZ },
            ],
            width: 2,
        },
        ...booths.map((position) => ({
            points: [
                { x: position.x, z: position.z + market.frontOffsetZ - 0.4 },
                { x: position.x, z: lanesZ },
            ],
            width: 1.6,
        })),
    ];
}
