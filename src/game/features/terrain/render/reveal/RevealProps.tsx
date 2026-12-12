"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Euler, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";
import { instancedMaterial } from "@/game/core/render/instancing/instances";
import type { PropPiece } from "@/game/core/render/models/MergedProps";
import { getPropMesh, useProps } from "@/game/core/render/models/models";
import {
    arrivingSize,
    followingSize,
    leavingAt,
    leavingSize,
    MAP_TRANSITION,
} from "@/game/features/terrain/mapTransition";
import type { RevealClock } from "./useMapReveal";

/**
 * How the pieces move: "pop" grows whole from nothing with the placing, and "rise" grows up out
 * of the ground right behind the clearing (new pieces: the rock walls); "shrink" goes whole and "sink" goes back down into the ground while being pushed
 * outwards (old ones: the rock walls).
 */
export type RevealMotion = "pop" | "rise" | "shrink" | "sink";

const LEAVING: { readonly [M in RevealMotion]: boolean } = {
    pop: false,
    rise: false,
    shrink: true,
    sink: true,
};

/** Whole pieces scale on every axis; the others only in height. */
const WHOLE: { readonly [M in RevealMotion]: boolean } = {
    pop: true,
    rise: false,
    shrink: true,
    sink: false,
};

interface RevealPiece {
    readonly position: Vector3;
    readonly quaternion: Quaternion;
    readonly scale: Vector3;
}

interface RevealBatch {
    readonly mesh: InstancedMesh;
    readonly propMatrix: Matrix4;
    readonly pieces: readonly RevealPiece[];
}

/**
 * How far (m) an old wall rock is pushed outwards, away from the house, as it sinks: the walls
 * read as shoved back to where the new ones rise.
 */
const SINK_PUSH = 9;

const scratch = {
    matrix: new Matrix4(),
    scale: new Vector3(),
    position: new Vector3(),
    euler: new Euler(),
};

/** Moves a sinking piece outwards from the origin, more and more as it goes. */
function pushOut(piece: RevealPiece, clock: RevealClock, distance: number, reach: number) {
    const t = Math.min(
        Math.max((clock.elapsed - leavingAt(distance, reach)) / MAP_TRANSITION.leave, 0),
        1,
    );
    const push = (SINK_PUSH * t * t) / Math.max(distance, 1);
    return scratch.position.set(
        piece.position.x + (piece.position.x - clock.originX) * push,
        piece.position.y,
        piece.position.z + (piece.position.z - clock.originZ) * push,
    );
}

/** Sizes every piece for the transition's time. */
function placePieces(batches: readonly RevealBatch[], motion: RevealMotion, clock: RevealClock) {
    const { matrix, scale } = scratch;
    const leaving = LEAVING[motion];
    const pushed = motion === "sink";
    const reach = leaving ? clock.leaveReach : clock.arriveReach;
    for (const { mesh, propMatrix, pieces } of batches) {
        let anyShown = false;
        for (let i = 0; i < pieces.length; i++) {
            const piece = pieces[i];
            if (!piece) continue;
            const distance = Math.hypot(
                piece.position.x - clock.originX,
                piece.position.z - clock.originZ,
            );
            const size = leaving
                ? leavingSize(clock.elapsed, distance, reach)
                : motion === "rise"
                  ? followingSize(clock.elapsed, distance, clock.leaveReach)
                  : arrivingSize(clock.elapsed, distance, reach);
            if (size <= 0.001) scale.setScalar(0);
            else if (WHOLE[motion]) scale.copy(piece.scale).multiplyScalar(size);
            else scale.set(piece.scale.x, piece.scale.y * size, piece.scale.z);
            anyShown ||= size > 0.001;
            const at = pushed ? pushOut(piece, clock, distance, reach) : piece.position;
            matrix.compose(at, piece.quaternion, scale).multiply(propMatrix);
            mesh.setMatrixAt(i, matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        // Not drawn at all before anything has come up or once everything has sunk.
        mesh.visible = anyShown;
    }
}

/**
 * Props that go or spring up with the map transition's ripple, one at a time: drawn instanced
 * (one draw call per kind of prop) only while it plays. New ones end exactly where the merged
 * scenery that replaces them afterwards has them.
 */
export function RevealProps({
    pieces,
    clock,
    motion,
}: {
    pieces: readonly PropPiece[];
    clock: RevealClock;
    motion: RevealMotion;
}) {
    const { nodes } = useProps();
    const batches = useMemo(() => {
        const byId = new Map<string, PropPiece[]>();
        for (const piece of pieces) {
            const list = byId.get(piece.id);
            if (list) list.push(piece);
            else byId.set(piece.id, [piece]);
        }
        return [...byId].map(([id, group]): RevealBatch => {
            const { geometry, material, matrix } = getPropMesh(nodes, id);
            const mesh = new InstancedMesh(geometry, instancedMaterial(material), group.length);
            // Instances start at nothing; three's bounds would be measured from that.
            mesh.frustumCulled = false;
            // The whole map is in view at once: shadows would double the cost for a few
            // seconds (measured: 602k triangles with them, against 247k for the same view
            // merged). The merged scenery brings them back when the reveal ends.
            mesh.castShadow = false;
            mesh.receiveShadow = true;
            return {
                mesh,
                propMatrix: matrix,
                pieces: group.map((piece) => {
                    const s = piece.scale ?? 1;
                    return {
                        position: new Vector3(piece.x, piece.y ?? 0, piece.z),
                        quaternion: new Quaternion().setFromEuler(
                            scratch.euler.set(0, piece.rotation ?? 0, 0),
                        ),
                        scale: typeof s === "number" ? new Vector3(s, s, s) : new Vector3(...s),
                    };
                }),
            };
        });
    }, [nodes, pieces]);
    useEffect(() => () => batches.forEach((batch) => batch.mesh.dispose()), [batches]);

    useFrame(() => placePieces(batches, motion, clock));

    return (
        <group>
            {batches.map((batch, i) => (
                <primitive key={i} object={batch.mesh} />
            ))}
        </group>
    );
}
