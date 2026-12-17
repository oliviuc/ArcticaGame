"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { MeshBasicMaterial, type Group } from "three";
import { SmokePuffs } from "@/game/core/render/effects/SmokePuffs";
import { Campfire } from "@/game/core/render/fire/Campfire";
import type { SceneProps } from "@/game/state/game";
import { createGrillGlowGeometry, GRILL_SHAPE } from "./grillGeometry";
import { clamp01, MachineGoods, smooth, unitProgress } from "./MachineGoods";

/** How a piece of meat cooks, as shares of its time on the grate once it has landed. */
const MOTION = {
    /** It sizzles, then leaps up spinning and comes down the other side up: a steak. */
    flipFrom: 0.28,
    flipTo: 0.7,
    hop: 1.47,
    turns: 1.5,
    sizzle: 0.08,
    /** Landing back on the grate it squashes flat and springs back. */
    landShare: 0.14,
    landSquash: 0.38,
} as const;

/** The fire: low while idle, roaring up as each piece lands, flickering all the while. */
const FIRE = {
    scale: [1.7, 0.75, 0.85] as const,
    idle: 0.55,
    working: 1.1,
    burst: 1.2,
    burstShare: 0.22,
    flicker: 0.12,
} as const;

/** The oven window's glow: dim while idle, bright and flickering while it cooks. */
const GLOW = { idle: 0.45, working: 1.15, flicker: 0.25 } as const;

/** Steam off the meat while it cooks. */
const STEAM = { every: 0.16, lifetime: 1.2, rise: 1.8, drift: 0.7, size: 0.42 } as const;

/**
 * The stove at work: raw meat hops from the basket on to the grate, sizzles over the fire,
 * leaps up in a spin and lands seared side up as a steak, the fire roaring up each time and the
 * oven window flickering with it, steam rising off the grate.
 */
export function GrillWorks({ game, clock }: SceneProps) {
    const holder = useRef<Group>(null);
    const before = useRef<Group>(null);
    const after = useRef<Group>(null);
    const fire = useRef<Group>(null);
    const glow = useMemo(
        () => ({
            geometry: createGrillGlowGeometry(),
            material: new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
        }),
        [],
    );
    useEffect(
        () => () => {
            glow.geometry.dispose();
            glow.material.dispose();
        },
        [glow],
    );
    const { cook, grateY } = GRILL_SHAPE;
    const cookY = grateY + 0.04;

    useFrame(() => {
        const unit = holder.current;
        const raw = before.current;
        const steak = after.current;
        if (!unit || !raw || !steak) return;
        const q = unitProgress(game, "grill", clock.alpha);
        const t = game.world.time;
        unit.visible = q >= 0;
        if (q >= 0) {
            const { flipFrom, flipTo, hop, turns, sizzle, landShare, landSquash } = MOTION;
            const flip = smooth(clamp01((q - flipFrom) / (flipTo - flipFrom)));
            const cooked = flip >= 0.5;
            raw.visible = !cooked;
            steak.visible = cooked;
            const lift = Math.sin(Math.PI * flip);
            unit.position.set(
                cook.x + 0.21 * Math.sin(Math.PI * 2 * flip),
                cookY + lift * hop,
                cook.z + 0.48 * lift,
            );
            unit.rotation.y = 0.18 + lift * 0.82;
            const perfect = game.store.getState().batches.grill === "hit";
            unit.scale.setScalar(1.19 + lift * 0.29 + (perfect ? 0.14 : 0));
            const spin = Math.PI * 2 * turns * flip;
            raw.rotation.x = spin;
            steak.rotation.x = spin - Math.PI * 2 * turns;
            // Lying on the grate it sizzles: a quick shiver; landing, it squashes flat.
            const lying = flip <= 0 || flip >= 1 ? 1 : 0;
            const landed = (q - flipTo) / landShare;
            const squash = landed > 0 && landed < 1 ? landSquash * Math.sin(Math.PI * landed) : 0;
            const shiver = sizzle * lying * Math.sin(t * 53);
            const piece = cooked ? steak : raw;
            piece.scale.set(1 + squash * 0.6, 1 + shiver - squash, 1 + squash * 0.6);
        }
        const flame = fire.current;
        if (flame) {
            let size = FIRE.idle;
            if (q >= 0) size = FIRE.working + FIRE.burst * Math.max(0, 1 - q / FIRE.burstShare);
            size *= 1 + FIRE.flicker * Math.sin(t * 19) * Math.sin(t * 7.3);
            const [x, y, z] = FIRE.scale;
            flame.scale.set(x, y * size, z);
        }
        const light = q >= 0 ? GLOW.working : GLOW.idle;
        glow.material.color.setScalar(
            light * (1 + GLOW.flicker * Math.sin(t * 17) * Math.sin(t * 5.1)),
        );
    });

    return (
        <>
            <MachineGoods building="grill" holder={holder} before={before} after={after} />
            <group ref={fire} position={[cook.x, GRILL_SHAPE.fireY, cook.z]} scale={FIRE.scale}>
                <Campfire groundGlow={false} />
            </group>
            <mesh geometry={glow.geometry} material={glow.material} />
            <group position={[cook.x, grateY + 0.3, cook.z]}>
                <SmokePuffs
                    isActive={() => unitProgress(game, "grill", 0) >= 0}
                    every={STEAM.every}
                    lifetime={STEAM.lifetime}
                    rise={STEAM.rise}
                    drift={STEAM.drift}
                    size={STEAM.size}
                    color="#f2f4f7"
                />
            </group>
        </>
    );
}
