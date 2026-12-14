"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { MeshBasicMaterial, RingGeometry, type Mesh } from "three";
import { boothPosition } from "@/game/content/buildings";
import { MAP_LEVELS, type MapLevel } from "@/game/content/mapLevels";
import type { Point } from "@/game/core/math/vec2";
import {
    CONFETTI,
    createBurstEffects,
    disposeBurstEffects,
    placeBurstEffects,
    type Burst,
} from "@/game/core/render/effects/celebrationBursts";
import {
    arrivingAt,
    leavingAt,
    MAP_TRANSITION,
    transitionOrigin,
    transitionReach,
} from "@/game/features/terrain/mapTransition";
import { getGateFrames } from "@/game/features/terrain/mapShapes";
import type { RevealClock } from "./useMapReveal";

/** Runs out from the cabin as the new map springs up (m/s), fading as it goes. */
const RING = { color: "#ffc93c", opacity: 0.85, maxRadius: 48, speed: 60 } as const;

/** Bursts come a moment into a piece's pop (or its squash), when it is most lively. */
const BURST_DELAY = 0.1;

/** Seconds after the map grew that the last confetti has landed. */
export const REVEAL_EFFECTS_SECONDS =
    MAP_TRANSITION.placeStart + MAP_TRANSITION.placeSpread + BURST_DELAY + CONFETTI.lifetime;

/** The middle of the market's first two counters at `level`. */
export function marketMiddle(level: MapLevel): Point {
    const a = boothPosition(level, "booth_1");
    const b = boothPosition(level, "booth_2");
    return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
}

function puffOnly(time: number, at: Point, radius: readonly [number, number]): Burst {
    return {
        time,
        x: at.x,
        z: at.z,
        height: 0,
        confetti: 0,
        puffs: 14,
        puffRadius: radius,
        power: 0.7,
    };
}

/**
 * Snow puffs where the hut and the old market squash away; then confetti and puffs from the
 * cabin as it springs up, from the market at its new place and from each gate the bigger map
 * adds, each as it pops.
 */
function planBursts(level: MapLevel, from: MapLevel): Burst[] {
    const origin = transitionOrigin(level);
    const leaveReach = transitionReach(from, origin);
    const arriveReach = transitionReach(level, origin);
    const away = (p: Point) => Math.hypot(p.x - origin.x, p.z - origin.z);
    const hut = MAP_LEVELS[from].house.center;
    const oldMarket = marketMiddle(from);
    const newMarket = marketMiddle(level);
    const squashed = MAP_TRANSITION.leave * 0.6;
    const bursts: Burst[] = [
        puffOnly(leavingAt(away(hut), leaveReach) + squashed, hut, [2, 4.5]),
        {
            time: MAP_TRANSITION.placeStart + 0.05,
            x: origin.x,
            z: origin.z,
            height: 4,
            confetti: 90,
            puffs: 22,
            puffRadius: [2.4, 5.6],
            power: 1,
        },
    ];
    if (oldMarket.x !== newMarket.x || oldMarket.z !== newMarket.z) {
        bursts.push(
            puffOnly(leavingAt(away(oldMarket), leaveReach) + squashed, oldMarket, [2.5, 6]),
            {
                time: arrivingAt(away(newMarket), arriveReach) + BURST_DELAY,
                x: newMarket.x,
                z: newMarket.z,
                height: 3,
                confetti: 40,
                puffs: 14,
                puffRadius: [2.5, 6],
                power: 0.85,
            },
        );
    }
    const oldSides = new Set(getGateFrames(from).map((gate) => gate.side));
    for (const gate of getGateFrames(level)) {
        if (oldSides.has(gate.side)) continue;
        bursts.push({
            time: arrivingAt(away(gate), arriveReach) + BURST_DELAY,
            x: gate.x,
            z: gate.z,
            height: 3,
            confetti: 36,
            puffs: 10,
            puffRadius: [1, 3],
            power: 0.8,
        });
    }
    return bursts;
}

/** The ring runs out from the cabin as the new map springs up, fading as it goes. */
function placeRing(ring: Mesh, material: MeshBasicMaterial, elapsed: number): void {
    const radius = RING.speed * (elapsed - MAP_TRANSITION.placeStart);
    ring.visible = radius > 0.5 && radius < RING.maxRadius;
    ring.scale.setScalar(Math.max(radius, 0.01));
    material.opacity = RING.opacity * (1 - radius / RING.maxRadius);
}

/**
 * The map transition's effects: snow puffs where the hut and the old market squash away;
 * confetti and snow puffs bursting from the cabin, the market's new place and each new gate as
 * they spring up, and a golden ring on the ground running out from the cabin. Mounted only
 * while the transition plays.
 */
export function RevealEffects({
    clock,
    level,
    from,
}: {
    clock: RevealClock;
    level: MapLevel;
    from: MapLevel;
}) {
    const fx = useMemo(() => createBurstEffects(planBursts(level, from)), [level, from]);
    useEffect(() => () => disposeBurstEffects(fx), [fx]);
    const ringGeometry = useMemo(() => new RingGeometry(0.93, 1, 128), []);
    useEffect(() => () => ringGeometry.dispose(), [ringGeometry]);
    const ring = useRef<Mesh>(null);
    const ringMaterial = useRef<MeshBasicMaterial>(null);

    useFrame(() => {
        placeBurstEffects(fx, clock.elapsed);
        if (ring.current && ringMaterial.current) {
            placeRing(ring.current, ringMaterial.current, clock.elapsed);
        }
    });

    return (
        <group>
            <primitive object={fx.confettiMesh} />
            <primitive object={fx.puffMesh} />
            <mesh
                ref={ring}
                geometry={ringGeometry}
                position={[clock.originX, 0.06, clock.originZ]}
                rotation-x={-Math.PI / 2}
                visible={false}
            >
                <meshBasicMaterial
                    ref={ringMaterial}
                    color={RING.color}
                    transparent
                    depthWrite={false}
                    toneMapped={false}
                />
            </mesh>
        </group>
    );
}
