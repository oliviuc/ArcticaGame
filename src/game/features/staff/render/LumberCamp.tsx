"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
    AdditiveBlending,
    CanvasTexture,
    Color,
    ConeGeometry,
    DoubleSide,
    MeshBasicMaterial,
    MeshStandardMaterial,
    RepeatWrapping,
    type Sprite,
    SpriteMaterial,
    SRGBColorSpace,
    type Group,
    type InstancedMesh,
    type Mesh,
    type PlaneGeometry,
} from "three";
import { useStore } from "zustand";
import { MAP } from "@/game/content/map";
import { getAxeMesh } from "@/game/core/render/characters/axeModel";
import { MergedProps } from "@/game/core/render/models/MergedProps";
import { animatePop, createPop, type Pop } from "@/game/core/render/motion/popWhenBuilt";
import { createTransformScratch } from "@/game/core/render/instancing/transformScratch";
import { hasWoodYard } from "@/game/features/storage";
import type { Game, SceneProps } from "@/game/state/game";
import { CAMP_AXE, CAMP_PROPS, createCampGeometry, FIRE } from "./lumberCampGeometry";

const { center } = MAP.lumberCamp;

/** A red tartan: dark bands both ways over red, crossed by thin cream lines. */
function createPlaidTexture(): CanvasTexture {
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (ctx) {
        ctx.fillStyle = "#c23b2e";
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = "rgba(90, 18, 16, 0.55)";
        for (const at of [0, 32]) {
            ctx.fillRect(at, 0, 14, size);
            ctx.fillRect(0, at, size, 14);
        }
        ctx.fillStyle = "rgba(255, 238, 205, 0.7)";
        for (const at of [22, 54]) {
            ctx.fillRect(at, 0, 2, size);
            ctx.fillRect(0, at, size, 2);
        }
    }
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.repeat.set(3, 2);
    return texture;
}

/** The fire's light on the ground: warm in the middle, fading to nothing at the edge. */
function createGlowTexture(): CanvasTexture {
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (ctx) {
        const half = size / 2;
        const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
        gradient.addColorStop(0, "rgba(255, 170, 70, 1)");
        gradient.addColorStop(0.35, "rgba(255, 130, 40, 0.55)");
        gradient.addColorStop(1, "rgba(255, 110, 30, 0)");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, size, size);
    }
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return texture;
}

type CampMaterials = ReturnType<typeof useCamp>["materials"];

/** The camp's still parts and their materials, built once. */
function useCamp() {
    const camp = useMemo(() => {
        const geometry = createCampGeometry();
        const plaid = createPlaidTexture();
        const glowMap = createGlowTexture();
        const materials = {
            props: new MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.85,
                flatShading: true,
            }),
            logs: new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
            glow: new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
            blankets: new MeshStandardMaterial({ map: plaid, roughness: 0.95, side: DoubleSide }),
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
        return { geometry, materials, textures: [plaid, glowMap] };
    }, []);
    useEffect(
        () => () => {
            for (const geometry of Object.values(camp.geometry)) geometry.dispose();
            for (const material of Object.values(camp.materials)) material.dispose();
            for (const texture of camp.textures) texture.dispose();
        },
        [camp],
    );
    return camp;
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
 * an instanced mesh each, moved per frame without allocating.
 */
function Campfire({ materials }: { materials: CampMaterials }) {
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

/** The axe left stuck in the chopping block. */
function StuckAxe() {
    const axe = getAxeMesh();
    return (
        <group position={[CAMP_AXE.x, 0, CAMP_AXE.z]} rotation-y={CAMP_AXE.yaw}>
            <mesh
                geometry={axe.geometry}
                material={axe.material}
                position={[0, CAMP_AXE.grip.y, CAMP_AXE.grip.z]}
                rotation-x={CAMP_AXE.tilt}
                scale={CAMP_AXE.scale}
                castShadow
            />
        </group>
    );
}

function Camp({ game }: { game: Game }) {
    const group = useRef<Group>(null);
    const pop = useRef<Pop>(createPop());
    const { geometry, materials } = useCamp();
    useFrame((_, delta) => {
        if (group.current) {
            animatePop(group.current, true, pop.current, delta, game.world.time < 1);
        }
    });
    return (
        <group position={[center.x, 0, center.z]}>
            <group ref={group} visible={false}>
                <mesh
                    geometry={geometry.props}
                    material={materials.props}
                    castShadow
                    receiveShadow
                />
                <mesh geometry={geometry.logs} material={materials.logs} castShadow receiveShadow />
                <mesh
                    geometry={geometry.blankets}
                    material={materials.blankets}
                    castShadow
                    receiveShadow
                />
                <mesh geometry={geometry.glow} material={materials.glow} />
                <MergedProps pieces={CAMP_PROPS} />
                <StuckAxe />
                <Campfire materials={materials} />
            </group>
        </group>
    );
}

/**
 * The lumberjacks' camp (map level 2), south-west of the log crib, where they sit by the fire
 * while the crib is full: a stone-ringed campfire with three seat logs round it (two with plaid
 * blankets), stumps, a picnic table with a lantern and mugs, a chopping block with its axe,
 * split wood, a basket of kindling and lanterns. Scenery only: nothing about it is solid. It
 * pops up with the log crib once the lumber yard is built (its plot until then: purchases'
 * `LumberYardSite`).
 */
export function LumberCamp({ game }: SceneProps) {
    const built = useStore(game.store, hasWoodYard);
    return built ? <Camp game={game} /> : null;
}
