"use client";

import { useEffect, type RefObject } from "react";
import type { DirectionalLight } from "three";
import type { QualityTier } from "./qualityTiers";

/**
 * Shadow area around the camera target, in the sun's view (metres). A portrait screen shows
 * about 20 m across and 45 m up and down the map, so the box is taller than wide: anything
 * smaller makes shadows stop short of the screen's top and bottom edges.
 */
const SHADOW_HALF_WIDTH = 22;
const SHADOW_HALF_HEIGHT = 27;

/** A new map size only applies after the old shadow map is released. */
function resizeShadowMap(light: DirectionalLight, size: number): void {
    if (light.shadow.mapSize.x === size) return;
    light.shadow.mapSize.set(size, size);
    light.shadow.map?.dispose();
    light.shadow.map = null;
}

interface SceneLightingProps {
    readonly sun: RefObject<DirectionalLight | null>;
    readonly tier: QualityTier;
}

/** Cool sky fill plus one warm low sun. The camera rig moves the sun with the view. */
export function SceneLighting({ sun, tier }: SceneLightingProps) {
    const castShadow = tier.shadowMapSize > 0;

    useEffect(() => {
        if (sun.current && castShadow) resizeShadowMap(sun.current, tier.shadowMapSize);
    }, [sun, castShadow, tier.shadowMapSize]);

    return (
        <>
            <hemisphereLight args={["#dff1ff", "#9fb4c8", 1.6]} />
            <directionalLight
                ref={sun}
                color="#fff4e0"
                intensity={2.4}
                position={[8, 18, 6]}
                castShadow={castShadow}
                shadow-bias={-0.0006}
                shadow-normalBias={0.02}
                shadow-camera-left={-SHADOW_HALF_WIDTH}
                shadow-camera-right={SHADOW_HALF_WIDTH}
                shadow-camera-top={SHADOW_HALF_HEIGHT}
                shadow-camera-bottom={-SHADOW_HALF_HEIGHT}
                shadow-camera-near={1}
                shadow-camera-far={70}
            />
        </>
    );
}
