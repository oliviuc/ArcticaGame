"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { Group } from "three";
import { interpolateMover, type GroundPose } from "@/game/core/render/interpolate";
import { getTutorialTarget } from "@/game/features/tutorial";
import type { SceneProps } from "@/game/state/game";

const ARROW_COLOR = "#ffcc00";
/** Hide the guide once the player is this close to the target. */
const ARRIVED_DISTANCE = 1.4;
/** Show the ground pointer at the player only when the target is farther than this. */
const POINTER_DISTANCE = 4;
/** The arrow over the target bounces between these heights and turns slowly. */
const MARKER = { height: 2.6, bounce: 0.5, bounceSpeed: 3, turnSpeed: 1.5 } as const;
const POINTER_HEIGHT = 0.06;

/**
 * Tutorial guidance in the world: a bouncing arrow over the target and a pointer at the
 * player's feet aiming at it. Disappears when the tutorial is done.
 */
export function GuideArrow({ game, clock }: SceneProps) {
    const marker = useRef<Group>(null);
    const pointer = useRef<Group>(null);
    const player = useMemo<GroundPose>(() => ({ x: 0, z: 0, heading: 0 }), []);

    useFrame(({ clock: time }) => {
        const m = marker.current;
        const p = pointer.current;
        if (!m || !p) return;
        const target = getTutorialTarget(game.store.getState());
        const { x: px, z: pz } = interpolateMover(game.world.player, clock.alpha, player);
        const distance = target ? Math.hypot(target.x - px, target.z - pz) : 0;
        const show = target !== null && distance > ARRIVED_DISTANCE;
        m.visible = show;
        p.visible = show && distance > POINTER_DISTANCE;
        if (!target || !show) return;
        const bounce = Math.abs(Math.sin(time.elapsedTime * MARKER.bounceSpeed)) * MARKER.bounce;
        m.position.set(target.x, MARKER.height + bounce, target.z);
        m.rotation.y = time.elapsedTime * MARKER.turnSpeed;
        p.position.set(px, POINTER_HEIGHT, pz);
        p.rotation.y = Math.atan2(target.x - px, target.z - pz);
    });

    return (
        <group>
            <group ref={marker}>
                <mesh position={[0, 0.35, 0]} rotation-x={Math.PI}>
                    <coneGeometry args={[0.45, 0.8, 4]} />
                    <meshStandardMaterial
                        color={ARROW_COLOR}
                        emissive={ARROW_COLOR}
                        emissiveIntensity={0.35}
                    />
                </mesh>
                <mesh position={[0, 1.05, 0]}>
                    <cylinderGeometry args={[0.16, 0.16, 0.7, 8]} />
                    <meshStandardMaterial
                        color={ARROW_COLOR}
                        emissive={ARROW_COLOR}
                        emissiveIntensity={0.35}
                    />
                </mesh>
            </group>
            <group ref={pointer}>
                <mesh position={[0, 0, 1.6]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]}>
                    <circleGeometry args={[0.42, 3]} />
                    <meshBasicMaterial
                        color={ARROW_COLOR}
                        transparent
                        opacity={0.9}
                        depthWrite={false}
                    />
                </mesh>
            </group>
        </group>
    );
}
