"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
    IcosahedronGeometry,
    InstancedMesh,
    Matrix4,
    MeshBasicMaterial,
    Quaternion,
    Vector3,
} from "three";
import type { MapLevel } from "@/game/content/mapLevels";
import { hashNoise } from "@/game/core/random/hashNoise";
import {
    arrivingAt,
    leavingAt,
    transitionOrigin,
    transitionReach,
} from "@/game/features/terrain/mapTransition";
import { marketMiddle } from "./RevealEffects";
import type { RevealClock } from "./useMapReveal";

/**
 * A swarm of golden sparks arcing from where something stood on the smaller map to where it
 * stands on the bigger one: they lift off as it squashes away and land as it springs up, so a
 * thing that moved (the market) is seen to travel rather than vanish and turn up elsewhere.
 */
const SPARKS = {
    count: 30,
    color: "#ffd65a",
    /** Peak height of the arc, metres: [min, max]. */
    arc: [4, 7.5] as const,
    /** How far round its start and end point a spark lifts off and lands, metres. */
    scatter: 1.8,
    size: 0.26,
    /** Seconds the swarm takes to lift off, and to land, one spark after another. */
    stagger: 0.1,
    /** Lift off this long after it starts to go; land this long after it starts to spring up. */
    liftOff: 0.05,
    landing: 0.06,
} as const;

interface Spark {
    readonly fromX: number;
    readonly fromZ: number;
    readonly toX: number;
    readonly toZ: number;
    readonly start: number;
    readonly end: number;
    readonly arc: number;
    readonly size: number;
}

function noise(n: number, seed: number): number {
    return hashNoise(n, 3.17 + seed, 41.9);
}

/** The sparks for the market's move between `from` and `level`; none if it stays put. */
function planSparks(level: MapLevel, from: MapLevel): Spark[] {
    const was = marketMiddle(from);
    const now = marketMiddle(level);
    if (was.x === now.x && was.z === now.z) return [];
    const origin = transitionOrigin(level);
    const away = (x: number, z: number) => Math.hypot(x - origin.x, z - origin.z);
    const start = leavingAt(away(was.x, was.z), transitionReach(from, origin)) + SPARKS.liftOff;
    const end = arrivingAt(away(now.x, now.z), transitionReach(level, origin)) + SPARKS.landing;
    return Array.from({ length: SPARKS.count }, (_, i) => {
        const a = noise(i, 1) * Math.PI * 2;
        const b = noise(i, 2) * Math.PI * 2;
        const r = SPARKS.scatter * Math.sqrt(noise(i, 3));
        const delay = noise(i, 4) * SPARKS.stagger;
        return {
            fromX: was.x + Math.cos(a) * r,
            fromZ: was.z + Math.sin(a) * r,
            toX: now.x + Math.cos(b) * r,
            toZ: now.z + Math.sin(b) * r,
            start: start + delay,
            end: end + delay,
            arc: SPARKS.arc[0] + (SPARKS.arc[1] - SPARKS.arc[0]) * noise(i, 5),
            size: SPARKS.size * (0.7 + noise(i, 6) * 0.6),
        };
    });
}

const scratch = {
    matrix: new Matrix4(),
    position: new Vector3(),
    quaternion: new Quaternion(),
    scale: new Vector3(),
};

function placeSparks(mesh: InstancedMesh, sparks: readonly Spark[], elapsed: number): void {
    const { matrix, position, quaternion, scale } = scratch;
    let shown = false;
    for (let i = 0; i < sparks.length; i++) {
        const spark = sparks[i];
        if (!spark) continue;
        const t = (elapsed - spark.start) / (spark.end - spark.start);
        if (t <= 0 || t >= 1) {
            mesh.setMatrixAt(i, matrix.makeScale(0, 0, 0));
            continue;
        }
        shown = true;
        // Quick off the ground, slowing over the top, diving into the new place.
        const along = t * t * (3 - 2 * t);
        position.set(
            spark.fromX + (spark.toX - spark.fromX) * along,
            0.5 + spark.arc * 4 * t * (1 - t),
            spark.fromZ + (spark.toZ - spark.fromZ) * along,
        );
        scale.setScalar(spark.size * (0.5 + Math.sin(Math.PI * t)));
        mesh.setMatrixAt(i, matrix.compose(position, quaternion, scale));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.visible = shown;
}

/** Sparks flying with whatever moved when the map grew. Mounted only while the transition plays. */
export function RevealFlights({
    clock,
    level,
    from,
}: {
    clock: RevealClock;
    level: MapLevel;
    from: MapLevel;
}) {
    const fx = useMemo(() => {
        const sparks = planSparks(level, from);
        const mesh = new InstancedMesh(
            new IcosahedronGeometry(1, 0),
            new MeshBasicMaterial({ color: SPARKS.color, toneMapped: false }),
            Math.max(sparks.length, 1),
        );
        mesh.frustumCulled = false;
        mesh.visible = false;
        return { sparks, mesh };
    }, [level, from]);
    useEffect(
        () => () => {
            fx.mesh.geometry.dispose();
            if (!Array.isArray(fx.mesh.material)) fx.mesh.material.dispose();
            fx.mesh.dispose();
        },
        [fx],
    );
    useFrame(() => placeSparks(fx.mesh, fx.sparks, clock.elapsed));
    return <primitive object={fx.mesh} />;
}
