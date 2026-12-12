import { describe, expect, it } from "vitest";
import type { Point } from "@/game/core/math/vec2";
import { createConvexPolygon, signedDistance } from "@/game/core/math/convexPolygon";
import { superellipseOutline } from "@/game/core/math/superellipse";
import { BALANCE } from "./balance";
import { BOOTH_IDS, BOOTH_TYPE, BOOTHS, CONSTRUCTION_IDS, SAWMILL, STORAGE } from "./buildings";
import { CASH_PILES } from "./cashPiles";
import { GATHER_SPOT_IDS, GATHER_SPOTS } from "./gatherSpots";
import { MAP, toBuildingFrame } from "./map";
import { MAP_LEVEL_IDS, MAP_LEVELS, type Rect } from "./mapLevels";
import { PURCHASE_IDS, PURCHASES, type PurchaseId } from "./purchases";
import { RESOURCE_IDS, RESOURCES } from "./resources";
import { TUTORIAL_LOGS } from "./tutorial";
import { WORKER_IDS, WORKER_TYPES, WORKERS, type WorkerDef } from "./workers";

describe("level 1 content", () => {
    it("costs $1,250 in total to complete, i.e. 250 fish", () => {
        // The house upgrade is not needed to complete it.
        const completesLevel = (id: PurchaseId) => {
            const { effect } = PURCHASES[id];
            // Counters and staff of a later map level are extras, not part of level 1.
            if (effect.kind === "hire") return WORKERS[effect.worker].level === 1;
            return effect.kind === "build" && BOOTHS[effect.booth].level === 1;
        };
        const total = PURCHASE_IDS.filter(completesLevel).reduce(
            (sum, id) => sum + PURCHASES[id].cost,
            0,
        );
        expect(total).toBe(1250);
        expect(total / RESOURCES.fish.sellPrice).toBe(250);
    });

    it("has a purchase for every employee and every booth that isn't free", () => {
        const effects = PURCHASE_IDS.map((id) => PURCHASES[id].effect);
        for (const worker of WORKER_IDS) {
            expect(effects.filter((e) => e.kind === "hire" && e.worker === worker)).toHaveLength(1);
        }
        for (const booth of BOOTH_IDS) {
            const bought = effects.filter((e) => e.kind === "build" && e.booth === booth);
            expect(bought).toHaveLength(BOOTHS[booth].initiallyBuilt ? 0 : 1);
        }
    });

    it("has fishermen catch one fish at a time up to 10, lumberjacks carry 10 logs and counters hold 40 fish", () => {
        expect(WORKER_TYPES.fisherman).toMatchObject({ catchAmount: 1, capacity: 10 });
        expect(WORKER_TYPES.lumberjack.capacity).toBe(10);
        expect(BOOTH_TYPE.capacity.fish).toBe(40);
    });

    it("gives every fisherman its own dock and storage slot, one per dock", () => {
        const fishermen = WORKER_IDS.flatMap((id) => {
            const def = WORKERS[id];
            return def.type === "fisherman" ? [def] : [];
        });
        const spots = fishermen.map((f) => f.spot);
        expect(new Set(spots).size).toBe(spots.length);
        expect([...spots].sort()).toEqual(GATHER_SPOT_IDS.sort());
        expect(new Set(fishermen.map((f) => f.storageSlot)).size).toBe(fishermen.length);
        for (const f of fishermen) expect(MAP.storage.gathererSlots[f.storageSlot]).toBeDefined();
    });

    it("keeps fishing spots, their hiring pads and other pads apart", () => {
        const spots = GATHER_SPOT_IDS.map((id) => GATHER_SPOTS[id]);
        for (const [i, a] of spots.entries()) {
            for (const b of spots.slice(i + 1)) {
                const gap = Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
                expect(gap).toBeGreaterThan(a.radius + b.radius);
            }
            // Standing on a pad must not also fish, and fishing must not also pay.
            for (const id of PURCHASE_IDS) {
                const pad = PURCHASES[id];
                const gap = Math.hypot(
                    pad.position.x - a.position.x,
                    pad.position.z - a.position.z,
                );
                expect(gap).toBeGreaterThan(a.radius + pad.radius);
            }
        }
    });

    it("gives every salesperson its own booth and storage slot", () => {
        const sellers = WORKER_IDS.flatMap((id) => {
            const def = WORKERS[id];
            return def.type === "salesperson" ? [def] : [];
        });
        expect(new Set(sellers.map((s) => s.booth)).size).toBe(sellers.length);
        expect(new Set(sellers.map((s) => s.storageSlot)).size).toBe(sellers.length);
        for (const s of sellers) expect(MAP.storage.sellerSlots[s.storageSlot]).toBeDefined();
    });

    it("only requires purchases that exist and never itself", () => {
        for (const id of PURCHASE_IDS) {
            for (const requirement of PURCHASES[id].requires) {
                if ("purchase" in requirement) {
                    expect(PURCHASES[requirement.purchase]).toBeDefined();
                    expect(requirement.purchase).not.toBe(id);
                }
            }
        }
    });

    it("puts each fisherman's chair on the shore behind their dock, clear of every pad", () => {
        const pond = createConvexPolygon(MAP.pond.shore);
        for (const id of GATHER_SPOT_IDS) {
            const { chair, position } = GATHER_SPOTS[id];
            expect(signedDistance(pond, chair.x, chair.z)).toBeGreaterThan(0.5);
            expect(Math.hypot(chair.x - position.x, chair.z - position.z)).toBeLessThan(2);
            // A hire plate near it is its own fisherman's, gone once the chair shows.
            for (const purchase of PURCHASE_IDS) {
                const { position: pad, radius, effect } = PURCHASES[purchase];
                const hired: WorkerDef | null =
                    effect.kind === "hire" ? WORKERS[effect.worker] : null;
                if (hired?.type === "fisherman" && hired.spot === id) continue;
                expect(Math.hypot(chair.x - pad.x, chair.z - pad.z)).toBeGreaterThan(radius + 0.5);
            }
        }
    });

    it("has a convex pond", () => {
        const shore = MAP.pond.shore;
        const turns = shore.map((a, i) => {
            const b = shore[(i + 1) % shore.length] ?? a;
            const c = shore[(i + 2) % shore.length] ?? a;
            return Math.sign((b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x));
        });
        expect(new Set(turns).size).toBe(1);
    });

    it("starts and ends the customers' road outside the map, in line with the gate", () => {
        const { gate, customerRoad } = MAP;
        for (const level of MAP_LEVEL_IDS) {
            const { world } = MAP_LEVELS[level];
            expect(gate.x - gate.halfWidth).toBeGreaterThan(world.minX);
            expect(gate.x + gate.halfWidth).toBeLessThan(world.maxX);
            for (const end of [customerRoad.entrance, customerRoad.exit]) {
                expect(Math.abs(end.x - gate.x)).toBeLessThan(gate.halfWidth);
                expect(end.z).toBeGreaterThan(world.maxZ);
            }
        }
    });

    it("places fishing spots, pads and customer lanes inside the walkable area", () => {
        const area = createConvexPolygon(superellipseOutline(MAP_LEVELS[1].settlement, 160));
        const reach = BALANCE.player.radius;
        for (const id of GATHER_SPOT_IDS) {
            const { x, z } = GATHER_SPOTS[id].position;
            expect(signedDistance(area, x, z)).toBeLessThan(-reach);
        }
        for (const id of PURCHASE_IDS) {
            // Buildings and staff bought at level 2 are checked against that level's settlement below.
            const { effect } = PURCHASES[id];
            if (effect.kind === "construct") continue;
            if (effect.kind === "hire" && WORKERS[effect.worker].level !== 1) continue;
            const { x, z } = PURCHASES[id].position;
            expect(signedDistance(area, x, z)).toBeLessThan(-reach);
        }
        // Customers walk the lanes between every booth and the gate.
        const { enterLaneZ, exitLaneZ } = MAP.customerRoad;
        for (const booth of BOOTH_IDS) {
            const { x } = BOOTHS[booth].position;
            const laneX = x + MAP.market.exitLaneOffsetX;
            expect(signedDistance(area, x, enterLaneZ)).toBeLessThan(-reach);
            expect(signedDistance(area, laneX, exitLaneZ)).toBeLessThan(-reach);
        }
    });

    it("gives the market's counters one shared cash pile, clear of pads and inside the map", () => {
        const piles = [...new Set(BOOTH_IDS.map((id) => BOOTHS[id].cashPile))];
        expect(piles).toHaveLength(1);
        const bounds = MAP_LEVELS[1].world;
        const reach = BALANCE.cash.collectRadius;
        for (const pile of piles) {
            const { x, z } = CASH_PILES[pile].position;
            expect(x - reach).toBeGreaterThan(bounds.minX);
            expect(x + reach).toBeLessThan(bounds.maxX);
            // Standing on a pad or behind a counter must not also collect cash.
            for (const id of PURCHASE_IDS) {
                const pad = PURCHASES[id];
                const gap = Math.hypot(pad.position.x - x, pad.position.z - z);
                expect(gap).toBeGreaterThan(reach + pad.radius);
            }
            for (const booth of BOOTH_IDS) {
                const { position } = BOOTHS[booth];
                const operator = { x: position.x, z: position.z + MAP.market.operatorOffsetZ };
                const gap = Math.hypot(operator.x - x, operator.z - z);
                expect(gap).toBeGreaterThan(reach + MAP.market.operatorZoneRadius);
            }
        }
    });
});

function isInside(box: Rect, x: number, z: number, margin: number): boolean {
    return (
        x > box.minX - margin &&
        x < box.maxX + margin &&
        z > box.minZ - margin &&
        z < box.maxZ + margin
    );
}

describe("map levels", () => {
    it("only grow: each settlement and world holds the one before", () => {
        for (let i = 1; i < MAP_LEVEL_IDS.length; i++) {
            const smaller = MAP_LEVELS[MAP_LEVEL_IDS[i - 1] ?? 1];
            const bigger = MAP_LEVELS[MAP_LEVEL_IDS[i] ?? 1];
            const outline = createConvexPolygon(superellipseOutline(bigger.settlement, 160));
            for (const { x, z } of superellipseOutline(smaller.settlement, 160)) {
                // Both outlines are 160-point polygons, a few millimetres off their curves.
                expect(signedDistance(outline, x, z)).toBeLessThan(0.02);
            }
            expect(bigger.world.minX).toBeLessThanOrEqual(smaller.world.minX);
            expect(bigger.world.maxX).toBeGreaterThanOrEqual(smaller.world.maxX);
            expect(bigger.world.minZ).toBeLessThanOrEqual(smaller.world.minZ);
            // The south edge never moves: the market and the customers' road stay put.
            expect(bigger.world.maxZ).toBe(smaller.world.maxZ);
        }
    });

    it("keeps every settlement inside its world, with the south gate in every one", () => {
        for (const level of MAP_LEVEL_IDS) {
            const { settlement, world, gates } = MAP_LEVELS[level];
            for (const { x, z } of superellipseOutline(settlement, 160)) {
                expect(isInside(world, x, z, 1e-6)).toBe(true);
            }
            expect(gates).toContain("south");
        }
    });

    it("grows the house backwards from its door, clear of pads and storage", () => {
        const { storage } = MAP;
        const reach = BALANCE.player.radius;
        for (const level of MAP_LEVEL_IDS) {
            const { center, door, halfWidth, halfDepth } = MAP_LEVELS[level].house;
            const box = {
                minX: center.x - halfWidth,
                maxX: center.x + halfWidth,
                minZ: center.z - halfDepth,
                maxZ: center.z + halfDepth,
            };
            // The door is just in front of the house, at every level, under its front.
            expect(door.z - box.maxZ).toBeGreaterThan(0);
            expect(door.z - box.maxZ).toBeLessThan(reach + 0.1);
            expect(Math.abs(door.x - center.x)).toBeLessThan(halfWidth);
            for (const id of PURCHASE_IDS) {
                const { x, z } = PURCHASES[id].position;
                expect(isInside(box, x, z, PURCHASES[id].radius)).toBe(false);
            }
            for (const pad of [storage.dropPad, ...Object.values(storage.takePads)]) {
                expect(isInside(box, pad.x, pad.z, storage.padRadius)).toBe(false);
            }
        }
    });
});

describe("level 2 content", () => {
    it("puts the wood yard beside the sawmill, apart, their pads clear of both and of each other", () => {
        const { sawmill, woodYard } = MAP;
        // Each measured in its own turned frame, where it stands square around the origin.
        const mill = {
            at: (p: Point) => toBuildingFrame(p, sawmill.center, sawmill.angle),
            ...sawmill,
        };
        const yard = {
            at: (p: Point) => toBuildingFrame(p, woodYard.center, woodYard.angle),
            ...woodYard,
        };
        const near = (box: typeof mill | typeof yard, p: Point, margin: number) => {
            const { x, z } = box.at(p);
            return Math.abs(x) < box.halfWidth + margin && Math.abs(z) < box.halfDepth + margin;
        };
        const corners = (b: typeof mill | typeof yard): Point[] =>
            (
                [
                    [-1, -1],
                    [1, -1],
                    [-1, 1],
                    [1, 1],
                ] as const
            ).map(([sx, sz]) => {
                const lx = sx * b.halfWidth;
                const lz = sz * b.halfDepth;
                const cos = Math.cos(b.angle);
                const sin = Math.sin(b.angle);
                return { x: b.center.x + lx * cos + lz * sin, z: b.center.z - lx * sin + lz * cos };
            });
        // A walkable gap between them, but side by side.
        const gap = BALANCE.player.radius * 2;
        for (const corner of corners(mill)) expect(near(yard, corner, gap)).toBe(false);
        for (const corner of corners(yard)) expect(near(mill, corner, gap)).toBe(false);
        const apart = Math.hypot(yard.center.x - mill.center.x, yard.center.z - mill.center.z);
        expect(apart).toBeLessThan(mill.halfWidth + yard.halfWidth + 2.5);
        const yardPads = [woodYard.dropPad, woodYard.takePads.log, woodYard.takePads.plank];
        const millPads = [sawmill.inputPad, sawmill.outputPad];
        for (const pad of yardPads) {
            expect(near(yard, pad, woodYard.padRadius)).toBe(false);
            expect(near(mill, pad, woodYard.padRadius)).toBe(false);
            for (const other of [...yardPads, ...millPads]) {
                if (other === pad) continue;
                const apart = Math.hypot(pad.x - other.x, pad.z - other.z);
                expect(apart).toBeGreaterThanOrEqual(woodYard.padRadius * 2);
            }
        }
        for (const resource of ["log", "plank"] as const) {
            expect(near(yard, woodYard.piles[resource], 0)).toBe(true);
        }
    });

    it("trades fish, logs and planks, every good made somewhere that can be built", () => {
        expect(MAP_LEVELS[1].goods).toEqual(["fish"]);
        expect(MAP_LEVELS[2].goods).toEqual(["fish", "log", "plank"]);
        for (const level of MAP_LEVEL_IDS) {
            for (const resource of MAP_LEVELS[level].goods) {
                expect(STORAGE.capacity[resource]).toBeGreaterThan(0);
                expect(BALANCE.customers.orderShares[resource]).toBeGreaterThan(0);
            }
        }
        expect(STORAGE.capacity).toMatchObject({ log: 200, plank: 200 });
        for (const resource of RESOURCE_IDS) {
            const { madeAt } = RESOURCES[resource] as { madeAt?: string };
            if (madeAt) expect(CONSTRUCTION_IDS).toContain(madeAt);
        }
    });

    it("builds the sawmill for logs and money, only on the bigger map", () => {
        const constructions = PURCHASE_IDS.filter(
            (id) => PURCHASES[id].effect.kind === "construct",
        );
        expect(constructions).toEqual(["sawmill"]);
        for (const id of PURCHASE_IDS) {
            // Only constructions are paid in materials.
            if (PURCHASES[id].materials) expect(constructions).toContain(id);
        }
        const { materials, requires } = PURCHASES.sawmill;
        expect(materials).toEqual({ resource: "log", amount: 30 });
        expect(requires).toEqual([{ purchase: "house_level_2" }]);
        // The tutorial's logs come from whole trees and fit in one bag.
        expect(TUTORIAL_LOGS % BALANCE.forest.logsPerTree).toBe(0);
        expect(TUTORIAL_LOGS).toBeLessThanOrEqual(BALANCE.player.carryCapacity);
        expect(SAWMILL.planksPerLog).toBe(2);
        expect(BALANCE.forest.logsPerTree).toBe(2);
    });

    it("keeps the sawmill, the wood yard, their plates and the plot inside the level 2 settlement, clear of the house", () => {
        const { sawmill, woodYard } = MAP;
        const settlement = createConvexPolygon(superellipseOutline(MAP_LEVELS[2].settlement, 160));
        const points = [
            sawmill.inputPad,
            sawmill.outputPad,
            PURCHASES.sawmill.position,
            woodYard.dropPad,
            ...woodYard.sellerSlots,
        ];
        // The corners of both turned buildings.
        for (const b of [sawmill, woodYard]) {
            const cos = Math.cos(b.angle);
            const sin = Math.sin(b.angle);
            for (const [sx, sz] of [
                [-1, -1],
                [1, -1],
                [-1, 1],
                [1, 1],
            ] as const) {
                const lx = sx * b.halfWidth;
                const lz = sz * b.halfDepth;
                points.push({
                    x: b.center.x + lx * cos + lz * sin,
                    z: b.center.z - lx * sin + lz * cos,
                });
            }
        }
        for (const point of points) {
            expect(signedDistance(settlement, point.x, point.z)).toBeLessThan(-1);
        }
        // Plates stand in front of their building (south in its frame), apart from each other.
        for (const pad of [sawmill.inputPad, sawmill.outputPad]) {
            const { z } = toBuildingFrame(pad, sawmill.center, sawmill.angle);
            expect(z - sawmill.padRadius).toBeGreaterThanOrEqual(sawmill.halfDepth - 0.3);
        }
        expect(
            Math.hypot(
                sawmill.inputPad.x - sawmill.outputPad.x,
                sawmill.inputPad.z - sawmill.outputPad.z,
            ),
        ).toBeGreaterThan(2 * sawmill.padRadius);
        const house = MAP_LEVELS[2].house;
        expect(sawmill.center.x + sawmill.halfWidth + 1).toBeLessThan(
            house.center.x - house.halfWidth,
        );
    });

    it("hires at most two lumberjacks after the sawmill, each with its own rest spot and yard slot", () => {
        const lumberjacks = WORKER_IDS.flatMap((id) => {
            const def = WORKERS[id];
            return def.type === "lumberjack" ? [def] : [];
        });
        expect(lumberjacks).toHaveLength(2);
        for (const def of lumberjacks) {
            expect(def.level).toBe(2);
            expect(MAP.lumberCamp.restSpots[def.restSpot]).toBeDefined();
            expect(MAP.woodYard.chopperSlots[def.storageSlot]).toBeDefined();
        }
        expect(new Set(lumberjacks.map((def) => def.restSpot)).size).toBe(2);
        expect(new Set(lumberjacks.map((def) => def.storageSlot)).size).toBe(2);
        expect(PURCHASES.lumberjack_1.requires).toContainEqual({ purchase: "sawmill" });
    });

    it("keeps the lumber camp and its hire pad inside the level 2 settlement, clear of the sawmill", () => {
        const { lumberCamp, sawmill } = MAP;
        const settlement = createConvexPolygon(superellipseOutline(MAP_LEVELS[2].settlement, 160));
        for (const point of [lumberCamp.center, lumberCamp.hirePad, ...lumberCamp.restSpots]) {
            expect(signedDistance(settlement, point.x, point.z)).toBeLessThan(-1);
        }
        for (const point of [lumberCamp.center, lumberCamp.hirePad]) {
            const { x, z } = toBuildingFrame(point, sawmill.center, sawmill.angle);
            const outside =
                Math.abs(x) > sawmill.halfWidth + 1 || Math.abs(z) > sawmill.halfDepth + 1;
            expect(outside).toBe(true);
        }
    });
});
