import { describe, expect, it } from "vitest";
import type { Point } from "@/game/core/math/vec2";
import { createConvexPolygon, signedDistance } from "@/game/core/math/convexPolygon";
import { superellipseOutline } from "@/game/core/math/superellipse";
import { BALANCE } from "./balance";
import {
    BOOTH_IDS,
    boothPosition,
    BOOTHS,
    MARKET_LEVEL_IDS,
    MARKET_LEVELS,
    marketExtension,
    marketHallBox,
    marketLaneEntrance,
    marketWidth,
    STORAGE,
    type GroundBox,
} from "./buildings";
import { cashPilePosition, CASH_PILES } from "./cashPiles";
import { GATHER_SPOT_IDS, GATHER_SPOTS } from "./gatherSpots";
import { MAP, ROUTES } from "./map";
import { MAP_LEVEL_IDS, MAP_LEVELS, type Rect } from "./mapLevels";
import { PURCHASE_IDS, purchasePosition, PURCHASES, type PurchaseId } from "./purchases";
import { RESOURCE_IDS, RESOURCES } from "./resources";
import { WORKER_IDS, WORKER_TYPES, WORKERS } from "./workers";

describe("level 1 content", () => {
    it("costs $1,100 in total to complete, i.e. 220 fish", () => {
        // The house upgrade is not needed to complete it.
        const completesLevel = (id: PurchaseId) => {
            const { effect } = PURCHASES[id];
            // Market levels and staff of a later map level are extras, not part of level 1.
            if (effect.kind === "hire") return WORKERS[effect.worker].level === 1;
            return effect.kind === "upgradeMarket" && MARKET_LEVELS[effect.level].mapLevel === 1;
        };
        const total = PURCHASE_IDS.filter(completesLevel).reduce(
            (sum, id) => sum + PURCHASES[id].cost,
            0,
        );
        expect(total).toBe(1100);
        expect(total / RESOURCES.fish.sellPrice).toBe(220);
    });

    it("has a purchase for every employee and every market level after the first", () => {
        const effects = PURCHASE_IDS.map((id) => PURCHASES[id].effect);
        for (const worker of WORKER_IDS) {
            expect(effects.filter((e) => e.kind === "hire" && e.worker === worker)).toHaveLength(1);
        }
        for (const level of MARKET_LEVEL_IDS) {
            const bought = effects.filter((e) => e.kind === "upgradeMarket" && e.level === level);
            expect(bought).toHaveLength(level === 1 ? 0 : 1);
        }
    });

    it("has fishermen catch one fish at a time up to 10, lumberjacks carry 10 logs and the market keep 50 fish", () => {
        expect(WORKER_TYPES.fisherman).toMatchObject({ catchAmount: 1, capacity: 10 });
        expect(WORKER_TYPES.lumberjack.capacity).toBe(10);
        expect(MARKET_LEVELS[1].stock.fish).toBe(50);
    });

    it("opens two market levels on each map level, each bigger and busier than the last", () => {
        expect(MARKET_LEVEL_IDS.map((level) => MARKET_LEVELS[level].mapLevel)).toEqual([
            1, 1, 2, 2,
        ]);
        for (const [i, level] of MARKET_LEVEL_IDS.entries()) {
            const before = MARKET_LEVEL_IDS[i - 1];
            if (!before) continue;
            const [now, was] = [MARKET_LEVELS[level], MARKET_LEVELS[before]];
            expect(now.bays).toBeGreaterThan(was.bays);
            expect(now.stock.fish).toBeGreaterThan(was.stock.fish);
            expect(now.stock.log).toBeGreaterThan(was.stock.log);
            expect(now.spawnInterval).toBeLessThan(was.spawnInterval);
            // Its purchase can only be paid once the one before is complete.
            const id = PURCHASE_IDS.find((p) => {
                const effect = PURCHASES[p].effect;
                return effect.kind === "upgradeMarket" && effect.level === level;
            });
            if (!id) throw new Error(`no purchase for market level ${level}`);
            const needs = PURCHASES[id].requires.flatMap((r) =>
                "purchase" in r ? [r.purchase] : [],
            );
            if (before > 1) expect(needs.length).toBeGreaterThan(0);
            for (const need of needs) {
                const effect = PURCHASES[need].effect;
                if (effect.kind === "upgradeMarket") expect(effect.level).toBe(before);
            }
        }
        // Log racks fill bays at the east end, never all of them.
        for (const level of MARKET_LEVEL_IDS) {
            expect(MARKET_LEVELS[level].logBays).toBeLessThan(MARKET_LEVELS[level].bays);
        }
    });

    it("fits every counter along the front of the hall that opens it, and its upgrade plate on the plot it grows onto", () => {
        const { counterHalfWidth, westX } = MAP.market;
        for (const level of MARKET_LEVEL_IDS) {
            for (const booth of BOOTH_IDS) {
                const { marketLevel, position } = BOOTHS[booth];
                if (marketLevel > level) continue;
                expect(position.x - counterHalfWidth).toBeGreaterThan(westX);
                expect(position.x + counterHalfWidth).toBeLessThan(westX + marketWidth(level));
            }
        }
        const inside = (box: GroundBox, p: Point) =>
            p.x > box.minX && p.x < box.maxX && p.z > box.minZ && p.z < box.maxZ;
        for (const id of PURCHASE_IDS) {
            const { effect } = PURCHASES[id];
            if (effect.kind !== "upgradeMarket") continue;
            const level = MARKET_LEVELS[effect.level].mapLevel;
            expect(inside(marketExtension(level, effect.level), purchasePosition(level, id))).toBe(
                true,
            );
            // Not on the hall standing there before it.
            const before = MARKET_LEVEL_IDS[MARKET_LEVEL_IDS.indexOf(effect.level) - 1] ?? 1;
            expect(inside(marketHallBox(level, before), purchasePosition(level, id))).toBe(false);
        }
    });

    it("keeps every other pad, the cash pile and the salespeople's way in off the hall at its biggest", () => {
        for (const level of MAP_LEVEL_IDS) {
            const biggest = MARKET_LEVEL_IDS.filter((m) => MARKET_LEVELS[m].mapLevel <= level);
            const hall = marketHallBox(level, biggest[biggest.length - 1] ?? 1);
            const clear = (p: Point, radius: number) =>
                p.x + radius < hall.minX ||
                p.x - radius > hall.maxX ||
                p.z + radius < hall.minZ ||
                p.z - radius > hall.maxZ;
            for (const id of PURCHASE_IDS) {
                if (PURCHASES[id].effect.kind === "upgradeMarket") continue;
                expect(clear(purchasePosition(level, id), PURCHASES[id].radius)).toBe(true);
            }
            expect(clear(cashPilePosition(level, "market"), BALANCE.cash.collectRadius)).toBe(true);
            expect(clear(marketLaneEntrance(level), BALANCE.player.radius)).toBe(true);
        }
    });

    it("gives every fisherman its own dock and storage slot, one per dock", () => {
        const fishermen = WORKER_IDS.flatMap((id) => {
            const def = WORKERS[id];
            return def.type === "fisherman" ? [def] : [];
        });
        const spots = fishermen.map((f) => f.spot);
        expect(new Set(spots).size).toBe(spots.length);
        expect([...spots].sort()).toEqual(GATHER_SPOT_IDS.filter((id) => id !== "pier").sort());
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
            for (const purchase of PURCHASE_IDS) {
                const { position: pad, radius } = PURCHASES[purchase];
                expect(Math.hypot(chair.x - pad.x, chair.z - pad.z)).toBeGreaterThan(radius + 0.5);
            }
        }
    });

    it("walks each new fisherman from the hire stop to their dock without wading", () => {
        const pond = createConvexPolygon(MAP.pond.shore);
        for (const id of WORKER_IDS) {
            const def = WORKERS[id];
            if (def.type !== "fisherman") continue;
            const route = [
                MAP.fisherStop.pad,
                ...ROUTES[def.arrivalRoute],
                GATHER_SPOTS[def.spot].position,
            ];
            for (let i = 1; i < route.length; i++) {
                const from = route[i - 1] as Point;
                const to = route[i] as Point;
                for (let t = 0; t <= 1; t += 0.05) {
                    const x = from.x + (to.x - from.x) * t;
                    const z = from.z + (to.z - from.z) * t;
                    expect(signedDistance(pond, x, z)).toBeGreaterThan(0.3);
                }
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
            // Staff hired and buildings put up at level 2 are checked against that level's
            // settlement below.
            const { effect } = PURCHASES[id];
            if (effect.kind === "hire" && WORKERS[effect.worker].level !== 1) continue;
            if (effect.kind === "construct") continue;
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
    const reachOf = BALANCE.player.radius;
    const settlement = createConvexPolygon(superellipseOutline(MAP_LEVELS[2].settlement, 160));
    const { lumberCamp, woodYard } = MAP;
    const insideCrib = (p: Point, margin: number) =>
        Math.abs(p.x - woodYard.center.x) < woodYard.halfWidth + margin &&
        Math.abs(p.z - woodYard.center.z) < woodYard.halfDepth + margin;

    it("puts the log crib's plates in front of it, clear of it and of each other", () => {
        const pads = [woodYard.dropPad, woodYard.takePads.log];
        for (const pad of pads) {
            expect(insideCrib(pad, woodYard.padRadius)).toBe(false);
            // South of the crib (towards the camera), right in front of its open side.
            expect(pad.z - woodYard.padRadius).toBeGreaterThan(
                woodYard.center.z + woodYard.halfDepth,
            );
            expect(pad.z - woodYard.padRadius).toBeLessThan(
                woodYard.center.z + woodYard.halfDepth + 0.5,
            );
            expect(Math.abs(pad.x - woodYard.center.x)).toBeLessThan(woodYard.halfWidth);
        }
        const [drop, take] = pads as [Point, Point];
        expect(Math.hypot(drop.x - take.x, drop.z - take.z)).toBeGreaterThanOrEqual(
            woodYard.padRadius * 2,
        );
        expect(insideCrib(woodYard.piles.log, 0)).toBe(true);
        // Workers load and unload beside it, never on it or on its plates.
        for (const slot of [...woodYard.sellerSlots, ...woodYard.chopperSlots]) {
            expect(insideCrib(slot, BALANCE.player.radius)).toBe(false);
            for (const pad of pads) {
                expect(Math.hypot(slot.x - pad.x, slot.z - pad.z)).toBeGreaterThan(
                    woodYard.padRadius,
                );
            }
        }
    });

    it("moves the whole market south-east, inside the bigger settlement", () => {
        const shift = MAP_LEVELS[2].marketShift;
        expect(shift.x).toBeGreaterThan(0);
        const reach = BALANCE.player.radius;
        const enterLaneZ = MAP.customerRoad.enterLaneZ + shift.z;
        const exitLaneZ = MAP.customerRoad.exitLaneZ + shift.z;
        for (const booth of BOOTH_IDS) {
            const { x, z } = boothPosition(2, booth);
            expect({ x, z }).toEqual({
                x: BOOTHS[booth].position.x + shift.x,
                z: BOOTHS[booth].position.z + shift.z,
            });
            // East of the customers' road in through the gate, lanes and all.
            expect(x - MAP.market.counterHalfWidth).toBeGreaterThan(MAP.gate.x);
            const laneX = x + MAP.market.exitLaneOffsetX;
            expect(signedDistance(settlement, x, enterLaneZ)).toBeLessThan(-reach);
            expect(signedDistance(settlement, laneX, exitLaneZ)).toBeLessThan(-reach);
        }
        const pile = cashPilePosition(2, "market");
        expect(pile).toEqual({
            x: CASH_PILES.market.position.x + shift.x,
            z: CASH_PILES.market.position.z + shift.z,
        });
        for (const id of PURCHASE_IDS) {
            const pad = purchasePosition(2, id);
            const moved = pad.x !== PURCHASES[id].position.x;
            expect(moved).toBe(PURCHASES[id].atMarket === true);
            expect(signedDistance(settlement, pad.x, pad.z)).toBeLessThan(-reach);
            // Standing on a pad must not also collect cash.
            expect(Math.hypot(pad.x - pile.x, pad.z - pile.z)).toBeGreaterThan(
                BALANCE.cash.collectRadius + PURCHASES[id].radius,
            );
        }
    });

    it("keeps the village square clear of the house, the pads and the market", () => {
        const { plaza, house } = MAP_LEVELS[2];
        expect(MAP_LEVELS[1].plaza).toBeNull();
        if (!plaza) throw new Error("level 2 has no village square");
        const { center, radius } = plaza;
        const gap = (p: Point) => Math.hypot(p.x - center.x, p.z - center.z) - radius;
        expect(signedDistance(settlement, center.x, center.z)).toBeLessThan(-radius);
        // Clear of the house and the way out of its door.
        expect(center.z - radius).toBeGreaterThan(house.center.z + house.halfDepth);
        expect(gap(house.door)).toBeGreaterThan(1);
        expect(gap(MAP.playerSpawn)).toBeGreaterThan(1);
        // Clear of every plate and of where anyone stands at the fish basket.
        const { storage } = MAP;
        for (const pad of [storage.dropPad, storage.takePads.fish]) {
            expect(gap(pad)).toBeGreaterThan(storage.padRadius);
        }
        for (const slot of [...storage.gathererSlots, ...storage.sellerSlots]) {
            expect(gap(slot)).toBeGreaterThan(reachOf);
        }
        for (const id of PURCHASE_IDS) {
            if (id === "house_level_2") continue; // bought before the square exists
            expect(gap(purchasePosition(2, id))).toBeGreaterThan(PURCHASES[id].radius);
        }
        for (const booth of BOOTH_IDS) {
            const { x, z } = boothPosition(2, booth);
            expect(gap({ x, z: z + MAP.market.operatorOffsetZ })).toBeGreaterThan(1);
        }
        // The ways round it lie outside it, and everything solid on it lies inside.
        for (const pass of [plaza.passBasket, ...plaza.passNorth]) {
            expect(gap(pass)).toBeGreaterThan(reachOf);
        }
        // Customers walking in from the gate pass south of it.
        expect(MAP.customerRoad.enterLaneZ + MAP_LEVELS[2].marketShift.z).toBeGreaterThan(
            center.z + radius + 1,
        );
        const farthest = Math.max(
            plaza.fireRadius,
            Math.hypot(plaza.bench.distance + plaza.bench.halfDepth, plaza.bench.halfLength),
            Math.hypot(plaza.board.offsetZ + plaza.board.halfDepth, plaza.board.halfWidth),
            Math.hypot(plaza.planter.distance + plaza.planter.halfDepth, plaza.planter.halfWidth),
        );
        expect(farthest).toBeLessThan(radius);
        // Room to walk between the fire and each bench.
        expect(plaza.bench.distance - plaza.bench.halfDepth - plaza.fireRadius).toBeGreaterThan(
            2 * reachOf,
        );
        // Each planter stands behind its bench, not in it.
        expect(plaza.planter.distance - plaza.planter.halfDepth).toBeGreaterThan(
            plaza.bench.distance + plaza.bench.halfDepth,
        );
    });

    it("trades fish and logs, and keeps 500 logs from trees of 2 logs each", () => {
        expect(RESOURCE_IDS).toEqual(["fish", "log", "meat", "steak", "metal", "can"]);
        expect(MAP_LEVELS[1].goods).toEqual(["fish"]);
        expect(MAP_LEVELS[2].goods).toEqual(["fish", "log"]);
        for (const level of MAP_LEVEL_IDS) {
            for (const resource of MAP_LEVELS[level].goods) {
                expect(STORAGE.capacity[resource]).toBeGreaterThan(0);
                expect(BALANCE.customers.orderShares[resource]).toBeGreaterThan(0);
            }
        }
        expect(STORAGE.capacity.log).toBe(500);
        expect(BALANCE.forest.logsPerTree).toBe(2);
        // A lumberjack's bag holds whole trees' logs.
        expect(WORKER_TYPES.lumberjack.capacity % BALANCE.forest.logsPerTree).toBe(0);
    });

    it("builds the lumber yard after the house upgrade, from 20 logs (ten trees) and $250", () => {
        const { lumber_yard: yard } = PURCHASES;
        expect(yard.requires).toEqual([{ purchase: "house_level_2" }]);
        expect(yard.effect).toEqual({ kind: "construct", building: "lumber_yard" });
        expect(yard.cost).toBe(250);
        expect(yard.materials).toEqual({ resource: "log", amount: 20 });
        // Whole trees' logs, brought in whole bags.
        const amount = yard.materials?.amount ?? 0;
        expect(amount % BALANCE.forest.logsPerTree).toBe(0);
        expect(amount % BALANCE.player.carryPerGood).toBe(0);
    });

    it("keeps the crib, its plates and slots and the camp inside the level 2 settlement, clear of the house", () => {
        const { center, halfWidth, halfDepth } = woodYard;
        const points: Point[] = [
            woodYard.dropPad,
            woodYard.takePads.log,
            woodYard.corner,
            ...woodYard.sellerSlots,
            ...woodYard.chopperSlots,
            lumberCamp.center,
            lumberCamp.hirePad,
            lumberCamp.exit,
            ...lumberCamp.restSpots,
            ...lumberCamp.restApproaches,
        ];
        for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
                points.push({ x: center.x + sx * halfWidth, z: center.z + sz * halfDepth });
            }
        }
        for (const point of points) {
            expect(signedDistance(settlement, point.x, point.z)).toBeLessThan(-1);
        }
        const house = MAP_LEVELS[2].house;
        expect(center.x + halfWidth + 1).toBeLessThan(house.center.x - house.halfWidth);
        // The camp stands apart from the crib, with room to walk between them.
        for (const point of [
            lumberCamp.center,
            lumberCamp.hirePad,
            lumberCamp.exit,
            ...lumberCamp.restSpots,
            ...lumberCamp.restApproaches,
        ]) {
            expect(insideCrib(point, 1)).toBe(false);
        }
    });

    it("ropes off one plot round the log crib and the camp, its build plate inside, in front", () => {
        const { site, buildPad } = MAP.lumberYard;
        const inSite = (p: Point, margin = 0) =>
            Math.abs(p.x - site.center.x) <= site.halfWidth - margin &&
            Math.abs(p.z - site.center.z) <= site.halfDepth - margin;
        // The crib and the camp's fire and seats are on the plot, the logs well inside.
        for (const point of [woodYard.center, lumberCamp.center, ...lumberCamp.restSpots]) {
            expect(inSite(point)).toBe(true);
        }
        expect(inSite(site.pile, 1.3)).toBe(true);
        // The plate lies whole inside the plot, in line with its entrance, in front of its
        // middle (where the sign stands), clear of the log pile.
        const plate = PURCHASES.lumber_yard;
        expect(plate.position).toEqual(buildPad);
        expect(inSite(buildPad, plate.radius)).toBe(true);
        expect(buildPad.x).toBeCloseTo(site.center.x, 5);
        expect(buildPad.z).toBeGreaterThan(site.center.z + 1.5);
        expect(Math.abs(buildPad.x - site.pile.x)).toBeGreaterThan(plate.radius + 1.3);
        for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
                // The rounded corners, where the rope runs.
                const inset = site.cornerRadius * (1 - Math.SQRT1_2);
                const x = site.center.x + sx * (site.halfWidth - inset);
                const z = site.center.z + sz * (site.halfDepth - inset);
                expect(signedDistance(settlement, x, z)).toBeLessThan(-0.5);
            }
        }
    });

    it("hires three lumberjacks once the lumber yard stands, each with its own seat and crib slot", () => {
        const lumberjacks = WORKER_IDS.flatMap((id) => {
            const def = WORKERS[id];
            return def.type === "lumberjack" ? [def] : [];
        });
        expect(lumberjacks).toHaveLength(3);
        for (const def of lumberjacks) {
            expect(def.level).toBe(2);
            expect(lumberCamp.restSpots[def.restSpot]).toBeDefined();
            expect(lumberCamp.restApproaches[def.restSpot]).toBeDefined();
            expect(woodYard.chopperSlots[def.storageSlot]).toBeDefined();
        }
        expect(new Set(lumberjacks.map((def) => def.restSpot)).size).toBe(3);
        expect(new Set(lumberjacks.map((def) => def.storageSlot)).size).toBe(3);
        expect(PURCHASES.lumberjack_1.requires).toEqual([{ purchase: "lumber_yard" }]);
        expect(PURCHASES.lumberjack_2.requires).toEqual([{ purchase: "lumberjack_1" }]);
        expect(PURCHASES.lumberjack_3.requires).toEqual([{ purchase: "lumberjack_2" }]);
        const costs = [PURCHASES.lumberjack_1, PURCHASES.lumberjack_2, PURCHASES.lumberjack_3].map(
            (purchase) => purchase.cost,
        );
        expect(costs).toEqual([300, 500, 800]);
    });

    it("seats the lumberjacks round the fire, their ways to the camp's exit clear of it and of the other seats", () => {
        const { center, restSpots, restApproaches, exit, seatLength } = lumberCamp;
        const pointToSegment = (p: Point, a: Point, b: Point) => {
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const t = Math.min(
                Math.max(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz), 0),
                1,
            );
            return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
        };
        const segmentToSegment = (a: Point, b: Point, c: Point, d: Point) => {
            let best = Number.POSITIVE_INFINITY;
            for (let i = 0; i <= 100; i++) {
                const t = i / 100;
                best = Math.min(
                    best,
                    pointToSegment({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, c, d),
                    pointToSegment({ x: c.x + (d.x - c.x) * t, z: c.z + (d.z - c.z) * t }, a, b),
                );
            }
            return best;
        };
        // Each seat log lies across the way to the fire, under its rest spot.
        const seatLog = (spot: Point): [Point, Point] => {
            const dx = spot.x - center.x;
            const dz = spot.z - center.z;
            const length = Math.hypot(dx, dz);
            const half = seatLength / 2;
            return [
                { x: spot.x + (dz / length) * half, z: spot.z - (dx / length) * half },
                { x: spot.x - (dz / length) * half, z: spot.z + (dx / length) * half },
            ];
        };
        restSpots.forEach((spot, i) => {
            const approach = restApproaches[i] as Point;
            const fromFire = Math.hypot(spot.x - center.x, spot.z - center.z);
            expect(fromFire).toBeCloseTo(2.15, 1);
            // A step behind the seat, away from the fire.
            expect(Math.hypot(approach.x - center.x, approach.z - center.z)).toBeCloseTo(
                fromFire + 1,
                1,
            );
            // Clear of the stone ring (0.9 m) by a body's width.
            expect(pointToSegment(center, approach, exit)).toBeGreaterThan(1.2);
            restSpots.forEach((other, j) => {
                if (j === i) return;
                const [a, b] = seatLog(other);
                expect(segmentToSegment(approach, exit, a, b)).toBeGreaterThan(0.6);
            });
        });
        // From the exit they go round the crib's corner, south of its plates, never over them.
        for (const pad of [woodYard.dropPad, woodYard.takePads.log]) {
            expect(pointToSegment(pad, exit, woodYard.corner)).toBeGreaterThan(
                woodYard.padRadius + BALANCE.player.radius,
            );
        }
    });
});
