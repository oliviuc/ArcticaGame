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
    await waitForSmoothFrames(page);
}

/**
 * Waits for 10 frames in a row under 200 ms. The scene's first frames compile its shaders,
 * which with software WebGL stalls for a second or more and would eat into timed input.
 */
function waitForSmoothFrames(page: Page) {
    return page.evaluate(
        () =>
            new Promise<void>((resolve) => {
                let last = performance.now();
                let smooth = 0;
                const tick = (now: number) => {
                    smooth = now - last < 200 ? smooth + 1 : 0;
                    last = now;
                    if (smooth >= 10) resolve();
                    else requestAnimationFrame(tick);
                };
                requestAnimationFrame(tick);
            }),
    );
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
    await expect(page.getByTestId("tutorial-hint")).toHaveText("Stand on a dock to fish");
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
const BOOTH_1_OPERATOR = [-6, 6.65] as const;
/** The dock nearest the market: free until the third fisherman is hired. */
const DOCK_1 = [-12.4, 4.6] as const;
const BOOTH_1_CASH = [-3.4, 6.8] as const;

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

    await standAt(page, ...DOCK_1, 1.6); // the first catch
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

    await standAt(page, ...DOCK_1, 16);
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

    await standAt(page, ...DOCK_1, 16);
    await standAt(page, ...BOOTH_1_OPERATOR, 20);
    await standAt(page, ...BOOTH_1_CASH, 1.5);
    await page.evaluate(() => window.__arcticGame!.grantMoney(50));
    await standAt(page, -16.3, -0.65, 3); // fisherman 1's hiring pad, behind dock 3
    await expect(page.getByTestId("tutorial-hint")).toHaveText("Hire a salesperson");

    // Sell more and leave the money on the pile.
    await standAt(page, ...DOCK_1, 16);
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

/** Makes the first sale, then buys every hire and booth. */
async function buyEverything(page: Page) {
    await standAt(page, ...DOCK_1, 3);
    await standAt(page, -6, 6.65, 12); // first sale unlocks hiring
    await page.evaluate(() => window.__arcticGame!.grantMoney(1575));
    const pads: readonly (readonly [number, number])[] = [
        [-16.3, -0.65],
        [-6, 1.7],
        [-13.7, 0.85],
        [0, 8.1],
        [0, 1.7],
        [6, 8.1],
        [-11.1, 2.35],
        [6, 1.7],
    ];
    for (const [x, z] of pads) await standAt(page, x, z, 3);
}

const mapLevel = (page: Page) =>
    page.evaluate(() => window.__arcticGame!.game.store.getState().terrain.level);

test("buying everything completes level 1", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);
    await buyEverything(page);
    await expect(page.getByTestId("level-toast")).toContainText("Fishing Business Established!");
    const done = await page.evaluate(
        () => window.__arcticGame!.game.store.getState().progression.levelComplete,
    );
    expect(done).toBe(true);
    expect(errors).toEqual([]);
});

test("upgrading the house grows the map, which stays grown after a reload", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);
    await buyEverything(page);
    expect(await mapLevel(page)).toBe(1);
    await page.evaluate(() => window.__arcticGame!.grantMoney(2000));
    await standAt(page, -2.9, -2.5, 8); // the house upgrade's pad, beside the hut
    expect(await mapLevel(page)).toBe(2);
    await expect(page.getByTestId("area-banner")).toBeVisible();

    // Out through the west gate, into the forest.
    await standAt(page, -34, -0.5, 0.1);
    await page.evaluate(() => {
        window.__arcticGame!.move(-1, 0);
        window.__arcticGame!.advance(3);
        window.__arcticGame!.move(0, 0);
    });
    expect((await playerPosition(page)).x).toBeLessThan(-40);

    await page.reload(); // saves on page hide
    await page.waitForFunction(() => window.__arcticGame !== undefined);
    await expect(page.getByTestId("loading")).toHaveCount(0, { timeout: 60_000 });
    expect(await mapLevel(page)).toBe(2);
    expect(errors).toEqual([]);
});

const simTime = (page: Page) => page.evaluate(() => window.__arcticGame!.game.world.time);

/** Waits for the menu's open/close transitions, so measurements see its final layout. */
async function menuSettled(page: Page) {
    await page
        .locator(".game-menu")
        .evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
}

test("HUD fits a 320px wide phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const errors: string[] = [];
    await startNewGame(page, errors);
    const money = await page.getByTestId("money").boundingBox();
    const level = await page.getByTestId("level").boundingBox();
    const menu = await page.getByRole("button", { name: "Open menu" }).boundingBox();
    expect(money && level && menu).toBeTruthy();
    if (!money || !level || !menu) return;
    expect(money.x + money.width).toBeLessThanOrEqual(level.x);
    expect(level.x + level.width).toBeLessThanOrEqual(menu.x);
    expect(menu.x + menu.width).toBeLessThanOrEqual(320);
    expect(menu.width).toBeGreaterThanOrEqual(48);
    // The open menu fits too, and its controls are thumb-sized.
    await page.getByTestId("menu-button").click();
    await menuSettled(page);
    const panel = await page.getByRole("dialog", { name: "Menu" }).boundingBox();
    const resume = await page.getByTestId("menu-resume").boundingBox();
    expect(panel && resume).toBeTruthy();
    if (!panel || !resume) return;
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x + panel.width).toBeLessThanOrEqual(320);
    expect(resume.height).toBeGreaterThanOrEqual(48);
    expect(errors).toEqual([]);
});

test("the menu pauses the game and closes with resume, the X or the backdrop", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);
    const menu = page.getByRole("dialog", { name: "Menu" });
    const toggle = page.getByTestId("menu-button");
    await expect(menu).toBeHidden();

    await toggle.click();
    await expect(menu).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(toggle).toHaveAccessibleName("Close menu");
    const pausedAt = await simTime(page);
    await page.waitForTimeout(500);
    expect(await simTime(page)).toBe(pausedAt);

    await page.getByTestId("menu-resume").click();
    await expect(menu).toBeHidden();
    await expect.poll(() => simTime(page)).toBeGreaterThan(pausedAt);

    await toggle.click();
    await expect(menu).toBeVisible();
    await toggle.click(); // the X
    await expect(menu).toBeHidden();

    await toggle.click();
    await expect(menu).toBeVisible();
    await page.mouse.click(30, 760); // outside the panel
    await expect(menu).toBeHidden();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");

    await toggle.click();
    await expect(menu).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();

    // Sound toggles from the menu and is remembered as a device setting.
    await toggle.click();
    await page.getByTestId("menu-sound").click();
    await expect(page.getByTestId("menu-sound")).toHaveAttribute("aria-checked", "false");
    expect(await page.evaluate(() => localStorage.getItem("arctic-typhoon:muted"))).toBe("1");
    expect(errors).toEqual([]);
});

test("switching to Russian translates the game and is remembered", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);
    await page.evaluate(() => window.__arcticGame!.grantMoney(1250));
    await page.getByTestId("menu-button").click();
    await page.getByTestId("menu-language-ru").click();
    await expect(page.getByTestId("menu-language-ru")).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("dialog", { name: "Меню" })).toBeVisible();
    await page.getByTestId("menu-resume").click();

    // Money moved the tutorial on to hiring.
    await expect(page.getByTestId("tutorial-hint")).toHaveText("Найми рыбака");
    await expect(page.getByTestId("level")).toContainText("Уровень 1");
    await expect(page.getByTestId("money")).toHaveText(/1\s250/);
    expect(await page.evaluate(() => document.documentElement.lang)).toBe("ru");

    await page.reload();
    await expect(page.getByTestId("loading")).toHaveCount(0, { timeout: 60_000 });
    await expect(page.getByTestId("tutorial-hint")).toHaveText("Найми рыбака");
    await expect(page.getByRole("button", { name: "Открыть меню" })).toBeVisible();
    expect(errors).toEqual([]);
});

test("restart asks first, then starts a brand-new game", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);
    await page.evaluate(() => window.__arcticGame!.grantMoney(500));
    const hasSave = () => page.evaluate(() => localStorage.getItem("arctic-typhoon:save") !== null);
    await expect.poll(hasSave, { timeout: 10_000 }).toBe(true); // autosaved
    await page.getByTestId("menu-button").click();
    const confirm = page.getByTestId("menu-restart-confirm");
    await expect(confirm).toBeHidden();
    await page.getByTestId("menu-restart").click();
    await expect(confirm).toBeVisible();
    // Cancelling keeps everything.
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(confirm).toBeHidden();
    await expect(page.getByTestId("money")).toHaveAttribute("data-value", "500");

    await page.getByTestId("menu-restart").click();
    const reloaded = page.waitForEvent("load");
    await confirm.click();
    await reloaded;
    await page.waitForFunction(() => window.__arcticGame !== undefined);
    await expect(page.getByTestId("loading")).toHaveCount(0, { timeout: 60_000 });
    await expect(page.getByTestId("money")).toHaveAttribute("data-value", "0");
    await expect(page.getByTestId("tutorial-hint")).toHaveText("Stand on a dock to fish");
    expect(errors).toEqual([]);
});
