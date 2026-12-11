"use client";

import { useEffect, useMemo } from "react";
import { buildFenceGeometry, FENCE_COLORS } from "./fenceGeometry";

/** The palisade around the settlement, with its lanterns and the open south gate. */
export function Fence() {
    const { wood, glow } = useMemo(() => buildFenceGeometry(), []);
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
