"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    DoubleSide,
    Float32BufferAttribute,
    MeshBasicMaterial,
    RingGeometry,
    type Mesh,
} from "three";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getForestTrees } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";

/** The slash the player's axe leaves in the air: a wide crescent swept across the trees in reach. */
const SWEEP = {
    inner: 0.8,
    outer: 2.5,
    /** The crescent's width (radians), and how far it turns as it sweeps. */
    arc: 2.3,
    turn: 1.5,
    height: 1.05,
    seconds: 0.2,
    /** The felling blow's slash is this much bigger. */
    fellScale: 1.3,
    color: [1, 1, 1],
} as const;
const SEGMENTS = 20;

/** A flat crescent, brightest at its leading edge and outer rim, fading to nothing behind. */
function createCrescent(): RingGeometry {
    const ring = new RingGeometry(SWEEP.inner, SWEEP.outer, SEGMENTS, 2, -SWEEP.arc / 2, SWEEP.arc);
    const tint: number[] = [];
    for (let row = 0; row <= 2; row++) {
        for (let i = 0; i <= SEGMENTS; i++) {
            const lead = (i / SEGMENTS) ** 1.6;
            tint.push(...SWEEP.color, lead * (0.3 + 0.7 * (row / 2) ** 2));
        }
    }
    ring.setAttribute("color", new Float32BufferAttribute(tint, 4));
    return ring.rotateX(-Math.PI / 2);
}

/**
 * One slash per swing of the player's axe, from where they stand towards the tree it hit: it
 * sweeps across everything in reach and is gone in a blink. A single mesh, drawn only meanwhile.
 */
export function AxeSweep({ game }: { game: Game }) {
    const mesh = useRef<Mesh<RingGeometry, MeshBasicMaterial>>(null);
    const sweep = useRef({ age: Infinity, heading: 0, scale: 1, at: -1 });
    const { geometry, material } = useMemo(
        () => ({
            geometry: createCrescent(),
            material: new MeshBasicMaterial({
                vertexColors: true,
                transparent: true,
                depthWrite: false,
                toneMapped: false,
                side: DoubleSide,
                forceSinglePass: true,
            }),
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
        const start = (tree: number, inventory: string, scale: number) => {
            const target = getForestTrees(game)[tree];
            const s = sweep.current;
            // One slash per swing: the first tree it lands on aims it.
            if (inventory !== PLAYER_INVENTORY || !target || s.at === game.world.time) return;
            const { x, z } = game.world.player;
            s.at = game.world.time;
            s.age = 0;
            s.scale = scale;
            s.heading = Math.atan2(target.x - x, target.z - z);
            mesh.current?.position.set(x, SWEEP.height, z);
        };
        const offHit = game.events.on("treeChopHit", (e) => start(e.tree, e.inventory, 1));
        const offFell = game.events.on("treeFelled", (e) =>
            start(e.tree, e.inventory, SWEEP.fellScale),
        );
        return () => {
            offHit();
            offFell();
        };
    }, [game]);

    useFrame((_, delta) => {
        const m = mesh.current;
        const s = sweep.current;
        if (!m) return;
        m.visible = s.age < SWEEP.seconds;
        if (!m.visible) return;
        const t = s.age / SWEEP.seconds;
        // Fast out of the shoulder, easing as it passes the trunks.
        const swept = 1 - (1 - t) * (1 - t);
        m.rotation.y = s.heading - Math.PI / 2 + (swept - 0.6) * SWEEP.turn;
        m.scale.setScalar(s.scale * (0.85 + 0.3 * swept));
        m.material.opacity = 1 - t * t;
        s.age += delta;
    });

    return (
        <mesh
            ref={mesh}
            geometry={geometry}
            material={material}
            visible={false}
            frustumCulled={false}
            renderOrder={7}
        />
    );
}
