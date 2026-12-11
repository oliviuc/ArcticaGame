"use client";

import { useEffect, useMemo } from "react";
import type { MapLevel } from "@/game/content/mapLevels";
import { buildFenceGeometry, FENCE_COLORS } from "./fenceGeometry";

/** The palisade around the settlement at `level`, with its lanterns and open gates. */
export function Fence({ level }: { level: MapLevel }) {
    const { wood, glow } = useMemo(() => buildFenceGeometry(level), [level]);
    useEffect(
        () => () => {
            wood.dispose();
            glow.dispose();
        },
        [wood, glow],
    );
    return (
        <group>
            <mesh geometry={wood} castShadow receiveShadow>
                <meshStandardMaterial vertexColors roughness={0.9} flatShading />
            </mesh>
            <mesh geometry={glow}>
                <meshBasicMaterial color={FENCE_COLORS.lanternLight} toneMapped={false} />
            </mesh>
        </group>
    );
}
