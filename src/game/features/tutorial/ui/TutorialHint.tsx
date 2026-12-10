"use client";

import { useStore } from "zustand";
import type { Game } from "@/game/state/game";
import { getTutorialHint } from "../tutorial";

/** The current tutorial step as one short line under the HUD. Gone once the tutorial ends. */
export function TutorialHint({ game }: { game: Game }) {
    const hint = useStore(game.store, getTutorialHint);
    if (!hint) return null;
    return (
        <div key={hint} className="tutorial-hint" data-testid="tutorial-hint">
            {hint}
        </div>
    );
}
