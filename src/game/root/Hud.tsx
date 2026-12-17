"use client";

import { VillageRewards, type RewardFrame } from "./VillageRewards";
import { useStore } from "zustand";
import { getMapLevel } from "@/game/features/terrain";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { BALANCE } from "@/game/content/balance";
import { useTranslation } from "@/game/core/i18n/i18n";
import { SaleBuzz } from "@/game/features/customers/ui/SaleBuzz";
import { MoneyCounter } from "@/game/features/economy/ui/MoneyCounter";
import {
    getPlayerCatchProgress,
    getPlayerFishingSpot,
    getPlayerReelStart,
    reel,
} from "@/game/features/gathering";
import { TimberCombo } from "@/game/features/gathering/ui/TimberCombo";
import { CarriedResources } from "@/game/features/player/ui/CarriedResources";
import { HurtFlash } from "@/game/features/player/ui/HurtFlash";
import { Joystick } from "@/game/features/player/ui/Joystick";
import { useKeyboardMovement } from "@/game/features/player/ui/useKeyboardMovement";
import { LevelCompleteToast } from "@/game/features/progression/ui/LevelCompleteToast";
import { AreaUnlockedBanner } from "@/game/features/terrain/ui/AreaUnlockedBanner";
import type { Game } from "@/game/state/game";
import { LevelMeter, Quest } from "./Quest";

export interface HudFrame {
    update(alpha: number): void;
}

/** A tap anywhere (or Space) while fishing is a pull; otherwise taps only steer. */
function reelIfFishing(game: Game, alpha: number) {
    if (getPlayerFishingSpot(game)) reel(game, alpha);
}

const { width } = BALANCE.player.reel;

export function Hud({
    game,
    ref,
    paused,
    openMap,
}: {
    openMap: () => void;
    game: Game;
    ref: Ref<HudFrame>;
    paused: boolean;
}) {
    const level = useStore(game.store, getMapLevel);
    const rewards = useRef<RewardFrame>(null);
    useKeyboardMovement(game, paused);
    const { t } = useTranslation();
    const [fishing, setFishing] = useState(false);
    const frameAlpha = useRef(0);
    const meter = useRef<HTMLDivElement>(null);
    const result = useRef<HTMLDivElement>(null);
    const [pull, setPull] = useState({ streak: 0, caught: 0 });

    useEffect(
        () =>
            game.events.on("reelResult", (data) => {
                setPull(data);
                result.current?.animate(
                    [
                        { opacity: 0, transform: "translate(-50%,8px) scale(.6)" },
                        {
                            opacity: 1,
                            transform: "translate(-50%,-16px) scale(1.12)",
                            offset: 0.22,
                        },
                        { opacity: 1, transform: "translate(-50%,-27px) scale(1)", offset: 0.66 },
                        { opacity: 0, transform: "translate(-50%,-50px)" },
                    ],
                    { duration: 860, easing: "ease-out" },
                );
            }),
        [game],
    );

    useEffect(() => {
        if (paused) return;
        const press = (event: KeyboardEvent) => {
            if (event.code !== "Space" || event.altKey || event.ctrlKey || event.metaKey) return;
            // Space reels once play resumes, like a tap anywhere. Enter still activates the focused menu button
            // after a keyboard user dismisses the dialog.
            event.preventDefault();
            if (!event.repeat) reelIfFishing(game, frameAlpha.current);
        };
        window.addEventListener("keydown", press);
        return () => window.removeEventListener("keydown", press);
    }, [game, paused]);

    // Share the scene clock, including pauses. Only a change of action re-renders the HUD.
    useImperativeHandle(
        ref,
        () => ({
            update(alpha) {
                frameAlpha.current = alpha;
                rewards.current?.update();
                const active = !!getPlayerFishingSpot(game);
                if (active !== fishing) setFishing(active);
                const el = meter.current;
                if (!el || !active) return;
                const progress = getPlayerCatchProgress(game, alpha);
                const attempted = game.world.gathering.reelAttempted;
                const start = getPlayerReelStart(game);
                el.style.setProperty("--catch", 100 * progress + "%");
                el.style.setProperty("--zone", start * 100 + "%");
                el.classList.toggle("missed", attempted);
                el.classList.toggle(
                    "ready",
                    !attempted && progress >= start && progress < start + width,
                );
            },
        }),
        [fishing, game],
    );

    return (
        <>
            <Joystick
                game={game}
                hideAtRest={fishing}
                onPress={() => {
                    if (!paused) reelIfFishing(game, frameAlpha.current);
                }}
            />
            <VillageRewards game={game} ref={rewards} />
            <TimberCombo game={game} />
            <SaleBuzz game={game} paused={paused} />
            <div className="hud">
                <div className="hud__row">
                    <div className="hud__stack">
                        <LevelMeter game={game} open={openMap} />
                        <CarriedResources game={game} />
                    </div>
                    <MoneyCounter game={game} />
                </div>
                {!fishing && <Quest game={game} />}
            </div>
            <div className="catch-feedback" ref={result}>
                {pull.caught ? (
                    <>
                        {t("hud.perfect")} +{pull.caught}{" "}
                        {pull.streak > 1 && <small>×{pull.streak}</small>}
                    </>
                ) : (
                    t("hud.miss")
                )}
            </div>
            {fishing && (
                <div ref={meter} className={level === 2 ? "reel-meter forest-reel" : "reel-meter"}>
                    <div className="reel-track">
                        <i style={{ width: width * 100 + "%" }} />
                    </div>
                </div>
            )}
            <LevelCompleteToast game={game} />
            <AreaUnlockedBanner game={game} />
            <HurtFlash game={game} />
        </>
    );
}
