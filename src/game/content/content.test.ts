import { describe, expect, it } from "vitest";
import { keysOf } from "@/game/core/records";
import { BALANCE } from "./balance";
import { BOOTHS } from "./buildings";
import { CASH_PILES } from "./cashPiles";
import { GATHER_SPOTS, PLAYER_GATHER_SPOT } from "./gatherSpots";
import { MAP } from "./map";
import { PURCHASES } from "./purchases";
import { RESOURCES } from "./resources";
import { WORKERS } from "./workers";

describe("level 1 content", () => {
    it("costs $1,575 in total to complete, i.e. 315 fish", () => {
        const total = keysOf(PURCHASES).reduce((sum, id) => sum + PURCHASES[id].cost, 0);
        expect(total).toBe(1575);
        expect(total / RESOURCES.fish.sellPrice).toBe(315);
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

    it("gives every fisherman its own spot, separate from the player's", () => {
        const spots = keysOf(WORKERS).flatMap((id) => {
            const def = WORKERS[id];
            return def.type === "fisherman" ? [def.spot] : [];
        });
        expect(new Set(spots).size).toBe(spots.length);
        expect(spots).not.toContain(PLAYER_GATHER_SPOT);
        for (const spot of spots) expect(GATHER_SPOTS[spot]).toBeDefined();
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

    it("places fishing spots on the lake and pads inside the map", () => {
        const { center, radiusX, radiusZ } = MAP.lake;
        for (const id of keysOf(GATHER_SPOTS)) {
            const { x, z } = GATHER_SPOTS[id].position;
            expect(((x - center.x) / radiusX) ** 2 + ((z - center.z) / radiusZ) ** 2).toBeLessThan(
                1,
            );
        }
        const { bounds } = MAP;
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
