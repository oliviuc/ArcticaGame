"use client";

import { MoneyCounter } from "@/game/features/economy/ui/MoneyCounter";
import { CarriedResources } from "@/game/features/player/ui/CarriedResources";
import { Joystick } from "@/game/features/player/ui/Joystick";
import { useKeyboardMovement } from "@/game/features/player/ui/useKeyboardMovement";
import { LevelBadge } from "@/game/features/progression/ui/LevelBadge";
import { LevelCompleteToast } from "@/game/features/progression/ui/LevelCompleteToast";
import { TutorialHint } from "@/game/features/tutorial/ui/TutorialHint";
import type { Game } from "@/game/state/game";

interface HudProps {
    readonly game: Game;
    readonly muted: boolean;
    readonly onToggleMuted: () => void;
}

/** Minimal DOM HUD over the canvas. The joystick zone sits under the HUD chips. */
export function Hud({ game, muted, onToggleMuted }: HudProps) {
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
                    <button
                        type="button"
                        className="hud-button"
                        onClick={onToggleMuted}
                        aria-label={muted ? "Turn sound on" : "Turn sound off"}
                        aria-pressed={muted}
                    >
                        {muted ? "🔇" : "🔊"}
                    </button>
                </div>
                <TutorialHint game={game} />
            </div>
            <LevelCompleteToast game={game} />
        </>
    );
}
