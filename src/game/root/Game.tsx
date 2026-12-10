"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { preloadModels } from "@/game/core/render/models";
import { createGame } from "./createGame";
import { installDebugHandle } from "./debugHandle";
import { GameCanvas } from "./GameCanvas";
import { createGameRuntime, type GameRuntime } from "./gameRuntime";
import { connectGameSounds, type GameSounds } from "./gameSounds";
import { Hud } from "./Hud";
import { LoadingOverlay } from "./LoadingOverlay";
import { loadMutedSetting, loadSave, writeMutedSetting, writeSave } from "./saveStorage";

/** Starts every model download at once, loads the save (if valid), builds the runtime. */
function startRuntime(): GameRuntime {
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

/** The whole game: simulation runtime, canvas, HUD, sound and saving. */
export function Game() {
    const [runtime] = useState(startRuntime);
    const [hidden, setHidden] = useState(isPageHidden);
    const [muted, setMuted] = useState(loadMutedSetting);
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

    useEffect(() => installDebugHandle(runtime), [runtime]);

    const toggleMuted = useCallback(() => setMuted((m) => !m), []);

    return (
        <>
            <GameCanvas runtime={runtime} paused={hidden} onContextLost={setContextLost} />
            <Hud game={runtime.game} muted={muted} onToggleMuted={toggleMuted} />
            <LoadingOverlay />
            {contextLost && (
                <div className="context-lost" role="alert">
                    Graphics were interrupted. They will come back in a moment; if not, reload the
                    page. Your progress is saved.
                </div>
            )}
        </>
    );
}
