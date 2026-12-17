"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
    detectLanguage,
    setLanguage,
    useLanguage,
    useTranslation,
    type Language,
} from "@/game/core/i18n/i18n";
import { LabelLayer } from "@/game/core/render/labels/LabelLayer";
import { preloadModels } from "@/game/core/render/models/models";
import { createGame } from "./createGame";
import { installDebugHandle } from "./debugHandle";
import { GameCanvas } from "@/game/root/scene/GameCanvas";
import { GameMenu } from "@/game/root/menu/GameMenu";
import { createGameRuntime, type GameRuntime } from "./gameRuntime";
import {
    loadLanguageSetting,
    loadMutedSetting,
    writeLanguageSetting,
    writeMutedSetting,
} from "@/game/root/storage/deviceSettings";
import { connectGameSounds, type GameSounds, type UiFeedbackId } from "./gameSounds";
import { SkyButton, SkyRoutes } from "@/game/features/freight/ui/SkyRoutes";
import { VillageMap } from "./VillageMap";
import { Hud, type HudFrame } from "./Hud";
import { LoadingOverlay, LoadingScreen } from "./LoadingOverlay";
import { clearSave, loadSave, writeSave } from "@/game/root/storage/saveStorage";

/**
 * Applies the language (the player's choice, else the browser's) before anything renders,
 * starts every model download at once, loads the save (if valid) and builds the runtime.
 */
function startRuntime(): GameRuntime {
    setLanguage(loadLanguageSetting() ?? detectLanguage(navigator.languages));
    preloadModels();
    const loaded = loadSave();
    if (loaded.kind === "invalid") console.warn(`Starting a new game: ${loaded.reason}`);
    const game = createGame({
        seed: Date.now() % 2147483647,
        save: loaded.kind === "loaded" ? loaded.save : undefined,
    });
    return createGameRuntime(game, { write: writeSave, clear: clearSave });
}

const isPageHidden = () => document.visibilityState === "hidden";

function changeLanguage(language: Language) {
    setLanguage(language);
    writeLanguageSetting(language);
}

/** The whole game: simulation runtime, canvas, HUD, menu, sound and saving. */
export function Game() {
    const [runtime] = useState(startRuntime);
    const { t } = useTranslation();
    const language = useLanguage();
    const [hidden, setHidden] = useState(isPageHidden);
    const [muted, setMuted] = useState(loadMutedSetting);
    const [skyOpen, setSkyOpen] = useState(false);
    const [mapOpen, setMapOpen] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const [restarting, setRestarting] = useState(false);
    const [contextLost, setContextLost] = useState(false);
    const hud = useRef<HudFrame>(null);
    const sounds = useRef<GameSounds | null>(null);

    // Pause (stop rendering, which stops the simulation) and save when the page is hidden.
    useEffect(() => {
        const onVisibility = () => {
            setHidden(isPageHidden());
            if (isPageHidden()) runtime.save();
        };
        const onPageHide = () => runtime.save();
        document.addEventListener("visibilitychange", onVisibility);
        window.addEventListener("pagehide", onPageHide);
        return () => {
            document.removeEventListener("visibilitychange", onVisibility);
            window.removeEventListener("pagehide", onPageHide);
            runtime.save();
        };
    }, [runtime]);

    // Connected once per runtime; later mute changes go through `changeMuted`.
    const initiallyMuted = useRef(muted);
    useEffect(() => {
        const connection = connectGameSounds(runtime.game, { muted: initiallyMuted.current });
        sounds.current = connection;
        return () => {
            connection.dispose();
            sounds.current = null;
        };
    }, [runtime]);

    useEffect(() => {
        document.documentElement.lang = language;
    }, [language]);

    useEffect(() => installDebugHandle(runtime), [runtime]);

    const playUiFeedback = useCallback((id: UiFeedbackId) => sounds.current?.playUi(id), []);

    // Applied at once, so the switch's own click is heard after unmuting.
    const changeMuted = useCallback((next: boolean) => {
        sounds.current?.setMuted(next);
        writeMutedSetting(next);
        setMuted(next);
    }, []);

    // Nothing is saved from here on; the new game starts after the screen fades over the old.
    const restart = useCallback(() => {
        runtime.discardSave();
        setMenuOpen(false);
        setRestarting(true);
    }, [runtime]);

    return (
        <>
            <GameCanvas
                runtime={runtime}
                hud={hud}
                paused={hidden || menuOpen || skyOpen || mapOpen || restarting}
                onContextLost={setContextLost}
            />
            <LabelLayer />
            <Hud
                ref={hud}
                game={runtime.game}
                openMap={() => {
                    playUiFeedback("open");
                    setMapOpen(true);
                }}
                paused={hidden || menuOpen || skyOpen || mapOpen || restarting || contextLost}
            />
            <SkyButton
                game={runtime.game}
                open={() => {
                    playUiFeedback("open");
                    setSkyOpen(true);
                }}
            />
            {skyOpen && (
                <SkyRoutes
                    game={runtime.game}
                    close={() => {
                        setSkyOpen(false);
                        playUiFeedback("close");
                        runtime.save();
                    }}
                />
            )}
            {mapOpen && (
                <VillageMap
                    game={runtime.game}
                    close={() => {
                        playUiFeedback("close");
                        setMapOpen(false);
                    }}
                />
            )}
            <GameMenu
                open={menuOpen}
                onOpenChange={setMenuOpen}
                muted={muted}
                onMutedChange={changeMuted}
                onLanguageChange={changeLanguage}
                onRestart={restart}
                playFeedback={playUiFeedback}
            />
            <LoadingOverlay />
            {restarting && <LoadingScreen onCovered={() => window.location.reload()} />}
            {contextLost && (
                <div className="context-lost" role="alert">
                    {t("contextLost")}
                </div>
            )}
        </>
    );
}
