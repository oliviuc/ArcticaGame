"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { DirectionalLight } from "three";
import { Customers } from "@/game/features/customers/render/Customers";
import { ServeRings } from "@/game/features/customers/render/ServeRings";
import { CashFx } from "@/game/features/economy/render/CashFx";
import { CashPiles } from "@/game/features/economy/render/CashPiles";
import { MoneyPopups } from "@/game/features/economy/render/MoneyPopups";
import { FishingSpots } from "@/game/features/gathering/render/FishingSpots";
import { TreeRings } from "@/game/features/gathering/render/TreeRings";
import { TransferFx } from "@/game/features/inventory/render/TransferFx";
import { Booths } from "@/game/features/marketplace/render/Booths";
import { CAMERA_FOV, CameraRig } from "@/game/features/player/render/CameraRig";
import { PlayerCharacter } from "@/game/features/player/render/PlayerCharacter";
import { PurchasePads } from "@/game/features/purchases/render/PurchasePads";
import { Sawmill } from "@/game/features/sawmill/render/Sawmill";
import { FishermanChairs } from "@/game/features/staff/render/FishermanChairs";
import { LumberCamp } from "@/game/features/staff/render/LumberCamp";
import { Workers } from "@/game/features/staff/render/Workers";
import { StorageYard } from "@/game/features/storage/render/StorageYard";
import { Terrain } from "@/game/features/terrain/render/Terrain";
import { GuideArrow } from "@/game/features/tutorial/render/GuideArrow";
import type { GameRuntime } from "./gameRuntime";
import { createAnchorResolver, resolveSpotSource } from "./inventoryAnchors";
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
    const resolveAnchor = useMemo(() => createAnchorResolver(game, clock), [game, clock]);

    return (
        <Canvas
            className="game-canvas"
            shadows
            dpr={[1, tier.maxDpr]}
            frameloop={paused ? "never" : "always"}
            camera={{ fov: CAMERA_FOV, near: 1, far: 200, position: [0, 50, 35] }}
            gl={{ antialias: true, powerPreference: "high-performance" }}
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
                <Terrain game={game} />
                <FishingSpots game={game} clock={clock} />
                <TreeRings game={game} clock={clock} />
                <StorageYard game={game} clock={clock} />
                <Sawmill game={game} clock={clock} />
                <LumberCamp game={game} clock={clock} />
                <FishermanChairs game={game} clock={clock} />
                <Booths game={game} clock={clock} />
                <CashPiles game={game} clock={clock} />
                <PurchasePads game={game} clock={clock} />
                <PlayerCharacter game={game} clock={clock} />
                <Workers game={game} clock={clock} />
                <ServeRings game={game} clock={clock} />
                <Customers game={game} clock={clock} />
                <TransferFx
                    game={game}
                    clock={clock}
                    resolveAnchor={resolveAnchor}
                    resolveSource={resolveSpotSource}
                />
                <CashFx game={game} clock={clock} />
                <MoneyPopups game={game} clock={clock} />
                <GuideArrow game={game} clock={clock} />
            </Suspense>
        </Canvas>
    );
}
