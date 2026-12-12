"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState } from "react";
import type { DirectionalLight } from "three";
import { LabelProjector } from "@/game/core/render/labels/LabelProjector";
import { CAMERA_FOV, CameraRig } from "@/game/features/player/render/CameraRig";
import { exposeDebugScene } from "@/game/root/debugHandle";
import type { GameRuntime } from "@/game/root/gameRuntime";
import { GameScene } from "./GameScene";
import { START_TIER_INDEX, tierAt } from "./qualityTiers";
import { SceneLighting } from "./SceneLighting";

const SKY = "#cfe6f5";

/** The one per-frame hook that advances the simulation. Runs before every renderer. */
function SimulationDriver({ runtime }: { runtime: GameRuntime }) {
    useFrame((_, delta) => runtime.frame(delta), -1);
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
    readonly paused: boolean;
    readonly onContextLost: (lost: boolean) => void;
}

export function GameCanvas({ runtime, paused, onContextLost }: GameCanvasProps) {
    const { game, clock } = runtime;
    const sun = useRef<DirectionalLight>(null);
    const [tierIndex, setTierIndex] = useState(START_TIER_INDEX);
    const tier = tierAt(tierIndex);

    return (
        <Canvas
            className="game-canvas"
            shadows
            dpr={[1, tier.maxDpr]}
            frameloop={paused ? "never" : "always"}
            camera={{ fov: CAMERA_FOV, near: 1, far: 200, position: [0, 50, 35] }}
            gl={{ antialias: true, powerPreference: "high-performance" }}
            onCreated={exposeDebugScene}
        >
            <color attach="background" args={[SKY]} />
            <fog attach="fog" args={[SKY, 75, 150]} />
            <PerformanceMonitor
                onDecline={() => setTierIndex((i) => Math.max(i - 1, 0))}
                flipflops={3}
            />
            <ContextLossWatcher onChange={onContextLost} />
            <SimulationDriver runtime={runtime} />
            <SceneLighting sun={sun} tier={tier} />
            <CameraRig game={game} clock={clock} sun={sun} />
            <Suspense fallback={null}>
                <GameScene game={game} clock={clock} />
            </Suspense>
            <LabelProjector />
        </Canvas>
    );
}
