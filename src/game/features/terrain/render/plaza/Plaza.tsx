"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, MeshBasicMaterial, MeshStandardMaterial, type Group } from "three";
import type { PlazaDef } from "@/game/content/mapLevels";
import { Campfire } from "@/game/core/render/fire/Campfire";
import { createGlowTexture, LANTERN_GLOW_STOPS } from "@/game/core/render/lighting/glowTexture";
import { animatePop, createPop, type Pop } from "@/game/core/render/motion/popWhenBuilt";
import type { Game } from "@/game/state/game";
import { createPlazaGeometry, createPlazaHalos, plazaScale } from "./plazaGeometry";

/** The lamps' soft halos: how wide, and how strong. */
const LAMP_GLOW = { size: 2, opacity: 0.6 } as const;

/**
 * The village square: a fire burning in a stone pit with two benches turned to face it, a notice board,
 * planters of berry bushes and two lamp posts with banners, on round paving (the cobbles are
 * one of the level's paths). It pops up with the map level that has it. Scenery only: nothing on it
 * blocks anyone.
 */
export function Plaza({ game, plaza }: { game: Game; plaza: PlazaDef }) {
    const group = useRef<Group>(null);
    const pop = useRef<Pop>(createPop());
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
    useFrame((_, delta) => {
        if (group.current) {
            animatePop(group.current, true, pop.current, delta, game.world.time < 1);
        }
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
                <Campfire />
            </group>
        </group>
    );
}
