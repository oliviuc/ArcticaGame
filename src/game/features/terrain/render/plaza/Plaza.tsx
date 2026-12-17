"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, MeshBasicMaterial, MeshStandardMaterial, type Group } from "three";
import { MAP_LEVELS, type MapLevel, type PlazaDef } from "@/game/content/mapLevels";
import { Campfire } from "@/game/core/render/fire/Campfire";
import { createGlowTexture, LANTERN_GLOW_STOPS } from "@/game/core/render/lighting/glowTexture";
import { applySquash, createSquashMove } from "@/game/core/render/motion/squash";
import { moveWithMap } from "@/game/features/terrain/mapTransition";
import type { SceneProps } from "@/game/state/game";
import { createPlazaGeometry, createPlazaHalos, plazaScale } from "./plazaGeometry";

/** Where each map level's square stands, if it has one. */
const plazaAt = (level: MapLevel) => MAP_LEVELS[level].plaza?.center ?? null;

/** The lamps' soft halos: how wide, and how strong. */
const LAMP_GLOW = { size: 2, opacity: 0.6 } as const;

/**
 * The village square: a fire burning in a stone pit with two benches turned to face it, a notice board,
 * planters of berry bushes and two lamp posts with banners, on round paving (the cobbles are
 * one of the level's paths). It springs up with the map level that has it, once the old map has
 * cleared the ground (mapTransition.ts). Scenery only: nothing on it blocks anyone.
 */
export function Plaza({ game, clock, plaza }: SceneProps & { plaza: PlazaDef }) {
    const group = useRef<Group>(null);
    const move = useMemo(() => createSquashMove(), []);
    const square = useMemo(() => {
        const geometry = { ...createPlazaGeometry(plaza), halos: createPlazaHalos(LAMP_GLOW.size) };
        const glow = createGlowTexture(LANTERN_GLOW_STOPS);
        const materials = {
            parts: new MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.85,
                flatShading: true,
            }),
            glow: new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
            halos: new MeshBasicMaterial({
                map: glow,
                transparent: true,
                opacity: LAMP_GLOW.opacity,
                blending: AdditiveBlending,
                depthWrite: false,
                toneMapped: false,
            }),
        };
        return {
            geometry,
            materials,
            dispose() {
                for (const part of Object.values(geometry)) part.dispose();
                for (const material of Object.values(materials)) material.dispose();
                glow.dispose();
            },
        };
    }, [plaza]);
    useEffect(() => () => square.dispose(), [square]);
    useFrame(() => {
        if (!group.current) return;
        moveWithMap(game, clock.alpha, plazaAt, move);
        applySquash(group.current, move.size);
    });
    const { geometry, materials } = square;
    return (
        <group position={[plaza.center.x, 0, plaza.center.z]} scale={plazaScale(plaza)}>
            <group ref={group} visible={false}>
                <mesh
                    geometry={geometry.parts}
                    material={materials.parts}
                    castShadow
                    receiveShadow
                />
                <mesh geometry={geometry.glow} material={materials.glow} />
                <mesh geometry={geometry.halos} material={materials.halos} renderOrder={2} />
                <pointLight position={[0, 1.42, 0]} distance={6} color="#ff8e38" intensity={10} />
                <Campfire />
            </group>
        </group>
    );
}
