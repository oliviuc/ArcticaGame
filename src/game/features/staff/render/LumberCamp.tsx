"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { useStore } from "zustand";
import { MAP } from "@/game/content/map";
import { getLogMesh, LOG_MODEL } from "@/game/core/render/logModel";
import { MergedProps, type PropPiece } from "@/game/core/render/MergedProps";
import { animatePop, createPop, type Pop } from "@/game/core/render/popWhenBuilt";
import { isSawmillBuilt } from "@/game/features/sawmill";
import type { SceneProps } from "@/game/state/game";

const { center, restSpots } = MAP.lumberCamp;

/** The fire pit in the middle and a barrel behind it, relative to the centre. */
const CAMP: readonly PropPiece[] = [
    { id: "campfire-pit", x: 0, z: 0, scale: 1.7 },
    { id: "barrel", x: 1.45, z: -1.1 },
];

/** A small flame in the pit: an orange cone with a yellow heart, flickering. */
const FLAME = {
    y: 0.12,
    outer: { radius: 0.3, height: 0.8, color: "#ff8a2a" },
    inner: { radius: 0.17, height: 0.5, color: "#ffd24a" },
    /** Height wobble: amount and speed (rad/s) of two mixed waves. */
    flicker: { amount: 0.14, speedA: 11, speedB: 17 },
} as const;

interface CampLog {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    /** Around Y; 0 lies along z. */
    readonly rotation: number;
    readonly scale: readonly [number, number, number];
}

/** A seat log: thicker than a carried log, so a seated lumberjack sits on it. */
const SEAT_SCALE = [1.6, 1.6, 1.1] as const;
const FIREWOOD_SCALE = [1, 1, 0.8] as const;
const R = LOG_MODEL.radius;
/** A seat under each rest spot, lying across the way to the fire. */
function seatLog(spot: { x: number; z: number }): CampLog {
    const x = spot.x - center.x;
    const z = spot.z - center.z;
    return { x, y: 0, z, rotation: Math.atan2(-z, x), scale: SEAT_SCALE };
}
/** The seats and a little stack of firewood behind the fire, its sawn ends to the camera. */
const LOGS: readonly CampLog[] = [
    ...restSpots.map(seatLog),
    { x: 0.35 - R, y: 0, z: -1.6, rotation: 0, scale: FIREWOOD_SCALE },
    { x: 0.35 + R, y: 0, z: -1.6, rotation: 0.06, scale: FIREWOOD_SCALE },
    { x: 0.35, y: R * 1.7, z: -1.6, rotation: -0.04, scale: FIREWOOD_SCALE },
];

/**
 * The lumberjacks' camp by the sawmill (map level 2), where they sit by the fire while the wood
 * yard is full. Scenery only: nothing about it is solid. It pops up with the sawmill.
 */
export function LumberCamp({ game }: SceneProps) {
    const group = useRef<Group>(null);
    const pop = useRef<Pop>(createPop());
    const built = useStore(game.store, isSawmillBuilt);
    const flame = useRef<Group>(null);
    const log = getLogMesh();
    useFrame(({ clock }, delta) => {
        if (group.current) {
            animatePop(group.current, built, pop.current, delta, game.world.time < 1);
        }
        if (flame.current) {
            const t = clock.elapsedTime;
            const { amount, speedA, speedB } = FLAME.flicker;
            const wobble = (Math.sin(t * speedA) + Math.sin(t * speedB + 1.3)) / 2;
            flame.current.scale.set(1, 1 + wobble * amount, 1);
        }
    });
    return (
        <group position={[center.x, 0, center.z]}>
            <group ref={group} visible={false}>
                <MergedProps pieces={CAMP} />
                {/* Scaled from its base, so the flame flickers upwards. */}
                <group ref={flame} position-y={FLAME.y}>
                    {[FLAME.outer, FLAME.inner].map((cone) => (
                        <mesh key={cone.color} position-y={cone.height / 2}>
                            <coneGeometry args={[cone.radius, cone.height, 7]} />
                            <meshBasicMaterial color={cone.color} />
                        </mesh>
                    ))}
                </group>
                {LOGS.map((piece, i) => (
                    <mesh
                        key={i}
                        geometry={log.geometry}
                        material={log.material}
                        position={[piece.x, piece.y, piece.z]}
                        rotation-y={piece.rotation}
                        scale={piece.scale}
                        castShadow
                        receiveShadow
                    />
                ))}
            </group>
        </group>
    );
}
