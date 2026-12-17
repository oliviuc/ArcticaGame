import {
    BoxGeometry,
    CylinderGeometry,
    IcosahedronGeometry,
    SphereGeometry,
    type BufferGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
    BOOTH_IDS,
    BOOTHS,
    MARKET_LEVELS,
    marketWidth,
    type BoothId,
    type MarketLevel,
} from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";
import { createDecor, createTower, createVane, VANE_HEIGHT } from "./marketHallDecor";
import {
    createParts,
    describeHall,
    hallX,
    mergeHall,
    slopeY,
    trimmed,
    type Hall,
    type HallMeshes,
    type Parts,
} from "./marketHallParts";
import { addBunting, addFlags, addRoof, addStringLights, type HallBulb } from "./marketHallRoof";
import { HALL, HALL_COLORS as C, HALL_STYLES } from "./marketHallStyle";
import { STOCK_BOARD, stockBoardDrop } from "./marketSign";
import { bayCenterX, logBayCount, SHELF } from "./marketShelves";

/**
 * A market hall at one level, in its own space (`HALL`), in the groups it is built in: the hall
 * itself (deck, counters, shelves, walls, striped roof and what hangs off them), the things
 * standing round it (lamp posts, planters, the porch), and from the gold level the clock tower,
 * built about its foot on the ridge so it can rise out of the roof, with its weather vane.
 */
export interface HallGeometry {
    readonly width: number;
    readonly base: HallMeshes;
    readonly decor: HallMeshes;
    readonly tower: HallMeshes | null;
    readonly towerFoot: readonly [number, number, number];
    readonly vane: BufferGeometry | null;
    readonly vaneAt: readonly [number, number, number];
    /** The sign: its size, and the centre it leans back about. */
    readonly sign: {
        readonly width: number;
        readonly height: number;
        readonly y: number;
        readonly z: number;
        /** How far it leans back from upright. */
        readonly tilt: number;
    };
    /** Soft halos facing the camera round the lanterns and the ice sculpture. */
    readonly halos: BufferGeometry | null;
    /** The string lights' bulbs, west to east (drawn one by one, so they twinkle and chase). */
    readonly bulbs: readonly HallBulb[];
    /** Where each open counter's bell stands (drawn apart, so it can jump and ring). */
    readonly bells: readonly HallBell[];
    /** The hall's highest point (`hallTop`). */
    readonly top: number;
    dispose(): void;
}

/** Planks under the counters and the operators' lane, with a darker front edge. */
function addDeck(parts: Parts, hall: Hall): void {
    const front = HALL.deckFront;
    const back = SHELF.frontZ;
    const count = Math.max(4, Math.round(hall.width / 0.6));
    const plank = hall.width / count;
    for (let i = 0; i < count; i++) {
        const board = new BoxGeometry(plank - 0.02, 0.06, front - back);
        const color = i % 2 === 0 ? C.deck : C.deckAlt;
        const x = -hall.half + plank * (i + 0.5);
        parts.wood.push(placePart(board, color, x, 0.03, (front + back) / 2));
    }
    const edge = new BoxGeometry(hall.width, 0.1, 0.1);
    parts.wood.push(placePart(edge, C.deckEdge, 0, 0.05, front));
}

/** A till on the counter: keys on the operator's side, a lit screen for the customer. */
function addRegister(parts: Parts, hall: Hall, x: number, top: number): void {
    const body = trimmed(parts, hall.style, C.register);
    const box = new RoundedBoxGeometry(0.5, 0.2, 0.42, 2, 0.04);
    body.list.push(placePart(box, body.color, x, top + 0.1, -0.05));
    parts.wood.push(
        placePart(new BoxGeometry(0.36, 0.035, 0.18), C.registerKeys, x, top + 0.215, -0.15),
        placePart(new BoxGeometry(0.06, 0.16, 0.06), C.iron, x, top + 0.28, 0.07),
        placePart(new BoxGeometry(0.34, 0.18, 0.05), C.iron, x, top + 0.42, 0.1, -0.35),
    );
    const screen = new BoxGeometry(0.28, 0.13, 0.02);
    parts.glow.push(placePart(screen, C.screen, x, top + 0.425, 0.13, -0.35));
}

/** A counter's service bell: whose it is and where it stands, in the hall's space. */
export interface HallBell {
    readonly booth: BoothId;
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/** Where the bell of each of the hall's open counters stands, on its top. */
function bellsOf(hall: Hall): HallBell[] {
    const top = HALL.counter.height + 0.07;
    return BOOTH_IDS.filter((booth) => BOOTHS[booth].marketLevel <= hall.market).map((booth) => ({
        booth,
        x: hallX(hall, BOOTHS[booth].position.x - MAP.market.westX) - 0.9,
        y: top,
        z: 0.12,
    }));
}

/** Each open counter: wood with a painted stripe and board seams and a till (its bell: `bellsOf`). */
function addCounters(parts: Parts, hall: Hall): void {
    const { width, depth, height } = HALL.counter;
    const top = height + 0.07;
    const [stripe] = hall.style.stripes;
    const front = depth / 2 + 0.01;
    for (const booth of BOOTH_IDS) {
        const { marketLevel, position } = BOOTHS[booth];
        if (marketLevel > hall.market) continue;
        const x = hallX(hall, position.x - MAP.market.westX);
        const counterTop = new BoxGeometry(width + 0.16, 0.07, depth + 0.14);
        parts.wood.push(
            placePart(new BoxGeometry(width, height, depth), C.counter, x, height / 2, 0),
            placePart(new BoxGeometry(width + 0.04, 0.1, depth + 0.04), C.counterTrim, x, 0.05, 0),
            placePart(counterTop, C.counterTop, x, top - 0.035, 0),
            placePart(new BoxGeometry(width + 0.02, 0.12, 0.03), stripe, x, height - 0.2, front),
        );
        for (const seam of [-width / 4, 0, width / 4]) {
            const board = new BoxGeometry(0.035, height - 0.42, 0.02);
            parts.wood.push(placePart(board, C.counterTrim, x + seam, (height - 0.28) / 2, front));
        }
        addRegister(parts, hall, x + 0.75, top);
    }
}

/**
 * A service bell, bigger than life so its jump reads from the camera: a dome on a base with a
 * knob on top, its origin under its base.
 */
export function createBellGeometry(): BufferGeometry {
    const dome = new SphereGeometry(0.17, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    return mergeParts([
        placePart(new CylinderGeometry(0.2, 0.21, 0.04, 10), C.iron, 0, 0.02, 0),
        placePart(dome, C.bell, 0, 0.04, 0),
        placePart(new SphereGeometry(0.045, 6, 4), C.gold, 0, 0.23, 0),
    ]);
}

/** Ice chunks along a stand's front edge: x as a share of its half width, and radius. */
const ICE_CHUNKS = [
    [-0.85, 0.07],
    [-0.35, 0.06],
    [0.2, 0.075],
    [0.75, 0.06],
] as const;

/** A fish stand: a low step and a high one, each painted along its front and topped with ice. */
function addFishBay(parts: Parts, x: number, bay: number): void {
    const width = MAP.market.bayWidth - 0.08;
    const steps = [
        [SHELF.frontTop, SHELF.frontZ, SHELF.stepZ, C.stand],
        [SHELF.backTop, SHELF.stepZ, SHELF.backZ, C.standAlt],
    ] as const;
    for (const [top, front, back, color] of steps) {
        const depth = front - back;
        const z = (front + back) / 2;
        parts.wood.push(
            placePart(new BoxGeometry(width, top, depth), color, x, top / 2, z),
            placePart(new BoxGeometry(width, 0.09, 0.03), C.standPaint, x, top - 0.08, front),
            placePart(new BoxGeometry(width - 0.12, 0.05, depth - 0.1), C.ice, x, top + 0.005, z),
        );
        for (const slat of [-0.25, 0.25]) {
            const board = new BoxGeometry(0.03, top - 0.22, 0.02);
            parts.wood.push(placePart(board, C.trim, x + slat * width, (top - 0.12) / 2, front));
        }
        ICE_CHUNKS.forEach(([along, radius], i) => {
            const chunk = new IcosahedronGeometry(radius, 0);
            const tint = (i + bay) % 2 === 0 ? C.snow : C.iceChunk;
            const at = x + (along * (width - 0.2)) / 2;
            parts.wood.push(placePart(chunk, tint, at, top + 0.03, front - 0.06, along, i));
        });
    }
}

/** A log rack: a low floor between four tall posts, a lip along its front and a bar on top. */
function addLogBay(parts: Parts, x: number): void {
    const width = MAP.market.bayWidth - 0.08;
    const depth = SHELF.frontZ - SHELF.backZ;
    const z = (SHELF.frontZ + SHELF.backZ) / 2;
    const height = SHELF.rackTop + SHELF.layers.log * 0.35 + 0.15;
    const lipZ = SHELF.frontZ - 0.03;
    parts.wood.push(
        placePart(new BoxGeometry(width, SHELF.rackTop, depth), C.rack, x, SHELF.rackTop / 2, z),
        placePart(new BoxGeometry(width, 0.1, 0.06), C.beam, x, SHELF.rackTop + 0.05, lipZ),
        placePart(new BoxGeometry(width, 0.08, 0.08), C.beam, x, height, SHELF.frontZ - 0.06),
    );
    for (const side of [-1, 1]) {
        for (const postZ of [SHELF.frontZ - 0.06, SHELF.backZ + 0.06]) {
            const post = new CylinderGeometry(0.06, 0.07, height, 6);
            const postX = x + side * (width / 2 - 0.06);
            parts.wood.push(placePart(post, C.post, postX, height / 2, postZ));
        }
    }
}

/** The storage's shelves across the hall, and a low wall beside them at each end. */
function addShelves(parts: Parts, hall: Hall): void {
    const { bays } = MARKET_LEVELS[hall.market];
    const logBays = logBayCount(hall.market, hall.sellsLogs);
    for (let i = 0; i < bays; i++) {
        const x = hallX(hall, bayCenterX(i));
        if (i >= bays - logBays) addLogBay(parts, x);
        else addFishBay(parts, x, i);
    }
    const { sideWall } = MAP.market;
    const depth = SHELF.frontZ - HALL.wallFront;
    const z = (SHELF.frontZ + HALL.wallFront) / 2;
    for (const side of [-1, 1]) {
        const x = side * (hall.half - sideWall / 2);
        const cap = new RoundedBoxGeometry(sideWall + 0.1, 0.1, depth, 2, 0.04);
        parts.wood.push(
            placePart(new BoxGeometry(sideWall, 1.5, depth), C.wallSide, x, 0.75, z),
            placePart(new BoxGeometry(sideWall + 0.06, 0.07, depth + 0.06), C.trim, x, 1.53, z),
            placePart(cap, C.snow, x, 1.6, z),
        );
    }
}

/** Lit windows, with shutters and snow on the sills, in the wall at `z`, centred at `y`. */
function addWindows(parts: Parts, hall: Hall, xs: readonly number[], y: number, z: number): void {
    for (const x of xs) {
        const sillSnow = new RoundedBoxGeometry(0.82, 0.08, 0.16, 2, 0.035);
        parts.wood.push(
            placePart(new BoxGeometry(0.78, 0.66, 0.06), C.trim, x, y, z + 0.03),
            placePart(new BoxGeometry(0.035, 0.5, 0.03), C.trim, x, y, z + 0.08),
            placePart(new BoxGeometry(0.62, 0.035, 0.03), C.trim, x, y, z + 0.08),
            placePart(new BoxGeometry(0.86, 0.08, 0.18), C.trim, x, y - 0.36, z + 0.08),
            placePart(sillSnow, C.snow, x, y - 0.3, z + 0.09),
        );
        for (const side of [-1, 1]) {
            const shutter = new BoxGeometry(0.24, 0.62, 0.04);
            const color = hall.style.stripes[0];
            parts.wood.push(placePart(shutter, color, x + side * 0.53, y, z + 0.05));
        }
        parts.glow.push(placePart(new BoxGeometry(0.62, 0.5, 0.02), C.window, x, y, z + 0.065));
    }
}

/** Banners hanging between pairs of windows: gold bands and a gold medal. */
function addBanners(parts: Parts, hall: Hall, xs: readonly number[], top: number, z: number) {
    for (let i = 0; i + 1 < xs.length; i++) {
        const a = xs[i] ?? 0;
        const b = xs[i + 1] ?? 0;
        // Only between neighbours, not across the sign.
        if (b - a > 2.4) continue;
        const x = (a + b) / 2;
        const y = top - 0.45;
        const banner = new BoxGeometry(0.4, 0.86, 0.03);
        parts.wood.push(
            placePart(banner, hall.style.stripes[0], x, y, z + 0.06),
            placePart(new BoxGeometry(0.52, 0.04, 0.04), C.iron, x, top + 0.02, z + 0.07),
        );
        const medal = new CylinderGeometry(0.11, 0.11, 0.03, 14);
        parts.gold.push(
            placePart(new BoxGeometry(0.4, 0.06, 0.035), C.gold, x, y + 0.32, z + 0.065),
            placePart(new BoxGeometry(0.4, 0.06, 0.035), C.gold, x, y - 0.32, z + 0.065),
            placePart(medal, C.gold, x, y, z + 0.08, Math.PI / 2),
        );
    }
}

/** A planked front wall at `z`, `width` wide, from `from` up to `to`. */
function addPlanks(parts: Parts, width: number, from: number, to: number, z: number): void {
    const rows = Math.ceil((to - from) / 0.3);
    for (let i = 0; i < rows; i++) {
        const plank = new BoxGeometry(width - 0.02, 0.29, 0.06);
        const color = i % 2 === 0 ? C.wall : C.wallAlt;
        const y = Math.min(from + 0.15 + i * 0.3, to - 0.15);
        parts.wood.push(placePart(plank, color, 0, y, z + 0.03));
    }
}

/** Where the upstairs windows go: evenly along the front, either side of the sign. */
function windowSpots(hall: Hall): number[] {
    const clear = signOf(hall).width / 2 + 0.6;
    const end = hall.half - 0.65;
    const count = Math.max(1, Math.floor((end - clear) / 1.55) + 1);
    const step = count > 1 ? (end - clear) / (count - 1) : 0;
    const east = Array.from({ length: count }, (_, i) => clear + step * i);
    return [...east.map((x) => -x).reverse(), ...east];
}

/**
 * Upstairs (from level 3): a storey set back behind the striped canvas, planked, with lit
 * windows either side of the sign and, at the gold level, banners between them.
 */
function addUpperFloor(parts: Parts, hall: Hall): void {
    const { wallHeight } = hall.style;
    const { frontZ, height } = HALL.upper;
    const top = wallHeight + height;
    const width = hall.width - 0.2;
    const depth = frontZ - HALL.back;
    const body = new BoxGeometry(width, height, depth);
    parts.wood.push(placePart(body, C.wallSide, 0, wallHeight + height / 2, frontZ - depth / 2));
    addPlanks(parts, width, wallHeight, top, frontZ);
    for (const side of [-1, 1]) {
        const post = new CylinderGeometry(0.13, 0.15, height, 8);
        const x = side * (width / 2 - 0.1);
        parts.wood.push(placePart(post, C.post, x, wallHeight + height / 2, frontZ));
    }
    const beam = new BoxGeometry(width + 0.2, 0.2, 0.22);
    parts.wood.push(placePart(beam, C.beam, 0, top - 0.1, frontZ));
    if (hall.style.gold) {
        const rail = new BoxGeometry(width + 0.2, 0.05, 0.03);
        parts.gold.push(placePart(rail, C.gold, 0, top - 0.24, frontZ + 0.12));
    }
    const xs = windowSpots(hall);
    const y = top - 0.8;
    addWindows(parts, hall, xs, y, frontZ);
    if (hall.style.banners) addBanners(parts, hall, xs, top - 0.32, frontZ);
}

/** The hall behind the shelves: planked front, log posts and a top beam, and upstairs. */
function addWalls(parts: Parts, hall: Hall): void {
    const { wallHeight: height, upperFloor } = hall.style;
    const { width, half } = hall;
    const depth = HALL.wallFront - HALL.back;
    const z = HALL.wallFront;
    const body = new BoxGeometry(width, height, depth);
    parts.wood.push(placePart(body, C.wallSide, 0, height / 2, z - depth / 2));
    addPlanks(parts, width, 0, height, z);
    const posts = [-half + 0.12, half - 0.12];
    const { bays } = MARKET_LEVELS[hall.market];
    for (let i = 2; i < bays; i += 2) {
        posts.push(hallX(hall, MAP.market.sideWall + i * MAP.market.bayWidth));
    }
    for (const x of posts) {
        const post = new CylinderGeometry(0.15, 0.17, height + 0.05, 8);
        parts.wood.push(placePart(post, C.post, x, (height + 0.05) / 2, z - 0.02));
    }
    const beam = new BoxGeometry(width + 0.24, 0.22, 0.24);
    parts.wood.push(placePart(beam, C.beam, 0, height - 0.11, z - 0.02));
    if (upperFloor) addUpperFloor(parts, hall);
}

/**
 * The name sign's place: the stock board stands on the canvas by the eave and the name sign on
 * top of it, both leaning back to face the camera. Where there is an upstairs they lean less
 * and stand further forward, and the name sign is shorter, so both stay under its roof.
 */
function signOf(hall: Hall): HallGeometry["sign"] {
    const { upperFloor, stars } = hall.style;
    const width = upperFloor ? 4.4 : Math.min(Math.max(hall.width * 0.6, 2.8), 6.6);
    const height = upperFloor ? 1.2 : 1.15 + 0.1 * stars;
    const tilt = upperFloor ? HALL.signTilt.upstairs : HALL.signTilt.plain;
    const footZ = hall.canvas.eaveZ + (upperFloor ? 0.3 : -0.3);
    /** From the stock board's foot up the sign's lean to the name sign's middle. */
    const up = STOCK_BOARD.height / 2 + stockBoardDrop(height);
    const y = slopeY(hall.canvas, footZ) + 0.1 + up * Math.cos(tilt);
    const z = footZ - up * Math.sin(tilt);
    return { width, height, y, z, tilt };
}

/** Two posts from the canvas up behind the signs, leaning with them. */
function addSignPosts(parts: Parts, hall: Hall): void {
    const sign = signOf(hall);
    const sin = Math.sin(sign.tilt);
    const cos = Math.cos(sign.tilt);
    // Measured along the lean from the name sign's middle: from in the canvas to well up it.
    const from = -(STOCK_BOARD.height / 2 + stockBoardDrop(sign.height)) - 0.25;
    const to = sign.height * 0.2;
    const middle = (from + to) / 2;
    const y = sign.y + middle * cos - 0.15 * sin;
    const z = sign.z - middle * sin - 0.15 * cos;
    for (const side of [-1, 1]) {
        const post = new CylinderGeometry(0.07, 0.08, to - from, 7);
        const x = side * sign.width * 0.32;
        parts.wood.push(placePart(post, C.post, x, y, z, -sign.tilt));
    }
}

/** How far in from the hall's east end its clock tower stands, clear of the sign. */
const TOWER_INSET = 1.7;

/** The hall's highest point at `market` level: its ridge or sign, or the vane on its tower. */
export function hallTop(market: MarketLevel): number {
    const hall = describeHall(market, false);
    const { ridgeY } = hall;
    const roof = hall.style.tower ? ridgeY - 0.3 + VANE_HEIGHT + 0.3 : ridgeY + 0.4;
    const sign = signOf(hall);
    return Math.max(roof, sign.y + (sign.height / 2 + 0.13) * Math.cos(sign.tilt));
}

/** Builds the market hall at `market` level, with log racks where the market sells logs. */
export function createHallGeometry(market: MarketLevel, sellsLogs: boolean): HallGeometry {
    const style = HALL_STYLES[market];
    const width = marketWidth(market);
    const hall = describeHall(market, sellsLogs);
    const base = createParts();
    addDeck(base, hall);
    addCounters(base, hall);
    addShelves(base, hall);
    addWalls(base, hall);
    addRoof(base, hall);
    addSignPosts(base, hall);
    const bulbs = style.stringLights ? addStringLights(base, hall) : [];
    if (style.bunting) addBunting(base, hall);
    if (style.flags) addFlags(base, hall);
    const haloParts: BufferGeometry[] = [];
    const meshes = {
        base: mergeHall(base),
        decor: createDecor(hall, haloParts),
        tower: style.tower ? createTower() : null,
        vane: style.tower ? createVane() : null,
        halos: haloParts.length ? mergeParts(haloParts) : null,
        bulbs,
        bells: bellsOf(hall),
    };
    const towerFoot = [hall.half - TOWER_INSET, hall.ridgeY - 0.3, hall.roof.front.topZ] as const;
    return {
        width,
        ...meshes,
        towerFoot,
        vaneAt: [towerFoot[0], towerFoot[1] + VANE_HEIGHT, towerFoot[2]],
        sign: signOf(hall),
        top: hallTop(market),
        dispose() {
            for (const group of [meshes.base, meshes.decor, meshes.tower]) {
                group?.wood?.dispose();
                group?.gold?.dispose();
                group?.glow?.dispose();
            }
            meshes.vane?.dispose();
            meshes.halos?.dispose();
        },
    };
}
