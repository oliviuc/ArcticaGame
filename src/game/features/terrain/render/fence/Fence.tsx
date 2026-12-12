"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { MeshBasicMaterial, MeshStandardMaterial, type Mesh } from "three";
import type { MapLevel } from "@/game/content/mapLevels";
import { buildFenceGeometry, FENCE_COLORS } from "./fenceGeometry";
import { MAP_TRANSITION_SECONDS } from "@/game/features/terrain/mapTransition";
import type { RevealClock } from "@/game/features/terrain/render/reveal/useMapReveal";
import { applyReveal } from "@/game/features/terrain/render/reveal/revealMaterial";

interface FenceProps {
    readonly level: MapLevel;
    readonly reveal: RevealClock;
    /** The smaller map's fence, squashing away while the map's transition clears the ground. */
    readonly leaving?: boolean;
}

/**
 * The palisade around the settlement at `level`, with its lanterns and open gates. When the map
 * grows, the old fence's stakes squash away and, once the ground is clear, the new ones spring up
 * (mapTransition.ts).
 */
export function Fence({ level, reveal, leaving = false }: FenceProps) {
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
        applyReveal(woodMaterial, leaving);
        applyReveal(glowMaterial, leaving);
        return { wood: woodMaterial, glow: glowMaterial };
    }, [leaving]);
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
        if (woodMesh.current)
            woodMesh.current.castShadow = reveal.elapsed >= MAP_TRANSITION_SECONDS;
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
