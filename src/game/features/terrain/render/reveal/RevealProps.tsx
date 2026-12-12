"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Euler, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";
import { instancedMaterial } from "@/game/core/render/instancing/instances";
import type { PropPiece } from "@/game/core/render/models/MergedProps";
import { getPropMesh, useProps } from "@/game/core/render/models/models";
import { revealScale, type RevealClock, type RevealMotion } from "./mapReveal";

interface RevealPiece {
    readonly position: Vector3;
    readonly quaternion: Quaternion;
    readonly scale: Vector3;
    /** Metres from the wave's origin. */
    readonly distance: number;
}

interface RevealBatch {
    readonly mesh: InstancedMesh;
    readonly propMatrix: Matrix4;
    readonly pieces: readonly RevealPiece[];
}

const scratch = { matrix: new Matrix4(), scale: new Vector3(), euler: new Euler() };

/** Sizes every piece for `elapsed` seconds into the reveal. */
function placePieces(batches: readonly RevealBatch[], motion: RevealMotion, elapsed: number) {
    const { matrix, scale } = scratch;
    for (const { mesh, propMatrix, pieces } of batches) {
        let anyShown = false;
        for (let i = 0; i < pieces.length; i++) {
            const piece = pieces[i];
            if (!piece) continue;
            const size = revealScale(motion, elapsed, piece.distance);
            if (size <= 0.001) scale.setScalar(0);
            else if (motion === "pop") scale.copy(piece.scale).multiplyScalar(size);
            else scale.set(piece.scale.x, piece.scale.y * size, piece.scale.z);
            anyShown ||= size > 0.001;
            matrix.compose(piece.position, piece.quaternion, scale).multiply(propMatrix);
            mesh.setMatrixAt(i, matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        // Not drawn at all before anything has come up or once everything has sunk.
        mesh.visible = anyShown;
    }
}

/**
 * Props that pop up, rise or sink with the reveal's wave, one at a time: drawn instanced (one
 * draw call per kind of prop) only while the reveal plays. They end exactly where the merged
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
                        distance: Math.hypot(piece.x - clock.originX, piece.z - clock.originZ),
                    };
                }),
            };
        });
    }, [nodes, pieces, clock]);
    useEffect(() => () => batches.forEach((batch) => batch.mesh.dispose()), [batches]);

    useFrame(() => placePieces(batches, motion, clock.elapsed));

    return (
        <group>
            {batches.map((batch, i) => (
                <primitive key={i} object={batch.mesh} />
            ))}
        </group>
    );
}
