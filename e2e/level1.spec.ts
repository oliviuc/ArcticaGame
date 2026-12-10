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
    await expect(page.getByTestId("carry")).toHaveText(/0\/10/);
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

test("fish, sell, hire, and keep progress after a reload", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);

    await standAt(page, -2.5, -12, 16); // the player's ice hole
    await expect(page.getByTestId("carry")).toHaveText(/10\/10\s*MAX/);
    await expect(page.getByTestId("tutorial-hint")).toHaveText("Bring fish to your booth and sell");

    await standAt(page, -6, 5.15, 20); // behind booth 1's counter
    await expect(page.getByTestId("tutorial-hint")).toHaveText("Hire a fisherman");
    const earned = Number(await page.getByTestId("money").getAttribute("data-value"));
    expect(earned).toBeGreaterThan(0);

    await page.evaluate(() => window.__arcticGame!.grantMoney(50));
    await standAt(page, 2.5, -8.4, 3); // fisherman 1's hiring pad
    await expect(page.getByTestId("tutorial-hint")).toHaveText("Hire a salesperson");

    await page.reload(); // saves on page hide
    await page.waitForFunction(() => window.__arcticGame !== undefined);
    await expect(page.getByTestId("loading")).toHaveCount(0, { timeout: 60_000 });
    await expect(page.getByTestId("tutorial-hint")).toHaveText("Hire a salesperson");
    const hired = await page.evaluate(() => window.__arcticGame!.game.store.getState().staff.hired);
    expect(hired).toContain("fisherman_1");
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
