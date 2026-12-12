import { defineConfig } from "@playwright/test";

/**
 * Performance checks for the running game (`npm run perf`): they measure fixed scenes and fail
 * when a budget from docs/PERFORMANCE.md is exceeded. Unlike the browser tests they run on the
 * machine's real graphics chip, one at a time, against `next dev` (they need the dev-only
 * `window.__arcticGame` and `window.__arcticScene` handles).
 */
export default defineConfig({
    testDir: "./perf",
    timeout: 180_000,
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
            args: [
                ...(process.platform === "darwin" ? ["--use-angle=metal"] : []),
                "--enable-gpu",
                "--ignore-gpu-blocklist",
                // Exact heap sizes, for the memory allocated per frame.
                "--enable-precise-memory-info",
            ],
        },
    },
    webServer: {
        command: "npm run dev",
        url: "http://localhost:3000",
        reuseExistingServer: true,
        timeout: 120_000,
    },
});
