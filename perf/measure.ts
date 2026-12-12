import type { Page } from "@playwright/test";

/** What one scene costs per frame. */
export interface FrameCost {
    /** Draw calls per frame, shadow pass included. */
    readonly drawCalls: number;
    /** Triangles per frame, shadow pass included. */
    readonly triangles: number;
    /** Milliseconds the graphics chip spends on a frame, or null where it cannot be timed. */
    readonly gpuMs: number | null;
    /** Kilobytes of memory allocated per frame (garbage the browser later has to collect). */
    readonly allocatedKb: number;
    /** Milliseconds of script per frame with the CPU slowed 4x (about a mid-range phone). */
    readonly scriptMsSlowed: number;
}

/** How a walk across the scene felt, with the CPU slowed 4x. */
export interface WalkQuality {
    /** Frames that took more than 1.5 display refreshes. */
    readonly lateFrames: number;
    readonly frames: number;
    /**
     * How uneven the scrolling was: the typical change in the camera's speed from one frame
     * to the next (the median, so turning and bumping into things do not count), as a share
     * of walking speed. 0 is perfectly even; a frame clock that wobbles shows up here.
     */
    readonly speedJitter: number;
}

declare global {
    interface Window {
        __perfDraws?: { calls: number; triangles: number };
    }
}

/** How much slower than this machine the "slowed" measurements run. */
const CPU_SLOWDOWN = 4;
const TRIANGLES = 4;

/** Counts draw calls and triangles from the moment the page loads. Call before `goto`. */
export async function countDraws(page: Page): Promise<void> {
    await page.addInitScript((trianglesMode) => {
        const draws = { calls: 0, triangles: 0 };
        window.__perfDraws = draws;
        const proto = WebGL2RenderingContext.prototype;
        const original = {
            elements: proto.drawElements,
            arrays: proto.drawArrays,
            elementsInstanced: proto.drawElementsInstanced,
            arraysInstanced: proto.drawArraysInstanced,
        };
        const count = (mode: number, vertices: number, instances: number) => {
            draws.calls++;
            if (mode === trianglesMode) draws.triangles += (vertices / 3) * instances;
        };
        proto.drawElements = function (mode, n, type, offset) {
            count(mode, n, 1);
            original.elements.call(this, mode, n, type, offset);
        };
        proto.drawArrays = function (mode, first, n) {
            count(mode, n, 1);
            original.arrays.call(this, mode, first, n);
        };
        proto.drawElementsInstanced = function (mode, n, type, offset, instances) {
            count(mode, n, instances);
            original.elementsInstanced.call(this, mode, n, type, offset, instances);
        };
        proto.drawArraysInstanced = function (mode, first, n, instances) {
            count(mode, n, instances);
            original.arraysInstanced.call(this, mode, first, n, instances);
        };
    }, TRIANGLES);
}

async function slowCpu(page: Page, rate: number): Promise<void> {
    const session = await page.context().newCDPSession(page);
    await session.send("Emulation.setCPUThrottlingRate", { rate });
    await session.detach();
}

/** Frames drawn while `seconds` pass. */
function countFrames(page: Page, seconds: number): Promise<number> {
    return page.evaluate(async (seconds) => {
        const renderer = window.__arcticScene!.gl;
        const render = renderer.render;
        let frames = 0;
        renderer.render = (scene, camera) => {
            frames++;
            render.call(renderer, scene, camera);
        };
        await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
        renderer.render = render;
        return frames;
    }, seconds);
}

/** Measures the scene as it stands for a few seconds. */
export async function measureFrameCost(page: Page): Promise<FrameCost> {
    const cost = await page.evaluate(async () => {
        const renderer = window.__arcticScene!.gl;
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2") as {
            TIME_ELAPSED_EXT: number;
            GPU_DISJOINT_EXT: number;
        } | null;
        const heap = () =>
            (performance as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0;
        const draws = window.__perfDraws!;
        const render = renderer.render;
        const gpuTimes: number[] = [];
        const pending: WebGLQuery[] = [];
        let frames = 0;
        let allocated = 0;
        let lastHeap = heap();
        const startCalls = draws.calls;
        const startTriangles = draws.triangles;

        renderer.render = (scene, camera) => {
            const query = timer ? gl.createQuery() : null;
            if (timer && query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
            render.call(renderer, scene, camera);
            if (timer && query) {
                gl.endQuery(timer.TIME_ELAPSED_EXT);
                pending.push(query);
            }
            for (let i = pending.length - 1; i >= 0; i--) {
                const done = pending[i];
                if (!timer || !done) continue;
                if (!gl.getQueryParameter(done, gl.QUERY_RESULT_AVAILABLE)) continue;
                if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) {
                    gpuTimes.push(gl.getQueryParameter(done, gl.QUERY_RESULT) / 1e6);
                }
                gl.deleteQuery(done);
                pending.splice(i, 1);
            }
            frames++;
            const now = heap();
            if (now > lastHeap) allocated += now - lastHeap;
            lastHeap = now;
        };
        await new Promise((resolve) => setTimeout(resolve, 3000));
        renderer.render = render;

        gpuTimes.sort((a, b) => a - b);
        return {
            drawCalls: (draws.calls - startCalls) / frames,
            triangles: (draws.triangles - startTriangles) / frames,
            gpuMs: gpuTimes[Math.floor(gpuTimes.length / 2)] ?? null,
            allocatedKb: allocated / 1024 / frames,
        };
    });

    // Script time per frame, read from the browser's own counters around a few seconds.
    const session = await page.context().newCDPSession(page);
    await session.send("Performance.enable");
    const scriptSeconds = async () => {
        const { metrics } = await session.send("Performance.getMetrics");
        return metrics.find((metric) => metric.name === "ScriptDuration")?.value ?? 0;
    };
    await slowCpu(page, CPU_SLOWDOWN);
    await page.waitForTimeout(500);
    const before = await scriptSeconds();
    const frames = await countFrames(page, 3);
    const after = await scriptSeconds();
    await slowCpu(page, 1);
    await session.detach();
    return { ...cost, scriptMsSlowed: ((after - before) * 1000) / Math.max(frames, 1) };
}

/** Each leg of the walk: a direction and how long it is held. */
const LEG_SECONDS = 1.6;
const LEGS: readonly (readonly [number, number])[] = [
    [1, 0],
    [0, -1],
    [-1, 0],
    [0, 1],
];

/** Walks a square from where the player stands and records every frame of it. */
export async function measureWalk(page: Page): Promise<WalkQuality> {
    await slowCpu(page, CPU_SLOWDOWN);
    const frames = await page.evaluate(
        async ([legs, legSeconds]) => {
            const { gl: renderer, camera } = window.__arcticScene!;
            const game = window.__arcticGame!;
            const render = renderer.render;
            /** Per frame: display time (ms), camera x and z. */
            const frames: number[][] = [];
            let walking = false;
            renderer.render = (scene, view) => {
                render.call(renderer, scene, view);
                const shown = Number(document.timeline.currentTime ?? 0);
                if (walking) frames.push([shown, camera.position.x, camera.position.z]);
            };
            for (const [x, z] of legs) {
                walking = true;
                game.move(x, z);
                await new Promise((resolve) => setTimeout(resolve, legSeconds * 1000));
            }
            game.move(0, 0);
            renderer.render = render;
            return frames;
        },
        [LEGS, LEG_SECONDS] as const,
    );
    await slowCpu(page, 1);

    const gaps: number[] = [];
    for (let i = 1; i < frames.length; i++) {
        gaps.push((frames[i]?.[0] ?? 0) - (frames[i - 1]?.[0] ?? 0));
    }
    const refresh = median(gaps);
    const lateFrames = gaps.filter((gap) => gap > refresh * 1.5).length;

    const speeds: number[] = [];
    for (let i = 1; i < frames.length; i++) {
        const [time = 0, x = 0, z = 0] = frames[i] ?? [];
        const [lastTime = 0, lastX = 0, lastZ = 0] = frames[i - 1] ?? [];
        speeds.push(Math.hypot(x - lastX, z - lastZ) / ((time - lastTime) / 1000));
    }
    const changes: number[] = [];
    for (let i = 1; i < speeds.length; i++) {
        changes.push(Math.abs((speeds[i] ?? 0) - (speeds[i - 1] ?? 0)));
    }
    changes.sort((a, b) => a - b);
    const walkingSpeed = quantile(
        [...speeds].sort((a, b) => a - b),
        0.9,
    );
    const speedJitter = quantile(changes, 0.5) / Math.max(walkingSpeed, 1e-6);
    return { lateFrames, frames: frames.length, speedJitter };
}

function quantile(sorted: readonly number[], share: number): number {
    return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0;
}

function median(values: readonly number[]): number {
    return quantile(
        [...values].sort((a, b) => a - b),
        0.5,
    );
}
