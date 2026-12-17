import { expect, test, type Page } from "@playwright/test";
import { countDraws, measureFrameCost, measureWalk, type FrameCost } from "./measure";
import {
    busyMarket,
    busyMarketLevel2,
    forest,
    lumberCamp,
    startNewGame,
    workshops,
} from "./scenes";

/**
 * The budgets of docs/PERFORMANCE.md, checked scene by scene. A change that pushes a scene
 * over one fails here; raise a budget only with a measurement that shows phones still keep
 * their frame rate, and write that in the docs.
 */
const BUDGET = {
    /** Per frame, shadow pass included. */
    drawCalls: 190,
    triangles: 450_000,
    /** Script per frame with the CPU slowed 4x: a third of a 60 Hz frame. */
    scriptMsSlowed: 6,
    /** Memory allocated per frame; most of it is three.js's own. */
    allocatedKb: 150,
    /** Walking: frames that miss their refresh, and how uneven the scrolling may be. */
    lateFrames: 2,
    speedJitter: 0.01,
} as const;

const SCENES: readonly { name: string; setup: (page: Page) => Promise<void> }[] = [
    { name: "level 1 start", setup: async () => {} },
    { name: "level 1 busy market", setup: busyMarket },
    { name: "level 2 lumber camp", setup: lumberCamp },
    { name: "level 2 busy market", setup: busyMarketLevel2 },
    { name: "level 2 forest", setup: forest },
    { name: "level 2 workshops", setup: workshops },
];

function report(name: string, cost: FrameCost): string {
    return [
        name.padEnd(22),
        `${cost.drawCalls.toFixed(0)} draw calls`,
        `${(cost.triangles / 1000).toFixed(0)}k triangles`,
        `script ${cost.scriptMsSlowed.toFixed(1)} ms at 4x`,
        `gpu ${cost.gpuMs === null ? "n/a" : `${cost.gpuMs.toFixed(1)} ms`}`,
        `${cost.allocatedKb.toFixed(0)} KB/frame`,
    ].join(" · ");
}

for (const scene of SCENES) {
    test(`${scene.name} stays within the frame budgets`, async ({ page }) => {
        const errors: string[] = [];
        await countDraws(page);
        await startNewGame(page, errors);
        await scene.setup(page);
        await page.waitForTimeout(2500);

        const cost = await measureFrameCost(page);
        console.log(report(scene.name, cost));
        test.info().annotations.push({ type: "frame cost", description: report(scene.name, cost) });

        expect(cost.drawCalls).toBeLessThanOrEqual(BUDGET.drawCalls);
        expect(cost.triangles).toBeLessThanOrEqual(BUDGET.triangles);
        expect(cost.scriptMsSlowed).toBeLessThanOrEqual(BUDGET.scriptMsSlowed);
        expect(cost.allocatedKb).toBeLessThanOrEqual(BUDGET.allocatedKb);
        expect(errors).toEqual([]);
    });
}

test("walking scrolls evenly and drops no frames", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);
    const walk = await measureWalk(page);
    console.log(
        `walk: ${walk.frames} frames, ${walk.lateFrames} late, ` +
            `speed jitter ${(walk.speedJitter * 100).toFixed(2)}%`,
    );
    expect(walk.frames).toBeGreaterThan(300);
    expect(walk.lateFrames).toBeLessThanOrEqual(BUDGET.lateFrames);
    expect(walk.speedJitter).toBeLessThanOrEqual(BUDGET.speedJitter);
    expect(errors).toEqual([]);
});
