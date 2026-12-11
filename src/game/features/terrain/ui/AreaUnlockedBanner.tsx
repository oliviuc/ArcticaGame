"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "@/game/core/i18n/i18n";
import type { Game } from "@/game/state/game";

/**
 * "New area unlocked!" stamped over the screen while the camera pulls back over the bigger map.
 * Its CSS animation bounces it in and fades it out; the game carries on underneath.
 */
export function AreaUnlockedBanner({ game }: { game: Game }) {
    const { t } = useTranslation();
    /** Counts expansions, so a new one restarts the animation; 0 shows nothing. */
    const [shown, setShown] = useState(0);

    useEffect(() => game.events.on("mapExpanded", () => setShown((n) => n + 1)), [game]);

    if (shown === 0) return null;
    return (
        <div
            key={shown}
            className="area-banner"
            role="status"
            data-testid="area-banner"
            onAnimationEnd={(event) => {
                if (event.target === event.currentTarget) setShown(0);
            }}
        >
            <span className="area-banner__title">{t("areaUnlocked.title")}</span>
            <span className="area-banner__sub">{t("areaUnlocked.subtitle")}</span>
        </div>
    );
}
