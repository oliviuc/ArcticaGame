"use client";

import { useStore } from "zustand";
import { useTranslation } from "@/game/core/i18n/i18n";
import type { Game } from "@/game/state/game";
import { CURRENT_LEVEL, getFishingBusinessProgress } from "@/game/features/progression";

/** "Level N" with a thin bar for how much of the fishing business is set up. */
export function LevelBadge({ game }: { game: Game }) {
    const { t } = useTranslation();
    const progress = useStore(game.store, getFishingBusinessProgress);
    return (
        <div className="hud-chip hud-level" data-testid="level">
            <span className="hud-level__label">{t("hud.level", { level: CURRENT_LEVEL })}</span>
            <span className="hud-level__bar">
                <span className="hud-level__fill" style={{ width: `${progress * 100}%` }} />
            </span>
        </div>
    );
}
