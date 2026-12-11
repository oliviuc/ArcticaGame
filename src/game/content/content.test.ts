import { describe, expect, it } from "vitest";
import { createConvexPolygon, signedDistance } from "@/game/core/math/convexPolygon";
import { superellipseOutline } from "@/game/core/math/superellipse";
import { BALANCE } from "./balance";
import { BOOTH_IDS, BOOTHS } from "./buildings";
import { CASH_PILES } from "./cashPiles";
import { GATHER_SPOT_IDS, GATHER_SPOTS } from "./gatherSpots";
import { MAP } from "./map";
import { MAP_LEVEL_IDS, MAP_LEVELS, type Rect } from "./mapLevels";
import { PURCHASE_IDS, PURCHASES, type PurchaseId } from "./purchases";
import { RESOURCES } from "./resources";
import { WORKER_IDS, WORKER_TYPES, WORKERS } from "./workers";

describe("level 1 content", () => {
    it("costs $1,250 in total to complete, i.e. 250 fish", () => {
        // Upgrades (of workers and of the house) are not needed to complete it.
        const completesLevel = (id: PurchaseId) => {
            const { kind } = PURCHASES[id].effect;
            return kind === "hire" || kind === "build";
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

    it("offers every fisherman each level in order, on their hiring pad", () => {
        for (const worker of WORKER_IDS) {
            const def = WORKERS[worker];
            const hire = PURCHASE_IDS.find((id) => {
                const effect = PURCHASES[id].effect;
                return effect.kind === "hire" && effect.worker === worker;
            });
            const upgrades = PURCHASE_IDS.filter((id) => {
                const effect = PURCHASES[id].effect;
                return effect.kind === "upgrade" && effect.worker === worker;
            });
            const levels = def.type === "fisherman" ? WORKER_TYPES.fisherman.levels.length : 1;
            expect(upgrades).toHaveLength(levels - 1);
            let previous = hire;
            for (const [i, id] of upgrades.entries()) {
                const upgrade = PURCHASES[id];
                expect(upgrade.effect).toMatchObject({ level: i + 2 });
                expect(upgrade.requires).toEqual([{ purchase: previous }]);
                expect(upgrade.position).toEqual(hire && PURCHASES[hire].position);
                previous = id;
            }
        }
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
        const { houseDoor, storage } = MAP;
        const reach = BALANCE.player.radius;
        for (const level of MAP_LEVEL_IDS) {
            const { center, halfWidth, halfDepth } = MAP_LEVELS[level].house;
            const box = {
                minX: center.x - halfWidth,
                maxX: center.x + halfWidth,
                minZ: center.z - halfDepth,
                maxZ: center.z + halfDepth,
            };
            // The door is just in front of the house, the same at every level.
            expect(houseDoor.z - box.maxZ).toBeGreaterThan(0);
            expect(houseDoor.z - box.maxZ).toBeLessThan(reach + 0.1);
            expect(Math.abs(houseDoor.x - center.x)).toBeLessThan(halfWidth);
            for (const id of PURCHASE_IDS) {
                const { x, z } = PURCHASES[id].position;
                expect(isInside(box, x, z, PURCHASES[id].radius)).toBe(false);
            }
            for (const pad of [storage.dropPad, storage.takePad]) {
                expect(isInside(box, pad.x, pad.z, storage.padRadius)).toBe(false);
            }
        }
    });
});
