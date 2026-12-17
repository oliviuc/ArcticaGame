"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, type RefObject } from "react";
import type { DirectionalLight } from "three";
import { fitShadowBox, setShadowBox, SUN_OFFSET } from "@/game/core/render/lighting/sunShadow";
import { visibleVolume } from "@/game/features/player/render/cameraView";
import type { QualityTier } from "./qualityTiers";

/**
 * Shadows are fitted to everything the screen can show up to this height above the ground
 * (roofs and treetops); anything taller just has no shadows on its top.
 */
export const SHADOWED_HEIGHT = 8;

interface SceneLightingProps {
    readonly sun: RefObject<DirectionalLight | null>;
    readonly tier: QualityTier;
}

/**
 * Cool sky fill plus one warm low sun. The camera rig moves the sun with the view; the shadow
 * map covers what a screen of this shape shows around the camera's focus, and no more.
 */
export function SceneLighting({ sun, tier }: SceneLightingProps) {
    const aspect = useThree((state) => state.size.width / Math.max(state.size.height, 1));
    const texelsPerMetre = tier.shadowTexelsPerMetre;
    const castShadow = texelsPerMetre > 0;

    useEffect(() => {
        if (!sun.current || !castShadow) return;
        const box = fitShadowBox(visibleVolume(aspect, SHADOWED_HEIGHT));
        setShadowBox(sun.current, box, texelsPerMetre);
    }, [sun, castShadow, texelsPerMetre, aspect]);

    return (
        <>
            <hemisphereLight args={["#779efa", "#ecafba", 1.34]} />
            <directionalLight position={[-5, 3, -8]} intensity={1.06} color="#94bfff" />
            <directionalLight
                ref={sun}
                color="#ffdec8"
                intensity={1.52}
                position={SUN_OFFSET}
                castShadow={castShadow}
                shadow-bias={-0.0006}
                shadow-normalBias={0.025}
                shadow-radius={2.35}
                shadow-camera-near={1}
                shadow-camera-far={70}
            />
        </>
    );
}
