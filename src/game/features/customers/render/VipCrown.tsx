"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    AdditiveBlending,
    CanvasTexture,
    Color,
    ConeGeometry,
    CylinderGeometry,
    DoubleSide,
    Object3D,
    SphereGeometry,
    type MeshBasicMaterial,
    type Group,
    type InstancedMesh,
    type Mesh,
} from "three";
import { GROUND_MARKER } from "@/game/core/render/ground/groundMarkers";
import { showInstances } from "@/game/core/render/instancing/instances";
import { createGlowTexture } from "@/game/core/render/lighting/glowTexture";
import { createGlint } from "@/game/core/render/models/glint";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";
import { BALANCE } from "@/game/content/balance";
import { findVip } from "@/game/features/customers";
import type { SceneProps } from "@/game/state/game";
import {
    createBody,
    createBodyScratch,
    placeCustomerBody,
    type CustomerHauls,
} from "./customerHauls";

/** The crown floating over the VIP's head: it bobs and turns. */
const CROWN = {
    y: 2.02,
    radius: 0.25,
    band: 0.13,
    points: 5,
    pointHeight: 0.2,
    bob: 0.06,
    spin: 1.7,
    gold: "#ffcf3f",
    gem: "#ff4d6d",
} as const;

/** The golden light on the snow under them, breathing. */
const AURA = { radius: 1.35, pulse: 0.1, opacity: 0.8 } as const;
const AURA_STOPS = [
    [0, "rgba(255, 226, 120, 1)"],
    [0.45, "rgba(255, 196, 60, 0.5)"],
    [1, "rgba(255, 170, 30, 0)"],
] as const;

/**
 * A tall shaft of gold light standing on them, so they are spotted from across the map. It turns,
 * breathes and fades upwards; it flushes red and flickers in their last `hurry` of time.
 */
const BEAM = { height: 7, radius: 0.55, opacity: 0.5, spin: 0.8, hurry: 0.25 } as const;
const CALM = new Color("#ffe27a");
const HURRY = new Color("#ff3d5a");

/** A vertical fade (bottom opaque, top clear) for the beam, painted once. */
function createBeamTexture(): CanvasTexture {
    const canvas = document.createElement("canvas");
    canvas.width = 4;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    if (ctx) {
        const fade = ctx.createLinearGradient(0, 64, 0, 0);
        fade.addColorStop(0, "rgba(255,255,255,0.95)");
        fade.addColorStop(0.35, "rgba(255,255,255,0.45)");
        fade.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = fade;
        ctx.fillRect(0, 0, 4, 64);
    }
    return new CanvasTexture(canvas);
}

/** Glints circling them, twinkling one after another. */
const GLINTS = { count: 6, orbit: 0.7, size: 0.26, speed: 1.4, from: 0.5, to: 2.1 } as const;

function createCrown() {
    const { radius, band, points, pointHeight, gold, gem } = CROWN;
    const parts = [
        placePart(new CylinderGeometry(radius, radius * 0.92, band, 10), gold, 0, band / 2, 0),
    ];
    for (let i = 0; i < points; i++) {
        const angle = (i / points) * Math.PI * 2;
        const x = Math.cos(angle) * radius * 0.86;
        const z = Math.sin(angle) * radius * 0.86;
        parts.push(
            placePart(new ConeGeometry(0.075, pointHeight, 5), gold, x, band + pointHeight / 2, z),
            placePart(new SphereGeometry(0.045, 6, 5), gem, x, band + pointHeight, z),
        );
    }
    return mergeParts(parts);
}

/**
 * What marks the VIP out in the crowd (there is never more than one): a tall shaft of gold light
 * seen from afar, a spinning gold crown over their head, a golden glow on the snow under them and
 * glints circling them. Beam and glow turn red as their time runs out. Hidden, and free, while no
 * VIP is about.
 */
export function VipCrown({ game, clock, hauls }: SceneProps & { hauls: CustomerHauls }) {
    const crown = useMemo(() => createCrown(), []);
    const glow = useMemo(() => createGlowTexture(AURA_STOPS), []);
    const glint = useMemo(() => createGlint(), []);
    const beamFade = useMemo(() => createBeamTexture(), []);
    useEffect(
        () => () => {
            crown.dispose();
            glow.dispose();
            glint.dispose();
            beamFade.dispose();
        },
        [crown, glow, glint, beamFade],
    );
    const beam = useRef<Mesh>(null);
    const beamMaterial = useRef<MeshBasicMaterial>(null);
    const auraMaterial = useRef<MeshBasicMaterial>(null);
    const root = useRef<Group>(null);
    const crownMesh = useRef<Mesh>(null);
    const aura = useRef<Mesh>(null);
    const glints = useRef<InstancedMesh>(null);
    const body = useMemo(() => createBody(), []);
    const scratch = useMemo(() => createBodyScratch(), []);
    const pose = useMemo(() => new Object3D(), []);

    useFrame(({ camera, clock: canvasClock }) => {
        const group = root.current;
        if (!group) return;
        const vip = findVip(game);
        if (vip) placeCustomerBody(game, vip, hauls[vip.slot], clock.alpha, body, scratch);
        group.visible = vip !== null && body.size > 0.01;
        if (!group.visible) return;
        const time = canvasClock.elapsedTime;
        group.position.set(body.x, 0, body.z);
        if (crownMesh.current) {
            crownMesh.current.position.y =
                (CROWN.y + Math.sin(time * 3.1) * CROWN.bob) * body.size + body.y;
            crownMesh.current.rotation.y = time * CROWN.spin;
            crownMesh.current.scale.setScalar(body.size);
        }
        const left = vip ? (vip.leaveBy - game.world.time) / BALANCE.customers.vip.timeLimit : 1;
        const hurry = left < BEAM.hurry;
        const tint = hurry ? HURRY : CALM;
        if (aura.current)
            aura.current.scale.setScalar(
                AURA.radius *
                    body.size *
                    (1 + Math.sin(time * (hurry ? 11 : 4)) * AURA.pulse * (hurry ? 2 : 1)),
            );
        auraMaterial.current?.color.copy(tint);
        if (beam.current) {
            beam.current.rotation.y = time * BEAM.spin;
            beam.current.scale.set(body.size, body.size, body.size);
        }
        if (beamMaterial.current) {
            beamMaterial.current.color.copy(tint);
            beamMaterial.current.opacity =
                BEAM.opacity *
                (hurry ? 0.6 + 0.4 * Math.sin(time * 14) : 0.85 + 0.15 * Math.sin(time * 3));
        }
        const stars = glints.current;
        if (!stars) return;
        for (let i = 0; i < GLINTS.count; i++) {
            const phase = i / GLINTS.count;
            const angle = time * GLINTS.speed + phase * Math.PI * 2;
            // Each rises as it circles and twinkles out at the top.
            const rise = (time * 0.45 + phase) % 1;
            pose.position.set(
                Math.cos(angle) * GLINTS.orbit,
                GLINTS.from + rise * (GLINTS.to - GLINTS.from) + body.y,
                Math.sin(angle) * GLINTS.orbit,
            );
            pose.quaternion.copy(camera.quaternion);
            pose.rotateZ(angle);
            pose.scale.setScalar(GLINTS.size * Math.sin(Math.PI * rise) * body.size);
            pose.updateMatrix();
            stars.setMatrixAt(i, pose.matrix);
        }
        showInstances(stars, GLINTS.count);
    });

    return (
        <group ref={root} visible={false}>
            <mesh ref={beam} position-y={BEAM.height / 2} name="VIP beam">
                <cylinderGeometry
                    args={[BEAM.radius * 0.7, BEAM.radius, BEAM.height, 16, 1, true]}
                />
                <meshBasicMaterial
                    ref={beamMaterial}
                    map={beamFade}
                    transparent
                    opacity={BEAM.opacity}
                    blending={AdditiveBlending}
                    depthWrite={false}
                    side={DoubleSide}
                    forceSinglePass
                    toneMapped={false}
                />
            </mesh>
            <mesh ref={crownMesh} geometry={crown}>
                <meshStandardMaterial
                    vertexColors
                    flatShading
                    metalness={0.45}
                    roughness={0.28}
                    emissive="#7a4a00"
                    emissiveIntensity={0.8}
                />
            </mesh>
            <mesh
                ref={aura}
                rotation-x={-Math.PI / 2}
                position-y={GROUND_MARKER.height.pad + 0.012}
                renderOrder={GROUND_MARKER.renderOrder.padFill}
            >
                <planeGeometry args={[2, 2]} />
                <meshBasicMaterial
                    ref={auraMaterial}
                    map={glow}
                    transparent
                    opacity={AURA.opacity}
                    blending={AdditiveBlending}
                    depthWrite={false}
                    toneMapped={false}
                />
            </mesh>
            <instancedMesh
                name="VIP glints"
                ref={glints}
                args={[glint, undefined, GLINTS.count]}
                frustumCulled={false}
            >
                <meshBasicMaterial vertexColors toneMapped={false} />
            </instancedMesh>
        </group>
    );
}
