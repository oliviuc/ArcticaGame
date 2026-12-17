import { describe, expect, it } from "vitest";
import { createFrameGovernor, type FrameGovernor } from "./frameGovernor";

const LEVELS = 4;
const TOP = LEVELS - 1;

interface Device {
    /** The display's refresh interval (ms). */
    refreshMs: number;
    /** How long a frame takes to produce at a quality level (ms). */
    frameMs: (level: number) => number;
}

interface Run {
    /** Seconds covered by each drawn frame, in order. */
    readonly deltas: number[];
    /** Milliseconds between drawn frames, in order. */
    readonly gaps: number[];
    now: number;
}

/**
 * Drives a governor the way a browser would: a callback on each display refresh, the next one
 * on the first refresh after the frame's work is done.
 */
function run(governor: FrameGovernor, device: Device, seconds: number, from = 0): Run {
    const result: Run = { deltas: [], gaps: [], now: from };
    const end = from + seconds * 1000;
    let lastFrame = from;
    let now = from;
    while (now < end) {
        const delta = governor.tick(now);
        let work = 0.2;
        if (delta > 0) {
            result.deltas.push(delta);
            result.gaps.push(now - lastFrame);
            lastFrame = now;
            work = device.frameMs(governor.level);
        }
        const refreshes = Math.max(1, Math.ceil((work - 1e-6) / device.refreshMs));
        now += refreshes * device.refreshMs;
    }
    result.now = now;
    return result;
}

const start = (startLevel = TOP) => createFrameGovernor({ levels: LEVELS, startLevel });
const lastSecond = (r: Run) => r.gaps.slice(-30);
const HZ60 = 1000 / 60;
const HZ120 = 1000 / 120;

describe("frame governor", () => {
    it("draws every refresh at full quality on a device that keeps up", () => {
        const governor = start();
        const r = run(governor, { refreshMs: HZ60, frameMs: () => 6 }, 30);
        expect(governor.level).toBe(TOP);
        expect(r.deltas.length).toBeGreaterThan(30 * 59);
        for (const delta of r.deltas.slice(1)) expect(delta).toBeCloseTo(1 / 60, 5);
    });

    it("gives each frame the time between the refreshes it is shown on", () => {
        const governor = start();
        const r = run(governor, { refreshMs: HZ60, frameMs: () => 6 }, 2);
        const total = r.deltas.reduce((sum, d) => sum + d, 0);
        expect(total).toBeCloseTo(r.now / 1000, 1);
    });

    it("lowers the quality one level at a time until frames are on time", () => {
        const governor = start();
        // Too slow for 60 Hz at the two best levels, in time below them.
        const device = { refreshMs: HZ60, frameMs: (level: number) => (level >= 2 ? 22 : 9) };
        const r = run(governor, device, 10);
        expect(governor.level).toBe(1);
        for (const gap of lastSecond(r)) expect(gap).toBeCloseTo(HZ60, 5);
    });

    it("draws every second refresh of a 120 Hz display, at full quality", () => {
        const governor = start();
        const r = run(governor, { refreshMs: HZ120, frameMs: () => 3 }, 12);
        expect(governor.level).toBe(TOP);
        expect(governor.stats.refreshesPerFrame).toBe(2);
        for (const gap of lastSecond(r)) expect(gap).toBeCloseTo(HZ60, 5);
    });

    it("holds about 60 on other fast displays", () => {
        const at = (hz: number) => {
            const governor = start();
            run(governor, { refreshMs: 1000 / hz, frameMs: () => 3 }, 6);
            return governor.stats.refreshesPerFrame;
        };
        expect(at(90)).toBe(1);
        expect(at(144)).toBe(2);
        expect(at(240)).toBe(4);
    });

    it("runs evenly at 60 on a fast display when every frame takes two refreshes", () => {
        const governor = start();
        const r = run(governor, { refreshMs: HZ120, frameMs: () => 10 }, 12);
        expect(governor.level).toBe(TOP);
        for (const gap of lastSecond(r)) expect(gap).toBeCloseTo(HZ60, 5);
    });

    it("falls back to an even 30 frames a second when the cheapest level is still late", () => {
        const governor = start();
        // Sometimes one refresh, sometimes two, at every level.
        let frame = 0;
        const device = { refreshMs: HZ60, frameMs: () => (frame++ % 3 === 0 ? 20 : 12) };
        const r = run(governor, device, 20);
        expect(governor.level).toBe(0);
        expect(governor.stats.refreshesPerFrame).toBe(2);
        for (const gap of lastSecond(r)) expect(gap).toBeCloseTo(2 * HZ60, 5);
    });

    it("steps down when every frame is slow, with no fast frame to compare against", () => {
        const governor = start();
        // 25 ms a frame at the best level: a steady 30 on a 60 Hz display.
        const device = { refreshMs: HZ60, frameMs: (level: number) => (level === TOP ? 25 : 10) };
        const r = run(governor, device, 12);
        expect(governor.level).toBe(TOP - 1);
        for (const gap of lastSecond(r)) expect(gap).toBeCloseTo(HZ60, 5);
    });

    it("keeps the quality on a display that itself runs at 30 Hz", () => {
        const governor = start();
        const device = { refreshMs: 1000 / 30, frameMs: () => 6 };
        let now = 0;
        for (let second = 0; second < 30; second++) {
            now = run(governor, device, 1, now).now;
            expect(governor.level).toBe(TOP);
        }
        expect(governor.stats.refreshHz).toBeCloseTo(30, 0);
        expect(governor.stats.refreshesPerFrame).toBe(1);
    });

    it("climbs back when the device recovers", () => {
        const governor = start();
        let slow = true;
        const device = {
            refreshMs: HZ60,
            frameMs: (level: number) => (slow && level === TOP ? 22 : 6),
        };
        const first = run(governor, device, 8);
        expect(governor.level).toBeLessThan(TOP);
        slow = false;
        run(governor, device, 60, first.now);
        expect(governor.level).toBe(TOP);
        expect(governor.stats.refreshesPerFrame).toBe(1);
    });

    it("waits longer after each failed try to climb", () => {
        const governor = start();
        const device = { refreshMs: HZ60, frameMs: (level: number) => (level === TOP ? 22 : 6) };
        let now = 0;
        const triesAt: number[] = [];
        let wasTop = true;
        for (let second = 0; second < 150; second++) {
            now = run(governor, device, 1, now).now;
            const isTop = governor.level === TOP;
            if (isTop && !wasTop) triesAt.push(second);
            wasTop = isTop;
        }
        expect(triesAt.length).toBeGreaterThanOrEqual(3);
        const waits = triesAt.slice(1).map((at, i) => at - (triesAt[i] ?? 0));
        for (let i = 1; i < waits.length; i++) {
            expect(waits[i]).toBeGreaterThan(waits[i - 1] ?? 0);
        }
    });

    it("starts from a remembered level and can still climb above it", () => {
        const governor = start(1);
        expect(governor.level).toBe(1);
        run(governor, { refreshMs: HZ60, frameMs: () => 6 }, 60);
        expect(governor.level).toBe(TOP);
    });

    it("ignores a one-off stall", () => {
        const governor = start();
        const device = { refreshMs: HZ60, frameMs: () => 6 };
        const first = run(governor, device, 5);
        // The page stalls for 400 ms (a shader compiles), then carries on.
        const afterStall = first.now + 400;
        expect(governor.tick(afterStall)).toBeCloseTo(0.25, 3);
        run(governor, device, 5, afterStall + HZ60);
        expect(governor.level).toBe(TOP);
    });

    it("does not judge the frames right after starting or resuming", () => {
        const governor = start();
        let slow = true;
        const device = { refreshMs: HZ60, frameMs: () => (slow ? 30 : 6) };
        const first = run(governor, device, 2);
        slow = false;
        const second = run(governor, device, 10, first.now);
        expect(governor.level).toBe(TOP);

        governor.resume();
        slow = true;
        const third = run(governor, device, 0.8, second.now + 5000);
        slow = false;
        run(governor, device, 5, third.now);
        expect(governor.level).toBe(TOP);
    });
});
