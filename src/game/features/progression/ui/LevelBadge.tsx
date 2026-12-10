"use client";

import { useStore } from "zustand";
import type { Game } from "@/game/state/game";
import { getFishingBusinessProgress } from "../progression";

/** "Level 1" with a thin bar for how much of the fishing business is set up. */
export function LevelBadge({ game }: { game: Game }) {
    const progress = useStore(game.store, getFishingBusinessProgress);
    return (
        <div className="hud-chip hud-level" data-testid="level">
            <span className="hud-level__label">Level 1</span>
            <span className="hud-level__bar">
                <span className="hud-level__fill" style={{ width: `${progress * 100}%` }} />
            </span>
        </div>
    );
}
