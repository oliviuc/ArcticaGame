"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Color, MeshBasicMaterial, MeshStandardMaterial, type Group, type Mesh } from "three";
import { SmokePuffs } from "@/game/core/render/effects/SmokePuffs";
import type { SceneProps } from "@/game/state/game";
import {
    CANNERY_SHAPE,
    createBeltRibsGeometry,
    createGearGeometry,
    createLampGeometry,
    createPressHeadGeometry,
} from "./canneryGeometry";
import { halfThickness, MachineGoods, smooth, unitProgress } from "./MachineGoods";
import { localMachinePoint } from "./productionLayout";

/** How metal becomes a can, as shares of its time on the belt once it has landed. */
const MOTION = {
    /** It rides to the press, which slams down on it fast and lifts slowly off the can. */
    pressFrom: 0.34,
    contact: 0.44,
    pressTo: 0.6,
    /** The can springs up wobbling as the press lifts, then rolls on to the belt's end. */
    wobble: 0.18,
} as const;

/** The belt's ribs slide at this speed while it runs; the gear turns at `gearSpeed`. */
const BELT_SPEED = 1.7;
const GEAR_SPEED = 5.6;

/** The lamp: a slow amber glow while idle, flashing red as the press comes down. */
const LAMP = {
    idle: new Color("#ffb020").multiplyScalar(0.55),
    flash: new Color("#ff2a1a").multiplyScalar(1.6),
    off: new Color("#7a2416"),
    rate: 22,
} as const;

/** The steam bursting out under the press at each stamp. */
const STEAM = { share: 0.1, every: 0.025, lifetime: 0.7, rise: 1, drift: 1.4, size: 0.32 } as const;

/**
 * The can factory at work: the belt runs, the gear turns and an ingot rides from the bin's end
 * to the press, which slams down on it, the lamp flashing red and steam bursting out, and
 * lifts off a fresh can that springs up wobbling and rolls on to the belt's end.
 */
export function CanneryWorks({ game, clock }: SceneProps) {
    const holder = useRef<Group>(null);
    const before = useRef<Group>(null);
    const after = useRef<Group>(null);
    const press = useRef<Group>(null);
    const ribs = useRef<Mesh>(null);
    const gear = useRef<Mesh>(null);
    // Mutated every frame: a ref, not a memo (the React Compiler's rule).
    const beltOffset = useRef(0);
    const look = useMemo(
        () => ({
            press: createPressHeadGeometry(),
            ribs: createBeltRibsGeometry(),
            gear: createGearGeometry(),
            lamp: createLampGeometry(),
            material: new MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.5,
                flatShading: true,
            }),
            lampMaterial: new MeshBasicMaterial({ color: LAMP.idle, toneMapped: false }),
        }),
        [],
    );
    useEffect(
        () => () => {
            look.press.dispose();
            look.ribs.dispose();
            look.gear.dispose();
            look.lamp.dispose();
            look.material.dispose();
            look.lampMaterial.dispose();
        },
        [look],
    );
    const [inX, inY, inZ] = localMachinePoint("cannery", "in");
    const [outX] = localMachinePoint("cannery", "out");
    const { upY, downY, size } = CANNERY_SHAPE.press;
    const beltY = CANNERY_SHAPE.belt.y;
    const madeHalf = halfThickness("can");
    const stamping = () => {
        const q = unitProgress(game, "cannery", 0);
        return q >= MOTION.contact && q < MOTION.contact + STEAM.share;
    };

    useFrame((_, delta) => {
        const unit = holder.current;
        const ingot = before.current;
        const can = after.current;
        if (!unit || !ingot || !can) return;
        const dt = Math.min(delta, 0.1);
        const q = unitProgress(game, "cannery", clock.alpha);
        const { pressFrom, contact, pressTo, wobble } = MOTION;
        unit.visible = q >= 0;
        let pressY = upY;
        let rolling = q >= 0;
        if (q >= 0) {
            const canned = q >= contact;
            ingot.visible = !canned;
            can.visible = canned;
            let x = 0;
            if (q < pressFrom) x = inX * (1 - smooth(q / pressFrom));
            else if (q >= pressTo) x = outX * smooth((q - pressTo) / (1 - pressTo));
            else rolling = false;
            let down = 0;
            if (q >= pressFrom && q < contact)
                down = ((q - pressFrom) / (contact - pressFrom)) ** 2;
            else if (q >= contact && q < pressTo) down = 1 - (q - contact) / (pressTo - contact);
            pressY = upY - (upY - downY) * down;
            unit.position.set(x, inY, inZ);
            if (canned) {
                // Squashed under the press, it springs up as the press lifts, wobbling.
                const room = (pressY - size[1] / 2 - beltY) / (madeHalf * 2);
                const rolled = (q - pressTo) / (1 - pressTo);
                const spring =
                    q < pressTo
                        ? Math.min(room, 1)
                        : 1 + wobble * Math.sin(rolled * 18) * Math.max(0, 1 - rolled * 2);
                const bulge = 1 + (1 - spring) * 0.6;
                can.scale.set(bulge, spring, bulge);
                can.position.y = madeHalf * spring;
                // The label spins towards us, then the tin rocks onto its base.
                const roll = Math.max(0, rolled);
                can.rotation.y = -Math.PI * 2 * (1 - smooth(roll));
                can.rotation.z = 0.32 * Math.sin(roll * Math.PI * 4) * (1 - roll);
                const hop = game.store.getState().batches.cannery === "hit" ? 0.72 : 0.4;
                can.position.y += Math.sin(roll * Math.PI) * hop;
            }
        }
        if (press.current) press.current.position.y = pressY;
        if (rolling)
            beltOffset.current = (beltOffset.current + dt * BELT_SPEED) % CANNERY_SHAPE.belt.rib;
        if (ribs.current) ribs.current.position.x = beltOffset.current;
        if (gear.current && q >= 0) gear.current.rotation.z -= dt * GEAR_SPEED;
        const pressing = q >= pressFrom && q < pressTo + 0.1;
        if (!pressing) look.lampMaterial.color.copy(LAMP.idle);
        else {
            const on = Math.sin(game.world.time * LAMP.rate) > 0;
            look.lampMaterial.color.copy(on ? LAMP.flash : LAMP.off);
        }
    });

    const { gear: gearAt } = CANNERY_SHAPE;
    return (
        <>
            <MachineGoods building="cannery" holder={holder} before={before} after={after} />
            <group ref={press} position-y={upY}>
                <mesh geometry={look.press} material={look.material} castShadow />
            </group>
            <mesh ref={ribs} geometry={look.ribs} material={look.material} />
            <mesh
                ref={gear}
                geometry={look.gear}
                material={look.material}
                position={[gearAt.x, gearAt.y, gearAt.z]}
            />
            <mesh geometry={look.lamp} material={look.lampMaterial} />
            <group position={[0, beltY + 0.25, 0]}>
                <SmokePuffs
                    isActive={stamping}
                    every={STEAM.every}
                    lifetime={STEAM.lifetime}
                    rise={STEAM.rise}
                    drift={STEAM.drift}
                    size={STEAM.size}
                    color="#ffffff"
                    count={14}
                />
            </group>
        </>
    );
}
