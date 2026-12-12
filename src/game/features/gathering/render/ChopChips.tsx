"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BoxGeometry, MeshStandardMaterial, type InstancedMesh } from "three";
import { createTransformScratch } from "@/game/core/render/transformScratch";
import { getForestTrees } from "@/game/features/terrain";
import type { SceneProps } from "@/game/state/game";

/** Wood chips flying off the trunk with each axe hit, and a bigger burst when it falls. */
const CHIPS = {
    pool: 48,
    perHit: 7,
    perFall: 14,
    /** The axe meets the trunk this far in front of the chopper, at this height. */
    reach: 0.75,
    height: 0.85,
    /** Launch speed: up, and out to the side and back towards the chopper (m/s). */
    up: [2.2, 3.6],
    out: [0.8, 2.2],
    gravity: 11,
    seconds: 0.85,
    size: [0.13, 0.05, 0.09],
    color: "#f0cf98",
} as const;

interface ChipPool {
    readonly position: Float32Array;
    readonly velocity: Float32Array;
    readonly spin: Float32Array;
    /** Seconds left; 0 = not flying. */
    readonly life: Float32Array;
    next: number;
}

function between([from, to]: readonly [number, number]): number {
    return from + (to - from) * Math.random();
}

/** Throws `count` chips from the axe's strike point (chopper at `fromX/Z`, trunk at `tx/tz`). */
function launch(
    pool: ChipPool,
    fromX: number,
    fromZ: number,
    tx: number,
    tz: number,
    count: number,
) {
    const dx = tx - fromX;
    const dz = tz - fromZ;
    const length = Math.hypot(dx, dz) || 1;
    const ux = dx / length;
    const uz = dz / length;
    const x = fromX + ux * Math.min(CHIPS.reach, length);
    const z = fromZ + uz * Math.min(CHIPS.reach, length);
    for (let n = 0; n < count; n++) {
        const i = pool.next;
        pool.next = (pool.next + 1) % CHIPS.pool;
        const side = (Math.random() - 0.5) * 2;
        const out = between(CHIPS.out);
        pool.position.set([x, CHIPS.height, z], i * 3);
        // Sideways across the swing, and a little back towards the chopper.
        pool.velocity[i * 3] = (-uz * side - ux * 0.5) * out;
        pool.velocity[i * 3 + 1] = between(CHIPS.up);
        pool.velocity[i * 3 + 2] = (ux * side - uz * 0.5) * out;
        pool.spin[i] = (Math.random() - 0.5) * 30;
        pool.life[i] = CHIPS.seconds * (0.7 + Math.random() * 0.3);
    }
}

export function ChopChips({ game }: SceneProps) {
    const mesh = useRef<InstancedMesh>(null);
    const scratch = useMemo(() => createTransformScratch(), []);
    const pool = useRef<ChipPool>({
        position: new Float32Array(CHIPS.pool * 3),
        velocity: new Float32Array(CHIPS.pool * 3),
        spin: new Float32Array(CHIPS.pool),
        life: new Float32Array(CHIPS.pool),
        next: 0,
    });
    const { geometry, material } = useMemo(
        () => ({
            geometry: new BoxGeometry(...CHIPS.size),
            material: new MeshStandardMaterial({ color: CHIPS.color, roughness: 0.9 }),
        }),
        [],
    );
    useEffect(
        () => () => {
            geometry.dispose();
            material.dispose();
        },
        [geometry, material],
    );
    useEffect(() => {
        const at = (tree: number, fromX: number, fromZ: number, count: number) => {
            const t = getForestTrees(game)[tree];
            if (t) launch(pool.current, fromX, fromZ, t.x, t.z, count);
        };
        const offHit = game.events.on("treeChopHit", ({ tree, fromX, fromZ }) =>
            at(tree, fromX, fromZ, CHIPS.perHit),
        );
        const offFell = game.events.on("treeFelled", ({ tree, fromX, fromZ }) =>
            at(tree, fromX, fromZ, CHIPS.perFall),
        );
        return () => {
            offHit();
            offFell();
        };
    }, [game]);

    useFrame((_, delta) => {
        const m = mesh.current;
        if (!m) return;
        const { position, velocity, spin, life } = pool.current;
        const dt = Math.min(delta, 0.05);
        let count = 0;
        for (let i = 0; i < CHIPS.pool; i++) {
            const left = life[i] ?? 0;
            if (left <= 0) continue;
            life[i] = left - dt;
            const vy = (velocity[i * 3 + 1] ?? 0) - CHIPS.gravity * dt;
            velocity[i * 3 + 1] = vy;
            let y = (position[i * 3 + 1] ?? 0) + vy * dt;
            if (y < 0.03) {
                // Landed: they lie in the snow until they vanish.
                y = 0.03;
                velocity[i * 3] = velocity[i * 3 + 1] = velocity[i * 3 + 2] = 0;
            }
            const x = (position[i * 3] ?? 0) + (velocity[i * 3] ?? 0) * dt;
            const z = (position[i * 3 + 2] ?? 0) + (velocity[i * 3 + 2] ?? 0) * dt;
            position[i * 3] = x;
            position[i * 3 + 1] = y;
            position[i * 3 + 2] = z;
            const turn = (spin[i] ?? 0) * (CHIPS.seconds - left);
            scratch.position.set(x, y, z);
            scratch.euler.set(turn, turn * 0.7, 0);
            scratch.quaternion.setFromEuler(scratch.euler);
            // Shrinks away over its last fifth.
            scratch.scale.setScalar(Math.min(1, (left / CHIPS.seconds) * 5));
            scratch.matrix.compose(scratch.position, scratch.quaternion, scratch.scale);
            m.setMatrixAt(count++, scratch.matrix);
        }
        m.count = count;
        m.instanceMatrix.needsUpdate = true;
    });

    return (
        <instancedMesh
            ref={mesh}
            args={[geometry, material, CHIPS.pool]}
            castShadow
            frustumCulled={false}
        />
    );
}
