"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { IcosahedronGeometry, MeshStandardMaterial, Object3D, type InstancedMesh } from "three";
import { hashNoise } from "@/game/core/random/hashNoise";
import { showInstances } from "@/game/core/render/instancing/instances";

interface SmokePuffsProps {
    /** Polled every frame: while true, a puff rises every `every` seconds. */
    readonly isActive: () => boolean;
    readonly every: number;
    /** Seconds a puff lives, how high it rises and how wide it drifts (m). */
    readonly lifetime: number;
    readonly rise: number;
    readonly drift: number;
    /** A puff's biggest radius (m). */
    readonly size: number;
    readonly color: string;
    /** Most puffs alive at once. */
    readonly count?: number;
}

interface Puff {
    age: number;
    seed: number;
}

/**
 * Soft cartoon puffs (smoke from a chimney, steam from a machine) rising from the parent
 * group's origin while something works: each swells, drifts and shrinks away. One instanced
 * draw call, none while every puff is gone.
 */
export function SmokePuffs({
    isActive,
    every,
    lifetime,
    rise,
    drift,
    size,
    color,
    count = 10,
}: SmokePuffsProps) {
    const mesh = useRef<InstancedMesh>(null);
    // Mutated every frame: a ref, not a memo (the React Compiler's rule); filled on first use.
    const pool = useRef<Puff[]>([]);
    const timer = useRef(0);
    const next = useRef(0);
    const pose = useMemo(() => new Object3D(), []);
    const look = useMemo(
        () => ({
            geometry: new IcosahedronGeometry(1, 0),
            material: new MeshStandardMaterial({ color, roughness: 1, flatShading: true }),
        }),
        [color],
    );
    useEffect(
        () => () => {
            look.geometry.dispose();
            look.material.dispose();
        },
        [look],
    );

    useFrame((_, delta) => {
        const puffMesh = mesh.current;
        if (!puffMesh) return;
        const dt = Math.min(delta, 0.1);
        const puffs = pool.current;
        while (puffs.length < count) puffs.push({ age: Infinity, seed: 0 });
        if (isActive()) {
            timer.current += dt;
            if (timer.current >= every) {
                timer.current -= every;
                const puff = puffs[next.current % count];
                if (puff) {
                    puff.age = 0;
                    puff.seed = next.current;
                }
                next.current++;
            }
        } else {
            timer.current = every; // the next puff comes as soon as it starts again
        }
        let shown = 0;
        for (const puff of puffs) {
            if (puff.age >= lifetime) continue;
            puff.age += dt;
            const t = Math.min(puff.age / lifetime, 1);
            const angle = hashNoise(puff.seed, 12.9898, 4.1) * Math.PI * 2;
            const spread = drift * t * (0.5 + hashNoise(puff.seed, 78.233, 1.7) * 0.5);
            pose.position.set(
                Math.cos(angle) * spread,
                rise * (1 - (1 - t) * (1 - t)),
                Math.sin(angle) * spread,
            );
            const swell = Math.sin(Math.min(t * 1.6, 1) * Math.PI * 0.5);
            const scale = size * swell * (1 - t * t) * (0.75 + 0.25 * hashNoise(puff.seed, 3.7, 9));
            pose.scale.setScalar(Math.max(scale, 0.001));
            pose.rotation.set(t * 1.3 + angle, angle, 0);
            pose.updateMatrix();
            puffMesh.setMatrixAt(shown++, pose.matrix);
        }
        showInstances(puffMesh, shown);
    });

    return (
        <instancedMesh
            ref={mesh}
            args={[look.geometry, look.material, count]}
            frustumCulled={false}
        />
    );
}
