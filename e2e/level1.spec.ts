import { expect, test, type Page } from "@playwright/test";

/** Opens a brand-new game and waits until the scene has loaded. */
async function startNewGame(page: Page, errors: string[]) {
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(() => window.__arcticGame !== undefined);
    await expect(page.getByTestId("loading")).toHaveCount(0, { timeout: 60_000 });
    await expect(page.locator("canvas")).toBeVisible();
}

function playerPosition(page: Page) {
    return page.evaluate(() => {
        const { x, z } = window.__arcticGame!.game.world.player;
        return { x, z };
    });
}

/** Stands on a point and runs simulation time, like walking there and waiting. */
async function standAt(page: Page, x: number, z: number, seconds: number) {
    await page.evaluate(
        ([x, z, seconds]) => {
            window.__arcticGame!.placePlayer(x, z);
            window.__arcticGame!.advance(seconds);
        },
        [x, z, seconds] as const,
    );
}

test("new game shows the HUD and the first tutorial step", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);
    await expect(page.getByTestId("money")).toHaveAttribute("data-value", "0");
    await expect(page.getByTestId("money").locator("svg.cash-icon")).toBeVisible();
    // Nothing carried yet, so no resource indicator.
    await expect(page.getByTestId("carry-fish")).toBeHidden();
    await expect(page.getByTestId("level")).toContainText("Level 1");
    await expect(page.getByTestId("tutorial-hint")).toHaveText("Stand by the ice hole to fish");
    expect(errors).toEqual([]);
});

test("dragging the joystick walks the player", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);
    const before = await playerPosition(page);
    // Drag up and to the right from the lower half of the screen.
    await page.mouse.move(195, 650);
    await page.mouse.down();
    await page.mouse.move(235, 590, { steps: 5 });
    await page.waitForTimeout(700);
    await page.mouse.up();
    const after = await playerPosition(page);
    expect(after.z).toBeLessThan(before.z - 0.5); // up the screen is north (-z)
    expect(after.x).toBeGreaterThan(before.x + 0.3);
    expect(errors).toEqual([]);
});

test("keyboard arrows walk the player", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);
    const before = await playerPosition(page);
    await page.keyboard.down("ArrowLeft");
    await page.waitForTimeout(500);
    await page.keyboard.up("ArrowLeft");
    const after = await playerPosition(page);
    expect(after.x).toBeLessThan(before.x - 0.5);
    expect(errors).toEqual([]);
});

/** Booth 1: behind the counter, and its cash pile beside it. */
const BOOTH_1_OPERATOR = [-6, 5.15] as const;
const BOOTH_1_CASH = [-3.4, 5.3] as const;

function economy(page: Page) {
    return page.evaluate(() => window.__arcticGame!.game.store.getState().economy);
}

test("the carry indicator appears with the first fish and hides when it's all dropped", async ({
    page,
}) => {
    const errors: string[] = [];
    await startNewGame(page, errors);
    const fish = page.getByTestId("carry-fish");
    await expect(fish).toBeHidden();

    await standAt(page, -2.5, -12, 1.6); // the first catch
    await expect(fish).toBeVisible();
    await expect(fish).toHaveText(/^🐟\s*[1-9]\/10$/);

    await standAt(page, -7.4, -3.6, 3); // storage drop pad
    await expect(fish).toHaveAttribute("data-count", "0");
    await expect(fish).toBeHidden();
    expect(errors).toEqual([]);
});

test("sales pile up as cash that the player walks over to collect", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);

    await standAt(page, -2.5, -12, 16); // the player's ice hole
    await expect(page.getByTestId("carry-fish")).toHaveText(/10\/10\s*MAX/);
    await expect(page.getByTestId("tutorial-hint")).toHaveText("Bring fish to your booth and sell");

    await standAt(page, ...BOOTH_1_OPERATOR, 20);
    await expect(page.getByTestId("tutorial-hint")).toHaveText("Walk over the cash to collect it");
    const selling = await economy(page);
    expect(selling.money).toBe(0); // nothing reaches the wallet by itself
    expect(selling.cash.booth_1).toBeGreaterThan(0);
    expect(selling.cash.booth_1).toBe(selling.totalEarned);

    await standAt(page, ...BOOTH_1_CASH, 1.5);
    await expect(page.getByTestId("tutorial-hint")).toHaveText("Hire a fisherman");
    const collected = await economy(page);
    expect(collected.money).toBeGreaterThanOrEqual(selling.totalEarned);
    expect(collected.money).toBe(collected.totalEarned); // all of it, exactly once
    expect(collected.cash.booth_1).toBe(0);
    await expect(page.getByTestId("money")).toHaveAttribute("data-value", String(collected.money));
    expect(errors).toEqual([]);
});

test("hire, and keep progress and uncollected cash after a reload", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);

    await standAt(page, -2.5, -12, 16);
    await standAt(page, ...BOOTH_1_OPERATOR, 20);
    await standAt(page, ...BOOTH_1_CASH, 1.5);
    await page.evaluate(() => window.__arcticGame!.grantMoney(50));
    await standAt(page, 2.5, -8.4, 3); // fisherman 1's hiring pad
    await expect(page.getByTestId("tutorial-hint")).toHaveText("Hire a salesperson");

    // Sell more and leave the money on the pile.
    await standAt(page, -2.5, -12, 16);
    await standAt(page, ...BOOTH_1_OPERATOR, 20);
    await standAt(page, 0, 0, 0.1);
    const before = await economy(page);
    expect(before.cash.booth_1).toBeGreaterThan(0);

    await page.reload(); // saves on page hide
    await page.waitForFunction(() => window.__arcticGame !== undefined);
    await expect(page.getByTestId("loading")).toHaveCount(0, { timeout: 60_000 });
    await expect(page.getByTestId("tutorial-hint")).toHaveText("Hire a salesperson");
    const hired = await page.evaluate(() => window.__arcticGame!.game.store.getState().staff.hired);
    expect(hired).toContain("fisherman_1");
    const after = await economy(page);
    expect(after.money).toBe(before.money);
    expect(after.cash.booth_1).toBe(before.cash.booth_1);

    // Collecting after the reload credits it exactly once.
    await standAt(page, ...BOOTH_1_CASH, 2);
    const final = await economy(page);
    expect(final.money).toBe(before.money + (before.cash.booth_1 ?? 0));
    expect(final.cash.booth_1).toBe(0);
    expect(errors).toEqual([]);
});

test("buying everything completes level 1", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);
    await standAt(page, -2.5, -12, 3);
    await standAt(page, -6, 5.15, 12); // first sale unlocks hiring
    await page.evaluate(() => window.__arcticGame!.grantMoney(1575));
    const pads: readonly (readonly [number, number])[] = [
        [2.5, -8.4],
        [-6, 3],
        [-7.2, -8.4],
        [0, 6.6],
        [0, 3],
        [7.2, -8.4],
        [6, 6.6],
        [6, 3],
    ];
    for (const [x, z] of pads) await standAt(page, x, z, 3);
    await expect(page.getByTestId("level-toast")).toContainText("Fishing Business Established!");
    const done = await page.evaluate(
        () => window.__arcticGame!.game.store.getState().progression.levelComplete,
    );
    expect(done).toBe(true);
    expect(errors).toEqual([]);
});

test("HUD fits a 320px wide phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const errors: string[] = [];
    await startNewGame(page, errors);
    const money = await page.getByTestId("money").boundingBox();
    const level = await page.getByTestId("level").boundingBox();
    const sound = await page.getByRole("button", { name: /sound/i }).boundingBox();
    expect(money && level && sound).toBeTruthy();
    if (!money || !level || !sound) return;
    expect(money.x + money.width).toBeLessThanOrEqual(level.x);
    expect(level.x + level.width).toBeLessThanOrEqual(sound.x);
    expect(sound.width).toBeGreaterThanOrEqual(48);
    expect(errors).toEqual([]);
});
