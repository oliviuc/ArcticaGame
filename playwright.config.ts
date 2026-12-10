import { defineConfig } from "@playwright/test";

/**
 * Browser smoke tests for the running game (`npm run test:e2e`). They use the dev-only
 * `window.__arcticGame` handle to set up situations quickly, so they run against `next dev`.
 */
export default defineConfig({
    testDir: "./e2e",
    timeout: 90_000,
    fullyParallel: false,
    workers: 1,
    reporter: "list",
    use: {
        baseURL: "http://localhost:3000",
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        launchOptions: {
            // Software WebGL so the tests also run on machines without a GPU.
            args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        },
    },
    webServer: {
        command: "npm run dev",
        url: "http://localhost:3000",
        reuseExistingServer: true,
        timeout: 120_000,
    },
});
