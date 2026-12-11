"use client";

import { useStore } from "zustand";
import { useTranslation } from "@/game/core/i18n/i18n";
import type { Game } from "@/game/state/game";
import { getTutorialHintStep } from "@/game/features/tutorial";

/** The current tutorial step as one short line under the HUD. Gone once the tutorial ends. */
export function TutorialHint({ game }: { game: Game }) {
    const { t } = useTranslation();
    const step = useStore(game.store, getTutorialHintStep);
    if (!step) return null;
    return (
        <div key={step} className="tutorial-hint" data-testid="tutorial-hint">
            {t(`tutorial.${step}`)}
        </div>
    );
}
