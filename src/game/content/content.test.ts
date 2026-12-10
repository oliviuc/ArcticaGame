import { describe, expect, it } from "vitest";
import { keysOf } from "@/game/core/records";
import { BALANCE } from "./balance";
import { BOOTHS } from "./buildings";
import { CASH_PILES } from "./cashPiles";
import { GATHER_SPOTS } from "./gatherSpots";
import { MAP } from "./map";
import { PURCHASES } from "./purchases";
import { RESOURCES } from "./resources";
import { WORKER_TYPES, WORKERS } from "./workers";

describe("level 1 content", () => {
    it("costs $1,925 in total to complete, i.e. 385 fish (upgrades are optional)", () => {
        const total = keysOf(PURCHASES)
            .filter((id) => PURCHASES[id].effect.kind !== "upgrade")
            .reduce((sum, id) => sum + PURCHASES[id].cost, 0);
        expect(total).toBe(1925);
        expect(total / RESOURCES.fish.sellPrice).toBe(385);
    });

    it("has a purchase for every employee and every booth that isn't free", () => {
        const effects = keysOf(PURCHASES).map((id) => PURCHASES[id].effect);
        for (const worker of keysOf(WORKERS)) {
            expect(effects.filter((e) => e.kind === "hire" && e.worker === worker)).toHaveLength(1);
        }
        for (const booth of keysOf(BOOTHS)) {
            const bought = effects.filter((e) => e.kind === "build" && e.booth === booth);
            expect(bought).toHaveLength(BOOTHS[booth].initiallyBuilt ? 0 : 1);
        }
    });

    it("offers every fisherman each level in order, on their hiring pad", () => {
        for (const worker of keysOf(WORKERS)) {
            const def = WORKERS[worker];
            const hire = keysOf(PURCHASES).find((id) => {
                const effect = PURCHASES[id].effect;
                return effect.kind === "hire" && effect.worker === worker;
            });
            const upgrades = keysOf(PURCHASES).filter((id) => {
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
        const fishermen = keysOf(WORKERS).flatMap((id) => {
            const def = WORKERS[id];
            return def.type === "fisherman" ? [def] : [];
        });
        const spots = fishermen.map((f) => f.spot);
        expect(new Set(spots).size).toBe(spots.length);
        expect([...spots].sort()).toEqual(keysOf(GATHER_SPOTS).sort());
        expect(new Set(fishermen.map((f) => f.storageSlot)).size).toBe(fishermen.length);
        for (const f of fishermen) expect(MAP.storage.gathererSlots[f.storageSlot]).toBeDefined();
    });

    it("keeps fishing spots, their hiring pads and other pads apart", () => {
        const spots = keysOf(GATHER_SPOTS).map((id) => GATHER_SPOTS[id]);
        for (const [i, a] of spots.entries()) {
            for (const b of spots.slice(i + 1)) {
                const gap = Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
                expect(gap).toBeGreaterThan(a.radius + b.radius);
            }
            // Standing on a pad must not also fish, and fishing must not also pay.
            for (const id of keysOf(PURCHASES)) {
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
        const sellers = keysOf(WORKERS).flatMap((id) => {
            const def = WORKERS[id];
            return def.type === "salesperson" ? [def] : [];
        });
        expect(new Set(sellers.map((s) => s.booth)).size).toBe(sellers.length);
        expect(new Set(sellers.map((s) => s.storageSlot)).size).toBe(sellers.length);
        for (const s of sellers) expect(MAP.storage.sellerSlots[s.storageSlot]).toBeDefined();
    });

    it("only requires purchases that exist and never itself", () => {
        for (const id of keysOf(PURCHASES)) {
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

    it("places fishing spots and pads inside the map", () => {
        const { bounds } = MAP;
        for (const id of keysOf(GATHER_SPOTS)) {
            const { x, z } = GATHER_SPOTS[id].position;
            expect(x).toBeGreaterThan(bounds.minX);
            expect(x).toBeLessThan(bounds.maxX);
            expect(z).toBeGreaterThan(bounds.minZ);
            expect(z).toBeLessThan(bounds.maxZ);
        }
        for (const id of keysOf(PURCHASES)) {
            const { x, z } = PURCHASES[id].position;
            expect(x).toBeGreaterThan(bounds.minX);
            expect(x).toBeLessThan(bounds.maxX);
            expect(z).toBeGreaterThan(bounds.minZ);
            expect(z).toBeLessThan(bounds.maxZ);
        }
    });

    it("gives every booth its own cash pile, clear of pads and inside the map", () => {
        const piles = keysOf(BOOTHS).map((id) => BOOTHS[id].cashPile);
        expect(new Set(piles).size).toBe(piles.length);
        const { bounds } = MAP;
        const reach = BALANCE.cash.collectRadius;
        for (const pile of piles) {
            const { x, z } = CASH_PILES[pile].position;
            expect(x - reach).toBeGreaterThan(bounds.minX);
            expect(x + reach).toBeLessThan(bounds.maxX);
            // Standing on a pad or behind a counter must not also collect cash.
            for (const id of keysOf(PURCHASES)) {
                const pad = PURCHASES[id];
                const gap = Math.hypot(pad.position.x - x, pad.position.z - z);
                expect(gap).toBeGreaterThan(reach + pad.radius);
            }
            for (const booth of keysOf(BOOTHS)) {
                const { position } = BOOTHS[booth];
                const operator = { x: position.x, z: position.z + MAP.market.operatorOffsetZ };
                const gap = Math.hypot(operator.x - x, operator.z - z);
                expect(gap).toBeGreaterThan(reach + MAP.market.operatorZoneRadius);
            }
        }
    });
});
