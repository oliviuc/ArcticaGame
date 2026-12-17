import { MAP } from "../src/game/content/map";
import { purchasePosition } from "../src/game/content/purchases";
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

/**
 * Stands just east of the standing tree nearest to a point and runs simulation time: the tree
 * is then the nearest in the axe's reach.
 */
async function standBesideTree(page: Page, nearX: number, nearZ: number, seconds: number) {
    await page.evaluate(
        ([nearX, nearZ, seconds]) => {
            const handle = window.__arcticGame!;
            const { felled } = handle.game.world.terrain.forest;
            let best = -1;
            let bestDistance = Infinity;
            handle.trees().forEach((tree, i) => {
                const distance = Math.hypot(tree.x - nearX, tree.z - nearZ);
                if (felled[i] !== 1 && distance < bestDistance) {
                    best = i;
                    bestDistance = distance;
                }
            });
            const tree = handle.trees()[best];
            if (!tree) throw new Error("no standing tree");
            handle.placePlayer(tree.x + tree.radius + 0.5, tree.z);
            handle.advance(seconds);
        },
        [nearX, nearZ, seconds] as const,
    );
}

/** The tutorial step the game is at (it shows no text, only arrows). */
const tutorialStep = (page: Page) =>
    page.evaluate(() => window.__arcticGame!.game.store.getState().tutorial.step);

test("new game shows the HUD and the first tutorial step", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);
    await expect(page.getByTestId("money")).toHaveAttribute("data-value", "0");
    await expect(page.getByTestId("money").locator("svg.cash-icon")).toBeVisible();
    // Nothing carried yet, so no resource indicator.
    await expect(page.getByTestId("carry-fish")).toBeHidden();
    await expect.poll(() => tutorialStep(page)).toBe("catch_fish");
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

/** Booth 1: behind the counter, and the market's cash pile by the hall's west end. */
const BOOTH_1_OPERATOR = [-3, 8.85] as const;
/** The dock nearest the market: free until the third fisherman is hired. */
const DOCK_1 = [-14.09, 3.62] as const;
const MARKET_CASH = [-6.6, 8.7] as const;
/** The fishermen's hire stop, west of the far dock. */
const FISHER_STOP = [-21.8, -0.9] as const;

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
    await expect
        .poll(() =>
            page.evaluate(() => {
                const scene = window.__arcticScene?.scene;
                return (
                    scene?.getObjectByName("fish flights")?.visible &&
                    scene.getObjectByName("Catch splash dock_1")?.visible
                );
            }),
        )
        .toBe(true);
    await expect(fish).toBeVisible();
    await expect(fish.locator("svg.quest-fish")).toBeVisible();
    await expect(fish).toHaveText(/^[1-9]\/10$/);

    await standAt(page, -7.6, 1.7, 3); // fish basket drop pad
    await expect(fish).toHaveAttribute("data-count", "0");
    await expect(fish).toBeHidden();
    expect(errors).toEqual([]);
});

test("sales pile up as cash that the player walks over to collect", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);

    await standAt(page, ...DOCK_1, 24);
    await expect(page.getByTestId("carry-fish")).toHaveText(/10\/10\s*MAX/);
    await expect.poll(() => tutorialStep(page)).toBe("sell_fish");

    await standAt(page, ...BOOTH_1_OPERATOR, 20);
    await expect.poll(() => tutorialStep(page)).toBe("collect_cash");
    const selling = await economy(page);
    expect(selling.money).toBe(0); // nothing reaches the wallet by itself
    expect(selling.cash.market).toBeGreaterThan(0);
    expect(selling.cash.market).toBe(selling.totalEarned);

    await standAt(page, ...MARKET_CASH, 1.5);
    await expect.poll(() => tutorialStep(page)).toBe("hire_fisherman");
    const collected = await economy(page);
    expect(collected.money).toBeGreaterThanOrEqual(selling.totalEarned);
    expect(collected.money).toBe(collected.totalEarned); // all of it, exactly once
    expect(collected.cash.market).toBe(0);
    await expect(page.getByTestId("money")).toHaveAttribute("data-value", String(collected.money));
    expect(errors).toEqual([]);
});

test("serving in person builds a sale streak that tips, and walking away ends it", async ({
    page,
}) => {
    const errors: string[] = [];
    await startNewGame(page, errors);

    // Full shelves and a queue that grew while nobody served, then the player steps in.
    await page.evaluate(() => {
        const handle = window.__arcticGame!;
        handle.give("fish", 30, "market");
        handle.advance(25);
    });
    const sales: { money: number; tip: number; streak: number }[] = [];
    await page.exposeFunction("recordSale", (sale: (typeof sales)[number]) => sales.push(sale));
    await page.evaluate(([x, z]) => {
        const handle = window.__arcticGame!;
        const record = (window as unknown as { recordSale: (sale: object) => void }).recordSale;
        handle.game.events.on("saleCompleted", ({ money, tip, streak }) =>
            record({ money, tip, streak }),
        );
        handle.placePlayer(x, z);
    }, BOOTH_1_OPERATOR);

    const chip = page.getByTestId("sale-streak");
    await expect(chip).toBeVisible();
    await expect
        .poll(async () => Number(await chip.getAttribute("data-streak")), { timeout: 15_000 })
        .toBeGreaterThanOrEqual(4);
    await expect(chip).toContainText("tip");
    const tips = sales.reduce((sum, sale) => sum + sale.tip, 0);
    expect(tips).toBeGreaterThan(0);
    // The tips are real money, on the pile with the takings.
    const { cash } = await economy(page);
    expect(cash.market).toBeGreaterThanOrEqual(sales.reduce((sum, sale) => sum + sale.money, 0));

    await standAt(page, 0, 0, 4);
    await expect(chip).toBeHidden();
    expect(await page.evaluate(() => window.__arcticGame!.game.world.customers.streak)).toBe(0);
    expect(errors).toEqual([]);
});

test("hire, and keep progress and uncollected cash after a reload", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);

    await standAt(page, ...DOCK_1, 16);
    await standAt(page, ...BOOTH_1_OPERATOR, 20);
    await standAt(page, ...MARKET_CASH, 1.5);
    await page.evaluate(() => window.__arcticGame!.grantMoney(50));
    await standAt(page, ...FISHER_STOP, 3); // the fishermen's hiring pad, beside dock 3
    await expect.poll(() => tutorialStep(page)).toBe("done");

    // Sell more and leave the money on the pile.
    await standAt(page, ...DOCK_1, 16);
    await standAt(page, ...BOOTH_1_OPERATOR, 20);
    await standAt(page, 0, 0, 0.1);
    const before = await economy(page);
    expect(before.cash.market).toBeGreaterThan(0);

    await page.reload(); // saves on page hide
    await page.waitForFunction(() => window.__arcticGame !== undefined);
    await expect(page.getByTestId("loading")).toHaveCount(0, { timeout: 60_000 });
    await expect.poll(() => tutorialStep(page)).toBe("done");
    const hired = await page.evaluate(() => window.__arcticGame!.game.store.getState().staff.hired);
    expect(hired).toContain("fisherman_1");
    const after = await economy(page);
    expect(after.money).toBe(before.money);
    expect(after.cash.market).toBe(before.cash.market);

    // Collecting after the reload credits it exactly once.
    await standAt(page, ...MARKET_CASH, 2);
    const final = await economy(page);
    expect(final.money).toBe(before.money + (before.cash.market ?? 0));
    expect(final.cash.market).toBe(0);
    expect(errors).toEqual([]);
});

/** Makes the first sale, then buys every hire and the market's second level. */
async function buyEverything(page: Page) {
    await standAt(page, ...DOCK_1, 3);
    await standAt(page, -3, 8.85, 12); // first sale unlocks hiring
    await page.evaluate(() => window.__arcticGame!.grantMoney(1250));
    const pads: readonly (readonly [number, number])[] = [
        FISHER_STOP,
        [-5.9, 11.7],
        FISHER_STOP, // every fisherman is hired on the one pad
        [0.6, 9.3], // the market's second level
        [-5.9, 11.7], // the second salesperson, on the first one's pad
        FISHER_STOP,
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

test("level 2 brings out one axe beside a tree, fells it into a log burst and leaves extra logs", async ({
    page,
}) => {
    const errors: string[] = [];
    await startNewGame(page, errors);
    await page.evaluate(() => window.__arcticGame!.grantMoney(3000));
    await standAt(page, ...FISHER_STOP, 4);
    await standAt(page, -2.9, -2.5, 4);
    expect(await mapLevel(page)).toBe(2);
    const visibleAxe = () =>
        page.evaluate(() => window.__arcticScene?.scene.getObjectByName("Axes")?.visible ?? false);
    // Out of the north gate, away from the trees: no axe.
    await standAt(page, -4.875, -23, 0.25);
    await expect.poll(visibleAxe).toBe(false);
    const loose = () =>
        page.evaluate(() => window.__arcticGame!.game.world.groundLoot.items.length);
    // Beside the pines east of the north path the axe comes out; three blows fell a tree, whose
    // logs burst onto the snow and then fly into the bag one after another.
    await standAt(page, -1.5, -26.55, 0.3);
    await expect.poll(visibleAxe).toBe(true);
    await standAt(page, -1.5, -26.55, 1.6);
    await expect(page.getByTestId("carry-log")).toHaveAttribute("data-count", "2");
    await expect(page.getByTestId("tally-log")).toContainText("+2");
    expect(await loose()).toBe(0);
    // Two more trees in quick succession make a TIMBER chain; with the bag nearly full, only
    // one of their logs fits and the rest stay loose on the snow.
    await page.evaluate(() => window.__arcticGame!.give("log", 7));
    await standBesideTree(page, -1.5, -26.55, 0.65);
    await standBesideTree(page, -1.5, -26.55, 0.65);
    await expect(page.getByTestId("timber-chain")).toHaveAttribute("data-chain", /^[2-9]$/);
    await expect(page.getByTestId("carry-log")).toHaveAttribute("data-count", "10");
    const dropped = await loose();
    expect(dropped).toBeGreaterThan(0);
    await expect
        .poll(() =>
            page.evaluate(() => window.__arcticScene?.scene.getObjectByName("Loose logs")?.visible),
        )
        .toBe(true);
    await standAt(page, -18.2, -9.4, 3);
    await expect.poll(visibleAxe).toBe(false);
    await expect(page.getByTestId("carry-log")).toHaveAttribute("data-count", "0");
    await page.evaluate(() => {
        const handle = window.__arcticGame!;
        const log = handle.game.world.groundLoot.items[0];
        if (!log) throw new Error("expected a loose log");
        handle.placePlayer(log.x, log.z);
        handle.advance(0.05);
    });
    expect(await loose()).toBeLessThan(dropped);
    await expect(page.getByTestId("carry-log")).toBeVisible();
    await standAt(page, 0, 0, 30);
    expect(await loose()).toBe(0);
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
    const menu = await page.getByRole("button", { name: "Open menu" }).boundingBox();
    expect(money && menu).toBeTruthy();
    if (!money || !menu) return;
    expect(money.x + money.width).toBeLessThanOrEqual(menu.x);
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

    await expect(page.getByTestId("money")).toHaveText(/1\s250/);
    expect(await page.evaluate(() => document.documentElement.lang)).toBe("ru");

    await page.reload();
    await expect(page.getByTestId("loading")).toHaveCount(0, { timeout: 60_000 });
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
    await expect.poll(() => tutorialStep(page)).toBe("catch_fish");
    expect(errors).toEqual([]);
});

test("reel a double in the green, and a tap anywhere on the screen reels", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);
    await expect(page.locator(".reel-meter")).toHaveCount(0);
    // Pull in the same frame the meter lights up: a browser round trip after it lights up can
    // take longer than a full cast on software WebGL. Space is the keyboard's tap.
    const pull = page.waitForFunction(() => {
        if (!document.querySelector(".reel-meter.ready")) return false;
        window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space" }));
        return true;
    });
    await standAt(page, ...DOCK_1, 0);
    await pull;
    await expect(page.getByTestId("carry-fish")).toHaveAttribute("data-count", "2");
    await expect(page.locator(".catch-feedback")).toContainText("Perfect!");
    // A real tap in the middle of the screen pulls too (a miss this early in the cast), and
    // neither brings the joystick up under the finger nor nudges the player off the dock.
    await page.evaluate(() => {
        const h = window.__arcticGame!;
        (window as unknown as { pulls: number }).pulls = 0;
        h.game.events.on("reelResult", () => (window as unknown as { pulls: number }).pulls++);
    });
    const box = await page.locator(".joystick-zone").boundingBox();
    if (!box) throw new Error("no play area");
    await expect(page.locator(".joystick.is-hidden-at-rest")).toHaveCount(1);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 4, box.y + box.height / 2 + 3);
    await expect(page.locator(".joystick.is-active")).toHaveCount(0);
    await page.mouse.up();
    await expect(page.locator(".reel-meter")).toHaveCount(1);
    await expect
        .poll(() => page.evaluate(() => (window as unknown as { pulls: number }).pulls))
        .toBe(1);
    await page.keyboard.down("ArrowRight");
    await expect(page.locator(".reel-meter")).toHaveCount(0);
    await page.keyboard.up("ArrowRight");
    expect(errors).toEqual([]);
});

test("the forest opens in stages and the village map pauses the game", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);
    await page.evaluate(() => {
        const h = window.__arcticGame!;
        h.reach("level2");
        h.grantMoney(1000);
        h.advance(4);
    });
    const wilds = () =>
        page.evaluate(() => {
            const scene = window.__arcticScene!.scene;
            return [!!scene.getObjectByName("Bears"), !!scene.getObjectByName("Ore rocks")];
        });
    await expect(page.locator(".quest")).toContainText("Gather logs");
    expect(await wilds()).toEqual([false, false]);
    async function deliver(amount: number, x: number, z: number) {
        await page.evaluate((amount) => window.__arcticGame!.give("log", amount), amount);
        await standAt(page, x, z, 5);
        await standAt(page, 0, 0, 0.2);
    }
    await deliver(10, -18.2, -9.4);
    expect(await wilds()).toEqual([false, false]);
    await deliver(10, -18.2, -9.4);
    expect(await wilds()).toEqual([false, false]);
    // The lumber yard stands: the tutorial is over, and nothing after it is guided.
    await expect(page.locator(".quest")).toHaveCount(0);
    await deliver(10, MAP.grill.buildPad.x, MAP.grill.buildPad.z);
    expect(await wilds()).toEqual([false, false]);
    await deliver(2, MAP.grill.buildPad.x, MAP.grill.buildPad.z);
    // The grill brings the bears, but no ore yet.
    await expect.poll(wilds).toEqual([true, false]);
    await expect(page.getByTestId("area-banner")).toContainText("Bears on the loose!");
    await deliver(10, MAP.cannery.buildPad.x, MAP.cannery.buildPad.z);
    expect(await wilds()).toEqual([true, false]);
    await deliver(6, MAP.cannery.buildPad.x, MAP.cannery.buildPad.z);
    // The ore comes with the cannery.
    await expect.poll(wilds).toEqual([true, true]);
    await expect(page.getByTestId("area-banner")).toContainText("Crystal ore unlocked!");
    await expect(page.locator(".quest")).toHaveCount(0);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.getByRole("button", { name: "Village map" }).click();
    const map = page.getByRole("dialog", { name: "Village map" });
    await expect(map).toBeVisible();
    await expect(map.locator("li.built")).toHaveCount(5);
    const t = await simTime(page);
    await waitForSmoothFrames(page);
    expect(await simTime(page)).toBe(t);
    await page.keyboard.press("Escape");
    await expect(map).toHaveCount(0);
    await expect.poll(() => simTime(page)).toBeGreaterThan(t);
    expect(await mapLevel(page)).toBe(2);
    expect(errors).toEqual([]);
});

test("each worker drops onto the pad where they were hired", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);
    await page.evaluate(() => {
        const h = window.__arcticGame!;
        h.reach("cannery");
        h.grantMoney(3000);
        h.advance(5);
    });
    // The simulation jumps through the reveal. Give the renderer time to mount
    // the new map and compile its shaders before timing a worker's arrival.
    await waitForSmoothFrames(page);

    const hires = ["fisherman_2", "salesperson_1", "lumberjack_1", "hunter_1", "miner_1"] as const;
    for (const worker of hires) {
        const { x, z } = purchasePosition(2, worker);
        const hire = [worker, x, z] as const;
        const arrival = await page.evaluate(([worker, x, z]) => {
            const h = window.__arcticGame!;
            h.placePlayer(x, z);
            for (let i = 0; i < 85; i++) {
                h.advance(0.05);
                const entity = h.game.world.staff.workers.find((person) => person.id === worker);
                if (entity) return { x: entity.x, z: entity.z, phase: entity.phase };
            }
            return null;
        }, hire);
        expect(arrival?.phase).toBe("arriving");
        expect(arrival?.x).toBeCloseTo(hire[1]);
        expect(arrival?.z).toBeCloseTo(hire[2]);
        const hasCelebration = () =>
            page.evaluate(
                (worker) => !!window.__arcticScene?.scene.getObjectByName(`Hire goods: ${worker}`),
                hire[0],
            );
        await expect.poll(hasCelebration).toBe(true);
        await page.evaluate(() => window.__arcticGame!.advance(5));
        await expect.poll(hasCelebration).toBe(false);
    }
    expect(errors).toEqual([]);
});

test("a bear rears up and bites a player who stays put, and five blows knock it out", async ({
    page,
}) => {
    const errors: string[] = [];
    await startNewGame(page, errors);
    const fight = await page.evaluate(() => {
        const h = window.__arcticGame!;
        h.reach("grill");
        h.advance(4);
        const { hunting, player } = h.game.world;
        const bearX = () => hunting.x[0] ?? 0;
        const bearZ = () => hunting.z[0] ?? 0;
        const seen = { rearing: 0, bites: 0, hits: 0 };
        h.game.events.on("bearRearing", () => seen.rearing++);
        h.game.events.on("bearBit", () => seen.bites++);
        h.game.events.on("bearHit", () => seen.hits++);
        // Near bear 0 but out of the club's reach: it comes up, rears and pounces.
        h.placePlayer(bearX() - 3.2, bearZ());
        for (let i = 0; i < 80 && seen.bites === 0; i++) h.advance(0.05);
        const healthAfterBite = player.health;
        // Then right beside it: the club does the rest.
        for (let i = 0; i < 80 && hunting.health[0] !== 0; i++) {
            h.placePlayer(bearX() - 1.2, bearZ());
            h.advance(0.05);
        }
        return { ...seen, healthAfterBite, knockedOut: hunting.health[0] === 0 };
    });
    expect(fight.rearing).toBeGreaterThan(0);
    expect(fight.bites).toBeGreaterThan(0);
    expect(fight.healthAfterBite).toBeLessThanOrEqual(7);
    expect(fight.hits).toBe(5);
    expect(fight.knockedOut).toBe(true);
    await expect(page.getByTestId("carry-meat")).toHaveAttribute("data-count", "4");
    await expect(page.getByTestId("hurt-flash")).toHaveCount(1);
    expect(errors).toEqual([]);
});

test("a pinned project and a paid flight after the first hire", async ({ page }) => {
    const errors: string[] = [];
    await startNewGame(page, errors);
    await page.evaluate(() => window.__arcticGame!.grantMoney(50));
    await standAt(page, ...FISHER_STOP, 4);
    await standAt(page, 0, 0, 0.2);
    await page.evaluate(() => window.__arcticGame!.give("fish", 10));
    const suggestion = page.locator(".next-stop");
    await suggestion.tap();
    await expect(suggestion).toHaveAttribute("aria-pressed", "true");
    await page.locator(".sky-button").tap();
    const board = page.getByRole("dialog", { name: "Sky routes" });
    await expect(board).toBeVisible();
    const flight = board.locator("article button").first();
    await expect(flight).toBeEnabled();
    const price = Number((await flight.innerText()).split("$")[1]);
    const before = await page.evaluate(() => window.__arcticGame!.game.world.time);
    await page.evaluate(
        () =>
            new Promise<void>((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
            ),
    );
    expect(await page.evaluate(() => window.__arcticGame!.game.world.time)).toBe(before);
    await flight.tap();
    await expect(board).toHaveCount(0);
    expect((await economy(page)).money).toBe(price);
    await page.reload();
    await page.waitForFunction(() => window.__arcticGame !== undefined);
    expect(
        await page.evaluate(() => window.__arcticGame!.game.store.getState().freight.visited),
    ).toHaveLength(1);
    expect((await economy(page)).money).toBe(price);
    expect(errors).toEqual([]);
});

test("Polar Cup tracks the first timed grill bonus and pauses for route planning", async ({
    page,
}) => {
    const errors: string[] = [];
    await startNewGame(page, errors);
    await page.evaluate(() => {
        const g = window.__arcticGame!;
        g.reach("cannery");
        g.advance(20);
        g.grantMoney(400);
        const s = g.game.store.getState();
        g.game.store.setState({ freight: { ...s.freight, tours: 1 } });
        g.placePlayer(13.6, -6.5);
    });
    await page.locator(".sky-button").tap();
    await page.locator(".sky-tabs button").last().tap();
    await expect(page.locator(".cup-goals>div")).toHaveCount(3);
    await page.locator(".cup-go").tap();
    await expect(page.locator(".cup-tracker")).toBeVisible();
    expect((await economy(page)).money).toBe(150);
    await page.evaluate(() => window.__arcticGame!.give("meat", 15, "building:grill"));
    await page.waitForFunction(() => {
        if (!document.querySelector('[data-station="grill"].ready')) return false;
        window.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, code: "Space" }));
        return true;
    });
    await expect
        .poll(() => page.evaluate(() => window.__arcticGame!.game.world.skillChain.chain))
        .toBe(1);
    await expect
        .poll(() =>
            page.evaluate(
                () =>
                    window.__arcticGame!.game.store.getState().inventories.storage.items.steak ?? 0,
            ),
        )
        .toBeGreaterThanOrEqual(2);
    await page.locator(".sky-button").tap();
    const readTime = () =>
        page.evaluate(() => window.__arcticGame!.game.store.getState().cup.seconds);
    const elapsed = await readTime();
    expect(elapsed).not.toBeNull();
    await page.locator(".sky-tabs button").last().tap();
    expect(await readTime()).toBe(elapsed);
    expect(errors).toEqual([]);
});
