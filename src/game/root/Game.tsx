"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
    detectLanguage,
    setLanguage,
    useLanguage,
    useTranslation,
    type Language,
} from "@/game/core/i18n/i18n";
import { preloadModels } from "@/game/core/render/models";
import { createGame } from "./createGame";
import { installDebugHandle } from "./debugHandle";
import { GameCanvas } from "./GameCanvas";
import { GameMenu } from "./GameMenu";
import { createGameRuntime, type GameRuntime } from "./gameRuntime";
import { connectGameSounds, type GameSounds, type UiSoundId } from "./gameSounds";
import { Hud } from "./Hud";
import { LoadingOverlay, LoadingScreen } from "./LoadingOverlay";
import {
    clearSave,
    loadLanguageSetting,
    loadMutedSetting,
    loadSave,
    writeLanguageSetting,
    writeMutedSetting,
    writeSave,
} from "./saveStorage";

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
    return createGameRuntime(game, writeSave);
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
    const [menuOpen, setMenuOpen] = useState(false);
    const [restarting, setRestarting] = useState(false);
    const [contextLost, setContextLost] = useState(false);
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

    useEffect(() => {
        const connection = connectGameSounds(runtime.game);
        sounds.current = connection;
        return () => {
            connection.dispose();
            sounds.current = null;
        };
    }, [runtime]);

    useEffect(() => {
        sounds.current?.setMuted(muted);
        writeMutedSetting(muted);
    }, [muted]);

    useEffect(() => {
        document.documentElement.lang = language;
    }, [language]);

    useEffect(() => installDebugHandle(runtime), [runtime]);

    const playUiSound = useCallback((id: UiSoundId) => sounds.current?.playUi(id), []);

    // Applied immediately (not only in the effect above) so the switch's own click is heard.
    const changeMuted = useCallback((next: boolean) => {
        sounds.current?.setMuted(next);
        setMuted(next);
    }, []);

    // Nothing is saved from here on; the new game starts after the screen fades over the old.
    const restart = useCallback(() => {
        runtime.stopSaving();
        clearSave();
        setMenuOpen(false);
        setRestarting(true);
    }, [runtime]);

    return (
        <>
            <GameCanvas
                runtime={runtime}
                paused={hidden || menuOpen || restarting}
                onContextLost={setContextLost}
            />
            <Hud game={runtime.game} />
            <GameMenu
                open={menuOpen}
                onOpenChange={setMenuOpen}
                muted={muted}
                onMutedChange={changeMuted}
                onLanguageChange={changeLanguage}
                onRestart={restart}
                playSound={playUiSound}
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
