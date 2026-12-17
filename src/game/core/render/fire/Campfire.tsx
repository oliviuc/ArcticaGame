"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
    AdditiveBlending,
    Color,
    ConeGeometry,
    MeshBasicMaterial,
    SpriteMaterial,
    type InstancedMesh,
    type Mesh,
    type PlaneGeometry,
    type Sprite,
} from "three";
import { createTransformScratch } from "@/game/core/render/instancing/transformScratch";
import { createGlowTexture } from "@/game/core/render/lighting/glowTexture";

/** The flames, sparks and light of a campfire, at its parent group's origin (the fire's middle). */
const FIRE = {
    flameY: 0.16,
    /**
     * Each tongue of flame: offset from the middle, radius, height, colour and flicker phase. A
     * tall one in the middle, lower ones round it and a yellow heart in front, towards the
     * camera.
     */
    flames: [
        { x: 0, z: 0, radius: 0.27, height: 1.05, color: "#ff7a22", phase: 0 },
        { x: -0.17, z: 0.02, radius: 0.18, height: 0.7, color: "#ff5a1c", phase: 1.7 },
        { x: 0.17, z: -0.04, radius: 0.18, height: 0.76, color: "#ff8f2a", phase: 3.1 },
        { x: 0, z: -0.17, radius: 0.15, height: 0.6, color: "#ffa431", phase: 5.2 },
        { x: 0.02, z: 0.17, radius: 0.14, height: 0.52, color: "#ffd84a", phase: 4.4 },
    ],
    /** Height wobble: amount and speed (rad/s) of two mixed waves. */
    flicker: { amount: 0.18, speedA: 11, speedB: 17 },
    sparks: { count: 14, rise: 2.1, seconds: 1.6, size: 0.07, spread: 0.3, color: "#ffc24a" },
    /** The warm light the fire throws on the cobbles: a soft disc, pulsing with the flames. */
    glow: { radius: 2.55, opacity: 0.2, pulse: 0.12 },
    /** A soft halo round the flames. */
    halo: { y: 0.6, size: 2, opacity: 0.25 },
} as const;

/** The fire's materials and glow texture, built once per fire. */
function useFireMaterials() {
    const fire = useMemo(() => {
        const glowMap = createGlowTexture([
            [0, "rgba(255, 170, 70, 1)"],
            [0.35, "rgba(255, 130, 40, 0.55)"],
            [1, "rgba(255, 110, 30, 0)"],
        ]);
        const materials = {
            ground: new MeshBasicMaterial({
                map: glowMap,
                transparent: true,
                opacity: FIRE.glow.opacity,
                blending: AdditiveBlending,
                depthWrite: false,
                toneMapped: false,
            }),
            halo: new SpriteMaterial({
                map: glowMap,
                transparent: true,
                opacity: FIRE.halo.opacity,
                blending: AdditiveBlending,
                depthWrite: false,
                toneMapped: false,
            }),
            flames: new MeshBasicMaterial({ toneMapped: false }),
            spark: new MeshBasicMaterial({ color: FIRE.sparks.color, toneMapped: false }),
        };
        return { materials, glowMap };
    }, []);
    useEffect(
        () => () => {
            for (const material of Object.values(fire.materials)) material.dispose();
            fire.glowMap.dispose();
        },
        [fire],
    );
    return fire.materials;
}

/** Deterministic 0..1 per spark, so the sparks rise in a fixed, uneven pattern. */
function sparkSeed(index: number, salt: number): number {
    return (((index + 1) * 7919 * (salt + 3)) % 97) / 97;
}

/** One cone, its base at the origin: every tongue of flame, scaled. */
function useFlameCone(): ConeGeometry {
    const cone = useMemo(() => new ConeGeometry(1, 1, 7).translate(0, 0.5, 0), []);
    useEffect(() => () => cone.dispose(), [cone]);
    return cone;
}

/**
 * The fire: tongues of flame flickering each on their own beat, sparks drifting up and fading,
 * a soft halo and the warm glow on the ground pulsing with them. The flames and the sparks are
 * an instanced mesh each, moved per frame without allocating. A fire in a grill
 * (`groundGlow` false) has no glow on the ground.
 */
export function Campfire({ groundGlow = true }: { readonly groundGlow?: boolean }) {
    const materials = useFireMaterials();
    const flames = useRef<InstancedMesh>(null);
    const sparks = useRef<InstancedMesh>(null);
    const ground = useRef<Mesh<PlaneGeometry, MeshBasicMaterial>>(null);
    const halo = useRef<Sprite>(null);
    const cone = useFlameCone();
    const scratch = useMemo(() => createTransformScratch(), []);
    useLayoutEffect(() => {
        const mesh = flames.current;
        if (!mesh) return;
        const color = new Color();
        FIRE.flames.forEach((flame, i) => mesh.setColorAt(i, color.set(flame.color)));
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }, []);
    useFrame(({ clock }) => {
        const t = clock.elapsedTime;
        const { amount, speedA, speedB } = FIRE.flicker;
        const fire = flames.current;
        let total = 0;
        for (let i = 0; i < FIRE.flames.length; i++) {
            const flame = FIRE.flames[i];
            if (!fire || !flame) continue;
            const { phase } = flame;
            const wobble = (Math.sin(t * speedA + phase) + Math.sin(t * speedB + phase * 1.7)) / 2;
            const width = flame.radius * (1 - wobble * amount * 0.4);
            total += wobble;
            scratch.position.set(flame.x, FIRE.flameY, flame.z);
            scratch.quaternion.setFromEuler(
                scratch.euler.set(0, phase, Math.sin(t * 3 + phase) * 0.07),
            );
            scratch.scale.set(width, flame.height * (1 + wobble * amount), width);
            scratch.matrix.compose(scratch.position, scratch.quaternion, scratch.scale);
            fire.setMatrixAt(i, scratch.matrix);
        }
        if (fire) fire.instanceMatrix.needsUpdate = true;
        const pulse = 1 + (total / FIRE.flames.length) * FIRE.glow.pulse;
        if (ground.current) {
            ground.current.scale.setScalar(pulse);
            ground.current.material.opacity = FIRE.glow.opacity * pulse;
        }
        if (halo.current) halo.current.scale.setScalar(FIRE.halo.size * pulse);
        const mesh = sparks.current;
        if (!mesh) return;
        const { count, rise, seconds, size, spread } = FIRE.sparks;
        for (let i = 0; i < count; i++) {
            const age = (((t / seconds + sparkSeed(i, 1)) % 1) + 1) % 1;
            const drift = Math.sin(t * 2.3 + i) * 0.12;
            const angle = sparkSeed(i, 2) * Math.PI * 2;
            const out = spread * sparkSeed(i, 3) * (1 + age);
            scratch.position.set(
                Math.cos(angle) * out + drift,
                FIRE.flameY + 0.3 + age * rise,
                Math.sin(angle) * out,
            );
            scratch.quaternion.identity();
            scratch.scale.setScalar(size * (1 - age));
            scratch.matrix.compose(scratch.position, scratch.quaternion, scratch.scale);
            mesh.setMatrixAt(i, scratch.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
    });
    return (
        <group>
            <mesh
                ref={ground}
                visible={groundGlow}
                position-y={0.03}
                rotation-x={-Math.PI / 2}
                material={materials.ground}
                renderOrder={1}
            >
                <planeGeometry args={[FIRE.glow.radius * 2, FIRE.glow.radius * 2]} />
            </mesh>
            <instancedMesh
                ref={flames}
                args={[cone, materials.flames, FIRE.flames.length]}
                frustumCulled={false}
            />
            <sprite ref={halo} position-y={FIRE.halo.y} material={materials.halo} renderOrder={2} />
            <instancedMesh
                ref={sparks}
                args={[undefined, materials.spark, FIRE.sparks.count]}
                frustumCulled={false}
            >
                <octahedronGeometry args={[1, 0]} />
            </instancedMesh>
        </group>
    );
}
