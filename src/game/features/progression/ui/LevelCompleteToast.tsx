"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "@/game/core/i18n/i18n";
import type { Game } from "@/game/state/game";

/** Celebrates finishing level 1. Its CSS animation fades it out; the game carries on. */
export function LevelCompleteToast({ game }: { game: Game }) {
    const { t } = useTranslation();
    const [shown, setShown] = useState(false);

    useEffect(() => game.events.on("levelCompleted", () => setShown(true)), [game]);

    if (!shown) return null;
    return (
        <div
            className="level-toast"
            role="status"
            data-testid="level-toast"
            onAnimationEnd={(event) => {
                if (event.target === event.currentTarget) setShown(false);
            }}
        >
            <span className="level-toast__icon" aria-hidden>
                🏆
            </span>
            <span className="level-toast__title">{t("levelComplete.title")}</span>
            <span className="level-toast__sub">{t("levelComplete.subtitle", { level: 1 })}</span>
        </div>
    );
}
