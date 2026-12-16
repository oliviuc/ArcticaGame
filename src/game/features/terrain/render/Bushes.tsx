"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    Euler,
    IcosahedronGeometry,
    Matrix4,
    MeshStandardMaterial,
    Quaternion,
    Vector3,
    type BufferGeometry,
    type Mesh,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MapLevel } from "@/game/content/mapLevels";
import { hashNoise } from "@/game/core/random/hashNoise";
import { paintGeometry } from "@/game/core/render/models/paintGeometry";
import { layoutBushes, type Bush } from "./bushLayout";
import { MAP_TRANSITION_SECONDS } from "@/game/features/terrain/mapTransition";
import type { RevealClock } from "@/game/features/terrain/render/reveal/useMapReveal";
import { applyReveal } from "@/game/features/terrain/render/reveal/revealMaterial";

const COLORS = {
    leaf: "#3f9150",
    leafDark: "#337a43",
    snow: "#ffffff",
    berry: "#e0463f",
} as const;

const scratch = {
    matrix: new Matrix4(),
    q: new Quaternion(),
    e: new Euler(),
    s: new Vector3(),
    p: new Vector3(),
};

function part(
    geometry: BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    turn: number,
): BufferGeometry {
    const { matrix, q, e, s, p } = scratch;
    matrix.compose(p.set(x, y, z), q.setFromEuler(e.set(0, turn, 0)), s.set(sx, sy, sz));
    return paintGeometry(geometry.applyMatrix4(matrix), color);
}

/** A clump of three leafy lobes under a cap of snow, with red berries on some. */
function addBush(parts: BufferGeometry[], bush: Bush, index: number): void {
    const { x, z, scale: k, turn } = bush;
    const rot = (dx: number, dz: number): [number, number] => {
        const c = Math.cos(turn);
        const s = Math.sin(turn);
        return [x + (dx * c - dz * s) * k, z + (dx * s + dz * c) * k];
    };
    const lobes: readonly (readonly [number, number, number])[] = [
        [0, 0, 0.5],
        [0.45, 0.2, 0.36],
        [-0.38, 0.25, 0.34],
    ];
    lobes.forEach(([dx, dz, r], i) => {
        const [px, pz] = rot(dx, dz);
        const color = i === 0 ? COLORS.leaf : COLORS.leafDark;
        parts.push(
            part(
                new IcosahedronGeometry(1, i === 0 ? 1 : 0),
                color,
                px,
                r * k * 0.8,
                pz,
                r * k,
                r * k * 0.8,
                r * k,
                turn,
            ),
        );
    });
    const [cx, cz] = rot(0, 0);
    parts.push(
        part(
            new IcosahedronGeometry(1, 1),
            COLORS.snow,
            cx,
            0.62 * k,
            cz,
            0.42 * k,
            0.2 * k,
            0.4 * k,
            turn,
        ),
    );
    for (let i = 0; i < bush.berries; i++) {
        const a = hashNoise(index * 13 + i, 5.1, 2.7) * Math.PI * 2;
        const d = 0.3 + hashNoise(index * 7 + i, 9.3, 1.1) * 0.25;
        const [bx, bz] = rot(Math.cos(a) * d, Math.sin(a) * d);
        parts.push(
            part(
                new IcosahedronGeometry(1, 0),
                COLORS.berry,
                bx,
                (0.25 + hashNoise(i + index, 3.3, 8.8) * 0.25) * k,
                bz,
                0.07 * k,
                0.07 * k,
                0.07 * k,
                0,
            ),
        );
    }
}

/**
 * Berry bushes along the inside of the fence: one merged mesh per level. They spring up with
 * the map's transition when it grows, once the smaller map's have squashed away (`leaving`).
 */
export function Bushes({
    level,
    reveal,
    leaving = false,
}: {
    level: MapLevel;
    reveal: RevealClock;
    leaving?: boolean;
}) {
    const geometry = useMemo(() => {
        const parts: BufferGeometry[] = [];
        layoutBushes(level).forEach((bush, i) => addBush(parts, bush, i));
        const merged = mergeGeometries(parts);
        for (const p of parts) p.dispose();
        if (!merged) throw new Error("bush parts have mismatched attributes");
        return merged;
    }, [level]);
    useEffect(() => () => geometry.dispose(), [geometry]);
    const material = useMemo(() => {
        const leaves = new MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.9,
            flatShading: true,
        });
        applyReveal(leaves, leaving);
        return leaves;
    }, [leaving]);
    useEffect(() => () => material.dispose(), [material]);
    // Its shadow can't follow the bushes as they grow, so it casts none until they stand.
    const mesh = useRef<Mesh>(null);
    useFrame(() => {
        if (mesh.current) mesh.current.castShadow = reveal.elapsed >= MAP_TRANSITION_SECONDS;
    });
    return <mesh ref={mesh} geometry={geometry} material={material} castShadow />;
}
