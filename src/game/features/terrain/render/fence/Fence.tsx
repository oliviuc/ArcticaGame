"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { MeshBasicMaterial, MeshStandardMaterial, type Mesh } from "three";
import type { MapLevel } from "@/game/content/mapLevels";
import { buildFenceGeometry, FENCE_COLORS } from "./fenceGeometry";
import { REVEAL_IDLE, type RevealClock } from "@/game/features/terrain/render/reveal/mapReveal";
import { applyReveal } from "@/game/features/terrain/render/reveal/revealMaterial";

interface FenceProps {
    readonly level: MapLevel;
    readonly reveal: RevealClock;
    /** The smaller map's fence, going away while the reveal plays. */
    readonly sink?: boolean;
}

/**
 * The palisade around the settlement at `level`, with its lanterns and open gates. When the map
 * grows, its stakes spring up with the reveal's wave (the old fence sinks away ahead of it).
 */
export function Fence({ level, reveal, sink = false }: FenceProps) {
    const { wood, glow } = useMemo(() => buildFenceGeometry(level), [level]);
    const materials = useMemo(() => {
        const woodMaterial = new MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.9,
            flatShading: true,
        });
        const glowMaterial = new MeshBasicMaterial({
            color: FENCE_COLORS.lanternLight,
            toneMapped: false,
        });
        applyReveal(woodMaterial, sink);
        applyReveal(glowMaterial, sink);
        return { wood: woodMaterial, glow: glowMaterial };
    }, [sink]);
    useEffect(
        () => () => {
            wood.dispose();
            glow.dispose();
        },
        [wood, glow],
    );
    useEffect(
        () => () => {
            materials.wood.dispose();
            materials.glow.dispose();
        },
        [materials],
    );
    // Its shadow can't follow the stakes as they grow, so it casts none until they stand.
    const woodMesh = useRef<Mesh>(null);
    useFrame(() => {
        if (woodMesh.current) woodMesh.current.castShadow = reveal.elapsed >= REVEAL_IDLE;
    });
    return (
        <group>
            <mesh
                ref={woodMesh}
                geometry={wood}
                material={materials.wood}
                castShadow
                receiveShadow
            />
            <mesh geometry={glow} material={materials.glow} />
        </group>
    );
}
