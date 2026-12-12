"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { FrameGovernor } from "@/game/core/loop/frameGovernor";

interface FrameDriverProps {
    readonly governor: FrameGovernor;
    readonly paused: boolean;
    readonly onLevelChange: (level: number) => void;
}

/**
 * The game's one `requestAnimationFrame` loop. The canvas never runs its own (`frameloop`
 * is "never"): each display refresh the governor says whether to draw and how much time the
 * frame covers, and the canvas is advanced by exactly that. Every `useFrame` therefore gets
 * the time between the refreshes its frame is shown on, which keeps motion even; the canvas's
 * own loop measures when its code ran, which wobbles by milliseconds.
 */
export function FrameDriver({ governor, paused, onLevelChange }: FrameDriverProps) {
    const advance = useThree((state) => state.advance);
    /** Seconds of frames drawn so far: the canvas clock, which stands still while paused. */
    const elapsed = useRef(0);

    useEffect(() => {
        if (paused) return;
        governor.resume();
        let level = governor.level;
        let request = requestAnimationFrame(function tick(now: number) {
            request = requestAnimationFrame(tick);
            const delta = governor.tick(now);
            if (delta === 0) return;
            elapsed.current += delta;
            advance(elapsed.current);
            if (governor.level !== level) {
                level = governor.level;
                onLevelChange(level);
            }
        });
        return () => cancelAnimationFrame(request);
    }, [governor, paused, advance, onLevelChange]);

    return null;
}
