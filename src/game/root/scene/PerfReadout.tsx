"use client";

import { useEffect, useRef } from "react";
import type { FrameGovernor } from "@/game/core/loop/frameGovernor";
import { tierAt } from "./qualityTiers";

/** Add `?perf` to the address to show the read-out (any build, any device). */
export function isPerfReadoutRequested(): boolean {
    return new URLSearchParams(window.location.search).has("perf");
}

/**
 * A one-line performance read-out for checking a real device: frames per second, the
 * display's refresh rate, late frames, the quality tier and the canvas size in pixels.
 * Numbers and ids only, so it needs no translation. Rewritten once a second.
 */
export function PerfReadout({ governor }: { governor: FrameGovernor }) {
    const line = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let shown = -1;
        let request = requestAnimationFrame(function poll() {
            request = requestAnimationFrame(poll);
            const { stats } = governor;
            if (stats.version === shown || !line.current) return;
            shown = stats.version;
            const canvas = document.querySelector<HTMLCanvasElement>(".game-canvas canvas");
            line.current.textContent = [
                `${stats.fps.toFixed(0)} fps`,
                `${stats.refreshHz.toFixed(0)} Hz / ${stats.refreshesPerFrame}`,
                `late ${(stats.lateShare * 100).toFixed(0)}%`,
                tierAt(governor.level).id,
                canvas ? `${canvas.width}x${canvas.height}` : "",
            ].join(" · ");
        });
        return () => cancelAnimationFrame(request);
    }, [governor]);

    return <div ref={line} className="perf-readout" data-testid="perf-readout" />;
}
