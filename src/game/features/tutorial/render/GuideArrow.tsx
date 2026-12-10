"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { lerp } from "@/game/core/render/interpolate";
import { getTutorialTarget } from "@/game/features/tutorial";
import type { SceneProps } from "@/game/state/game";

const ARROW_COLOR = "#ffcc00";
/** Hide the guide once the player is this close to the target. */
const ARRIVED_DISTANCE = 1.4;
/** Show the ground pointer at the player only when the target is farther than this. */
const POINTER_DISTANCE = 4;

/**
 * Tutorial guidance in the world: a bouncing arrow over the target and a pointer at the
 * player's feet aiming at it. Disappears when the tutorial is done.
 */
export function GuideArrow({ game, clock }: SceneProps) {
    const marker = useRef<Group>(null);
    const pointer = useRef<Group>(null);

    useFrame(({ clock: time }) => {
        const m = marker.current;
        const p = pointer.current;
        if (!m || !p) return;
        const target = getTutorialTarget(game.store.getState());
        const player = game.world.player;
        const px = lerp(player.prevX, player.x, clock.alpha);
        const pz = lerp(player.prevZ, player.z, clock.alpha);
        const distance = target ? Math.hypot(target.x - px, target.z - pz) : 0;
        const show = target !== null && distance > ARRIVED_DISTANCE;
        m.visible = show;
        p.visible = show && distance > POINTER_DISTANCE;
        if (!target || !show) return;
        m.position.set(target.x, 2.6 + Math.abs(Math.sin(time.elapsedTime * 3)) * 0.5, target.z);
        m.rotation.y = time.elapsedTime * 1.5;
        p.position.set(px, 0.06, pz);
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
