/**
 * Decides, once per display refresh, whether to draw a frame and how much time it covers, and
 * keeps the frame rate even by lowering the quality level or the frame rate when the device
 * cannot keep up. It never draws much faster than 60 frames a second: on a 120 or 144 Hz
 * display it draws every second refresh, since the game looks no different at twice the cost
 * in power and heat.
 *
 * Why it exists: frames that sometimes take one refresh and sometimes two look far worse than
 * a steady lower rate (uneven motion reads as stutter), and a frame's time has to be the time
 * between the refreshes it is shown on, not the moment its code happened to run.
 *
 * It only reads `requestAnimationFrame` timestamps, so it sees slow frames whatever causes
 * them (scripts or the graphics chip).
 */

export interface FrameGovernorOptions {
    /** How many quality levels there are; level 0 is the cheapest. */
    readonly levels: number;
    /** The level to start at (the best one, or what this device held last time). */
    readonly startLevel: number;
}

/** What the last full second looked like, for the performance read-out. */
export interface FrameStats {
    /** Frames drawn per second. */
    fps: number;
    /** The display's refresh rate as measured, in Hz. */
    refreshHz: number;
    /** Share (0..1) of frames that arrived later than planned. */
    lateShare: number;
    /** Draws once every this many refreshes. */
    refreshesPerFrame: number;
    /** Counts up each time the numbers above change. */
    version: number;
}

export interface FrameGovernor {
    /**
     * Call on every display refresh with `requestAnimationFrame`'s timestamp (ms). Returns the
     * seconds of time the frame to draw now covers, or 0 when this refresh is skipped.
     */
    tick(nowMs: number): number;
    /** Call when the loop restarts after a pause, so the gap is not taken for a slow frame. */
    resume(): void;
    /** The quality level to draw at, 0 (cheapest) to `levels - 1`. */
    readonly level: number;
    readonly stats: Readonly<FrameStats>;
}

/** Frame rates the governor may hold: about 60 a second, about 30 a second. */
const PACE_FRAME_MS = [1000 / 60, 1000 / 30] as const;
/**
 * A pace draws every this many refreshes: the frame time over the refresh time, rounded down
 * unless it is within this much of the next whole number. A 90 Hz display (1.5) draws every
 * refresh rather than at 45; 120 Hz (2) every second one; a display measured at 59 Hz still
 * draws every refresh for "about 60".
 */
const PACE_ROUND_UP = 0.25;
const SLOWEST_PACE = PACE_FRAME_MS.length - 1;

/** Before the first refreshes are measured. */
const ASSUMED_REFRESH_MS = 1000 / 60;
/** Timestamps closer together than this are not refreshes (no display is this fast). */
const SHORTEST_REFRESH_MS = 3;
/** A gap this long is a pause or a one-off stall, not a frame rate: timing starts afresh. */
const STALL_MS = 250;
/** How often the frame rate is judged. */
const WINDOW_MS = 1000;
/** Too few frames in a window to judge it (the loop was mostly stalled). */
const MIN_WINDOW_FRAMES = 8;
/** Nothing is judged this long after starting or resuming: shaders compile, assets decode. */
const WARM_UP_MS = 2500;
/** Nor this long after a change, which stalls for a moment itself (buffers are rebuilt). */
const SETTLE_MS = 1000;
/** More late frames than this share in a window makes it a bad window. */
const LATE_SHARE_LIMIT = 0.1;
/**
 * Bad windows in a row before anything is given up: one bad second is usually the game
 * building something (a new map level, a first effect's shader), not the device's speed.
 */
const BAD_WINDOWS_TO_ACT = 2;
/** A frame is late when it arrives more than this share of a refresh after its turn. */
const LATE_MARGIN = 0.5;
/** Refreshes within these factors of the estimate are the same rate, and refine it. */
const SAME_RATE_MIN = 0.8;
const SAME_RATE_MAX = 1.25;
/** A faster rate is believed once this share of a window's refreshes arrived at it. */
const FASTER_RATE_SHARE = 0.2;
/**
 * When no refresh in a window came at the display's rate, the governor stops drawing for this
 * many refreshes to see how fast the display runs on its own: either the device is too slow
 * (they come quickly again) or the display itself is slower than believed (a phone saving
 * power refreshes 30 times a second), which is not a reason to give up quality.
 */
const IDLE_PROBE_TICKS = 6;
/** A display proven fast is not probed again for this long. */
const IDLE_PROBE_REST_MS = 30_000;
/** Calm time before trying one step back up; doubled after each try that fails. */
const RETRY_MS = 10_000;
const LONGEST_RETRY_MS = 300_000;
/** Windows a step back up is watched for; a bad one among them means the try failed. */
const PROBE_WINDOWS = 3;

type Step = "pace" | "level";

export function createFrameGovernor({ levels, startLevel }: FrameGovernorOptions): FrameGovernor {
    let level = Math.min(Math.max(Math.round(startLevel), 0), levels - 1);
    let pace = 0;
    /** What was given up, in order, so it is given back in reverse. */
    const given: Step[] = [];
    for (let i = level; i < levels - 1; i++) given.push("level");

    let refreshMs = ASSUMED_REFRESH_MS;
    let lastTick = -1;
    let lastFrame = -1;
    let quietUntil = 0;

    let windowStart = 0;
    let ticks = 0;
    let fasterTicks = 0;
    let fasterSum = 0;
    let sameRateTicks = 0;
    let frames = 0;
    let lateFrames = 0;

    let badWindows = 0;
    let calmMs = 0;
    let retryMs = RETRY_MS;
    let probeWindows = 0;
    /** Refreshes left of an idle probe, the fastest one seen in it, and when one may run. */
    let idleTicks = 0;
    let idleFastest = Infinity;
    let idleProbeFrom = 0;

    const stats: FrameStats = {
        fps: 0,
        refreshHz: 1000 / refreshMs,
        lateShare: 0,
        refreshesPerFrame: 1,
        version: 0,
    };

    const refreshesPerFrame = () =>
        Math.max(1, Math.floor((PACE_FRAME_MS[pace] ?? 0) / refreshMs + PACE_ROUND_UP));

    function startWindow(now: number): void {
        windowStart = now;
        ticks = 0;
        fasterTicks = 0;
        fasterSum = 0;
        sameRateTicks = 0;
        frames = 0;
        lateFrames = 0;
    }

    function restart(now: number, quietMs: number): void {
        lastTick = now;
        lastFrame = now;
        quietUntil = Math.max(quietUntil, now + quietMs);
        startWindow(now);
    }

    function changed(now: number): void {
        badWindows = 0;
        calmMs = 0;
        quietUntil = now + SETTLE_MS;
    }

    /** Gives up the cheapest thing left: quality first, then 60 frames a second for 30. */
    function stepDown(now: number): void {
        if (level > 0) {
            level--;
            given.push("level");
        } else if (pace < SLOWEST_PACE) {
            const before = refreshesPerFrame();
            while (pace < SLOWEST_PACE && refreshesPerFrame() === before) {
                pace++;
                given.push("pace");
            }
        } else {
            return;
        }
        changed(now);
    }

    /** Gives back the last thing given up that makes a difference. */
    function stepUp(now: number): void {
        let different = false;
        while (!different && given.length > 0) {
            if (given.pop() === "level") {
                level++;
                different = true;
            } else {
                const before = refreshesPerFrame();
                pace--;
                different = refreshesPerFrame() !== before;
            }
        }
        if (!different) return;
        probeWindows = PROBE_WINDOWS;
        changed(now);
    }

    function endIdleProbe(now: number): void {
        if (idleFastest <= refreshMs * SAME_RATE_MAX) {
            // The display is as fast as believed: the frames are what is slow.
            idleProbeFrom = now + IDLE_PROBE_REST_MS;
            stepDown(now);
        } else {
            // The display itself is slower; nothing to give up for it.
            refreshMs = idleFastest;
            quietUntil = Math.max(quietUntil, now + SETTLE_MS);
        }
        startWindow(now);
    }

    function endWindow(now: number): void {
        const seconds = (now - windowStart) / 1000;
        const lateShare = frames > 0 ? lateFrames / frames : 0;
        const faster = ticks > 0 && fasterTicks >= ticks * FASTER_RATE_SHARE;
        if (faster) refreshMs = fasterSum / fasterTicks;

        stats.fps = frames / seconds;
        stats.refreshHz = 1000 / refreshMs;
        stats.lateShare = lateShare;
        stats.refreshesPerFrame = refreshesPerFrame();
        stats.version++;

        const judged = !faster && now >= quietUntil && frames >= MIN_WINDOW_FRAMES;
        if (judged && lateShare > LATE_SHARE_LIMIT) {
            if (++badWindows >= BAD_WINDOWS_TO_ACT) {
                badWindows = 0;
                if (probeWindows > 0) retryMs = Math.min(retryMs * 2, LONGEST_RETRY_MS);
                probeWindows = 0;
                const noneOnTime = sameRateTicks === 0 && fasterTicks === 0;
                if (noneOnTime && now >= idleProbeFrom) {
                    idleTicks = IDLE_PROBE_TICKS;
                    idleFastest = Infinity;
                } else {
                    stepDown(now);
                }
            }
        } else if (judged) {
            badWindows = 0;
            calmMs += now - windowStart;
            if (probeWindows > 0 && --probeWindows === 0) retryMs = RETRY_MS;
            if (probeWindows === 0 && calmMs >= retryMs) stepUp(now);
        }
        startWindow(now);
    }

    return {
        tick(now) {
            if (lastTick < 0) {
                restart(now, WARM_UP_MS);
                return refreshMs / 1000;
            }
            const sinceTick = now - lastTick;
            if (sinceTick < SHORTEST_REFRESH_MS) return 0;
            if (sinceTick > STALL_MS) {
                // The game moves on by the longest frame it accepts, so a device that is
                // always this slow still plays in real time as far as it can.
                restart(now, SETTLE_MS);
                return STALL_MS / 1000;
            }
            lastTick = now;

            if (idleTicks > 0) {
                if (sinceTick < idleFastest) idleFastest = sinceTick;
                if (--idleTicks > 0) return 0;
                endIdleProbe(now);
                // Draw again, for the time the probe stood still.
                const waited = Math.min(now - lastFrame, STALL_MS);
                lastFrame = now;
                return waited / 1000;
            }

            ticks++;
            if (sinceTick < refreshMs * SAME_RATE_MIN) {
                fasterTicks++;
                fasterSum += sinceTick;
            } else if (sinceTick <= refreshMs * SAME_RATE_MAX) {
                sameRateTicks++;
                refreshMs += (sinceTick - refreshMs) * 0.1;
            }

            const every = refreshesPerFrame();
            const sinceFrame = now - lastFrame;
            let delta = 0;
            if (sinceFrame >= (every - LATE_MARGIN) * refreshMs) {
                frames++;
                if (sinceFrame > (every + LATE_MARGIN) * refreshMs) lateFrames++;
                lastFrame = now;
                delta = sinceFrame / 1000;
            }
            if (now - windowStart >= WINDOW_MS) endWindow(now);
            return delta;
        },
        resume() {
            lastTick = -1;
        },
        get level() {
            return level;
        },
        stats,
    };
}
