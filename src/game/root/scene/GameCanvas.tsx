"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { HudFrame } from "../Hud";
import type { DirectionalLight } from "three";
import { createFrameGovernor } from "@/game/core/loop/frameGovernor";
import { stepHitStop } from "@/game/core/loop/hitStop";
import { LabelProjector } from "@/game/core/render/labels/LabelProjector";
import { CameraRig } from "@/game/features/player/render/CameraRig";
import { CAMERA_FOV } from "@/game/features/player/render/cameraView";
import { exposeDebugScene } from "@/game/root/debugHandle";
import type { GameRuntime } from "@/game/root/gameRuntime";
import { loadQualityLevel, writeQualityLevel } from "@/game/root/storage/deviceSettings";
import { FrameDriver } from "./FrameDriver";
import { GameScene } from "./GameScene";
import { isPerfReadoutRequested, PerfReadout } from "./PerfReadout";
import { TIER_COUNT, TOP_TIER_INDEX, tierAt } from "./qualityTiers";
import { SceneLighting } from "./SceneLighting";

const SKY = "#888ed1";

/** The one per-frame hook that advances the simulation. Runs before every renderer. */
function SimulationDriver({ runtime, hud }: Pick<GameCanvasProps, "runtime" | "hud">) {
    useFrame((_, delta) => {
        runtime.frame(stepHitStop(delta));
        hud.current?.update(runtime.clock.alpha);
    }, -1);
    return null;
}

/** Reports WebGL context loss so the shell can show a notice instead of a frozen canvas. */
function ContextLossWatcher({ onChange }: { onChange: (lost: boolean) => void }) {
    const canvas = useThree((s) => s.gl.domElement);
    useEffect(() => {
        const lost = (event: Event) => {
            event.preventDefault(); // allows the browser to restore the context
            onChange(true);
        };
        const restored = () => onChange(false);
        canvas.addEventListener("webglcontextlost", lost);
        canvas.addEventListener("webglcontextrestored", restored);
        return () => {
            canvas.removeEventListener("webglcontextlost", lost);
            canvas.removeEventListener("webglcontextrestored", restored);
        };
    }, [canvas, onChange]);
    return null;
}

interface GameCanvasProps {
    readonly runtime: GameRuntime;
    readonly hud: RefObject<HudFrame | null>;
    readonly paused: boolean;
    readonly onContextLost: (lost: boolean) => void;
}

export function GameCanvas({ runtime, hud, paused, onContextLost }: GameCanvasProps) {
    const { game, clock } = runtime;
    const sun = useRef<DirectionalLight>(null);
    // Starts at the tier this device held last time (the best one on a first visit); the
    // governor moves it from there and the result is remembered.
    const [tierIndex, setTierIndex] = useState(() =>
        Math.min(loadQualityLevel() ?? TOP_TIER_INDEX, TOP_TIER_INDEX),
    );
    const [governor] = useState(() =>
        createFrameGovernor({ levels: TIER_COUNT, startLevel: tierIndex }),
    );
    const [showPerf] = useState(isPerfReadoutRequested);
    const tier = tierAt(tierIndex);
    const changeTier = useCallback((level: number) => {
        setTierIndex(level);
        writeQualityLevel(level);
    }, []);

    return (
        <>
            <Canvas
                className="game-canvas"
                shadows
                dpr={[1, tier.maxDpr]}
                frameloop="never"
                camera={{ fov: CAMERA_FOV, near: 1, far: 200, position: [0, 50, 35] }}
                gl={{ antialias: true, powerPreference: "high-performance" }}
                onCreated={exposeDebugScene}
            >
                <color attach="background" args={[SKY]} />
                <fog attach="fog" args={[SKY, 75, 150]} />
                <FrameDriver governor={governor} paused={paused} onLevelChange={changeTier} />
                <ContextLossWatcher onChange={onContextLost} />
                <SimulationDriver runtime={runtime} hud={hud} />
                <SceneLighting sun={sun} tier={tier} />
                <CameraRig game={game} clock={clock} sun={sun} />
                <Suspense fallback={null}>
                    <GameScene game={game} clock={clock} />
                </Suspense>
                <LabelProjector />
            </Canvas>
            {showPerf && <PerfReadout governor={governor} />}
        </>
    );
}
