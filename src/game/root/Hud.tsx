"use client";

import { MoneyCounter } from "@/game/features/economy/ui/MoneyCounter";
import { CarriedResources } from "@/game/features/player/ui/CarriedResources";
import { Joystick } from "@/game/features/player/ui/Joystick";
import { useKeyboardMovement } from "@/game/features/player/ui/useKeyboardMovement";
import { LevelBadge } from "@/game/features/progression/ui/LevelBadge";
import { LevelCompleteToast } from "@/game/features/progression/ui/LevelCompleteToast";
import { AreaUnlockedBanner } from "@/game/features/terrain/ui/AreaUnlockedBanner";
import { TutorialHint } from "@/game/features/tutorial/ui/TutorialHint";
import type { Game } from "@/game/state/game";

/**
 * Minimal DOM HUD over the canvas. The joystick zone sits under the HUD chips. The menu button
 * in the top-right corner belongs to `GameMenu`, which layers above the HUD.
 */
export function Hud({ game }: { game: Game }) {
    useKeyboardMovement(game);
    return (
        <>
            <Joystick game={game} />
            <div className="hud">
                <div className="hud__row">
                    <div className="hud__stack">
                        <MoneyCounter game={game} />
                        <CarriedResources game={game} />
                    </div>
                    <LevelBadge game={game} />
                </div>
                <TutorialHint game={game} />
            </div>
            <LevelCompleteToast game={game} />
            <AreaUnlockedBanner game={game} />
        </>
    );
}
