"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "@/game/core/i18n/i18n";
import type { Game } from "@/game/state/game";

/** Celebrates finishing a level. Its CSS animation fades it out; the game carries on. */
export function LevelCompleteToast({ game }: { game: Game }) {
    const { t } = useTranslation();
    const [level, setLevel] = useState<number | null>(null);

    useEffect(() => game.events.on("levelCompleted", (event) => setLevel(event.level)), [game]);

    if (level === null) return null;
    return (
        <div
            className="level-toast"
            role="status"
            data-testid="level-toast"
            onAnimationEnd={(event) => {
                if (event.target === event.currentTarget) setLevel(null);
            }}
        >
            <span className="level-toast__icon" aria-hidden>
                🏆
            </span>
            <span className="level-toast__title">{t("levelComplete.title")}</span>
            <span className="level-toast__sub">{t("levelComplete.subtitle", { level })}</span>
        </div>
    );
}
