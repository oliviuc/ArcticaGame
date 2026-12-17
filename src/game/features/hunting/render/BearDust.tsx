"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Object3D, type InstancedMesh } from "three";
import { STEP_SECONDS } from "@/game/content/balance";
import { hashNoise } from "@/game/core/random/hashNoise";
import { showInstances } from "@/game/core/render/instancing/instances";
import { getBearPosition } from "@/game/features/hunting";
import type { SceneProps } from "@/game/state/game";
import { KNOCKOUT, POUNCE, knockoutLanding } from "./bearMoves";

/** Snow thrown up round a bear: by a blow, by a pounce landing, by a knocked-out one coming down. */
const DUST = {
    pool: 72,
    seconds: 0.62,
    hit: { puffs: 7, reach: 1.5, rise: 0.9, size: 0.26 },
    pounce: { puffs: 12, reach: 2.3, rise: 0.7, size: 0.32 },
    knockout: { puffs: 22, reach: 3.4, rise: 1.5, size: 0.42 },
} as const;

interface Puff {
    at: number;
    x: number;
    z: number;
    dx: number;
    dz: number;
    rise: number;
    size: number;
}

type Kind = (typeof DUST)["hit" | "pounce" | "knockout"];

/**
 * Puffs of snow from one instanced pool: a ring of them blown out along the ground and up, each
 * shrinking away. Their paths are worked out from their age.
 */
export function BearDust({ game, clock }: SceneProps) {
    const mesh = useRef<InstancedMesh>(null);
    const pose = useMemo(() => new Object3D(), []);
    // Mutated by events and read every frame: a ref.
    const pool = useRef({
        next: 0,
        puffs: Array.from({ length: DUST.pool }, (): Puff => ({
            at: -Infinity,
            x: 0,
            z: 0,
            dx: 0,
            dz: 0,
            rise: 0,
            size: 0,
        })),
    });

    useEffect(() => {
        const at = { x: 0, z: 0 };
        const burst = (kind: Kind, x: number, z: number, delay: number) => {
            const state = pool.current;
            for (let i = 0; i < kind.puffs; i++) {
                const puff = state.puffs[state.next];
                state.next = (state.next + 1) % DUST.pool;
                if (!puff) continue;
                const angle = (i / kind.puffs) * Math.PI * 2 + hashNoise(state.next, 3.1, 7.7);
                const reach = kind.reach * (0.55 + 0.45 * hashNoise(state.next, 12.9, 4.1));
                puff.at = game.world.time + delay;
                puff.x = x;
                puff.z = z;
                puff.dx = Math.cos(angle) * reach;
                puff.dz = Math.sin(angle) * reach;
                puff.rise = kind.rise * (0.5 + hashNoise(state.next, 5.3, 1.3));
                puff.size = kind.size * (0.7 + 0.6 * hashNoise(state.next, 9.7, 2.9));
            }
        };
        const offHit = game.events.on("bearHit", ({ bear }) => {
            getBearPosition(game, bear, at);
            burst(DUST.hit, at.x, at.z, 0);
        });
        const offKnock = game.events.on("bearKnockedOut", ({ x, z, fromX, fromZ }) => {
            knockoutLanding(x, z, fromX, fromZ, at);
            burst(DUST.knockout, at.x, at.z, KNOCKOUT.flight);
        });
        const offBite = game.events.on("bearBit", ({ x, z }) =>
            burst(DUST.pounce, x, z, POUNCE.seconds),
        );
        const offMiss = game.events.on("bearMissed", ({ x, z }) =>
            burst(DUST.pounce, x, z, POUNCE.seconds),
        );
        return () => {
            offHit();
            offKnock();
            offBite();
            offMiss();
        };
    }, [game]);

    useFrame(() => {
        if (!mesh.current) return;
        const now = game.world.time + clock.alpha * STEP_SECONDS;
        const { puffs } = pool.current;
        let count = 0;
        for (let i = 0; i < puffs.length; i++) {
            const puff = puffs[i];
            if (!puff) continue;
            const t = (now - puff.at) / DUST.seconds;
            if (t < 0 || t >= 1) continue;
            // Out fast, then drifting; up and back down a little.
            const out = 1 - (1 - t) * (1 - t);
            pose.position.set(
                puff.x + puff.dx * out,
                0.15 + puff.rise * Math.sin(Math.PI * Math.min(1, t * 1.3)),
                puff.z + puff.dz * out,
            );
            const size = puff.size * (0.5 + 1.1 * out) * (1 - t * t * t);
            pose.scale.set(size, size, size);
            pose.rotation.set(i, t * 3, i * 2);
            pose.updateMatrix();
            mesh.current.setMatrixAt(count++, pose.matrix);
        }
        showInstances(mesh.current, count);
    });

    return (
        <instancedMesh ref={mesh} args={[undefined, undefined, DUST.pool]} frustumCulled={false}>
            <icosahedronGeometry args={[1, 1]} />
            <meshStandardMaterial color="#ffffff" roughness={1} emissive="#b9d4ee" />
        </instancedMesh>
    );
}
