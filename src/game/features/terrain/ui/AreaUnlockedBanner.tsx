"use client";
import { useEffect, useState } from "react";
import { useTranslation } from "@/game/core/i18n/i18n";
import type { Game } from "@/game/state/game";

const announcements = {
    cabin: ["areaUnlocked.title", "areaUnlocked.subtitle"],
    lumber_yard: ["hud.yardTitle", "hud.yardText"],
    grill: ["hud.wildTitle", "hud.wildText"],
    cannery: ["hud.trailsTitle", "hud.trailsText"],
} as const;

export function AreaUnlockedBanner({ game }: { game: Game }) {
    const { t } = useTranslation();
    const [stage, setStage] = useState<keyof typeof announcements | null>(null);
    useEffect(() => {
        const expanded = game.events.on("mapExpanded", () => setStage("cabin"));
        const built = game.events.on("purchaseCompleted", ({ purchase }) => {
            if (purchase === "lumber_yard" || purchase === "grill" || purchase === "cannery")
                setStage(purchase);
        });
        return () => {
            expanded();
            built();
        };
    }, [game]);
    if (!stage) return null;
    const [title, subtitle] = announcements[stage];
    return (
        <div
            key={stage}
            className="area-banner"
            role="status"
            data-testid="area-banner"
            onAnimationEnd={(event) => {
                if (event.target === event.currentTarget) setStage(null);
            }}
        >
            <span className="area-banner__title">{t(title)}</span>
            <span className="area-banner__sub">{t(subtitle)}</span>
        </div>
    );
}
