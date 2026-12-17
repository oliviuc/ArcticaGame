"use client";

import { useEffect, useLayoutEffect, useMemo } from "react";
import {
    BufferAttribute,
    BufferGeometry,
    Euler,
    Matrix3,
    Matrix4,
    Quaternion,
    Vector3,
    type Material,
    type Object3D,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { getPropMesh, useProps } from "./models";
import { SeeThroughMeshes } from "@/game/core/render/seeThrough/SeeThroughMeshes";

/** One static prop placed in a merged group. */
export interface PropPiece {
    readonly id: string;
    readonly x: number;
    readonly z: number;
    readonly y?: number;
    /** Around Y, radians. */
    readonly rotation?: number;
    /** Uniform, or per axis (a negative axis mirrors the piece). */
    readonly scale?: number | readonly [number, number, number];
}

interface MergedGroup {
    readonly geometry: BufferGeometry;
    readonly material: Material;
    /** Where each piece's triangles are in the merged index, by piece number. */
    readonly ranges: readonly { piece: number; start: number; count: number }[];
    /** The merged index as built, to bring a hidden piece back. */
    readonly indices: Uint32Array;
}

const scratch = {
    position: new Vector3(),
    quaternion: new Quaternion(),
    euler: new Euler(),
    scale: new Vector3(),
    matrix: new Matrix4(),
    normalMatrix: new Matrix3(),
    vector: new Vector3(),
};

function pieceMatrix(piece: PropPiece, propMatrix: Matrix4): Matrix4 {
    const { position, quaternion, euler, scale, matrix } = scratch;
    position.set(piece.x, piece.y ?? 0, piece.z);
    quaternion.setFromEuler(euler.set(0, piece.rotation ?? 0, 0));
    const s = piece.scale ?? 1;
    if (typeof s === "number") scale.setScalar(s);
    else scale.set(s[0], s[1], s[2]);
    return matrix.compose(position, quaternion, scale).multiply(propMatrix);
}

/**
 * Copies a (possibly quantized, interleaved) prop geometry into plain float attributes with
 * the transform baked in, so pieces with the same material can be merged.
 */
function bakePiece(source: BufferGeometry, matrix: Matrix4): BufferGeometry {
    const position = source.getAttribute("position");
    const normal = source.getAttribute("normal");
    const uv = source.getAttribute("uv");
    const count = position.count;
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    const { vector, normalMatrix } = scratch;
    normalMatrix.getNormalMatrix(matrix);
    for (let i = 0; i < count; i++) {
        vector
            .fromBufferAttribute(position, i)
            .applyMatrix4(matrix)
            .toArray(positions, i * 3);
        if (normal) {
            vector.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize();
            vector.toArray(normals, i * 3);
        }
        if (uv) {
            uvs[i * 2] = uv.getX(i);
            uvs[i * 2 + 1] = uv.getY(i);
        }
    }
    const indices = new Uint32Array(source.index ? source.index.count : count);
    for (let i = 0; i < indices.length; i++) indices[i] = source.index ? source.index.getX(i) : i;
    // A mirrored piece would turn inside out; flip its winding back.
    if (matrix.determinant() < 0) {
        for (let i = 0; i + 2 < indices.length; i += 3) {
            const a = indices[i + 1] ?? 0;
            indices[i + 1] = indices[i + 2] ?? 0;
            indices[i + 2] = a;
        }
    }
    const baked = new BufferGeometry();
    baked.setAttribute("position", new BufferAttribute(positions, 3));
    baked.setAttribute("normal", new BufferAttribute(normals, 3));
    baked.setAttribute("uv", new BufferAttribute(uvs, 2));
    baked.setIndex(new BufferAttribute(indices, 1));
    if (!normal) baked.computeVertexNormals();
    return baked;
}

function mergePieces(nodes: Record<string, Object3D>, pieces: readonly PropPiece[]): MergedGroup[] {
    const byMaterial = new Map<Material, { parts: BufferGeometry[]; pieces: number[] }>();
    pieces.forEach((piece, index) => {
        const { geometry, material, matrix } = getPropMesh(nodes, piece.id);
        const entry = byMaterial.get(material) ?? { parts: [], pieces: [] };
        entry.parts.push(bakePiece(geometry, pieceMatrix(piece, matrix)));
        entry.pieces.push(index);
        byMaterial.set(material, entry);
    });
    const groups: MergedGroup[] = [];
    for (const [material, { parts, pieces: owners }] of byMaterial) {
        const ranges: { piece: number; start: number; count: number }[] = [];
        let start = 0;
        parts.forEach((part, i) => {
            const count = part.index?.count ?? 0;
            ranges.push({ piece: owners[i] ?? 0, start, count });
            start += count;
        });
        const geometry = mergeGeometries(parts);
        for (const part of parts) part.dispose();
        if (!geometry?.index) throw new Error("Static props could not be merged");
        geometry.computeBoundingSphere();
        const indices = Uint32Array.from(geometry.index.array);
        groups.push({ geometry, material, ranges, indices });
    }
    return groups;
}

/**
 * Draws only the pieces `shown` marks (all of them when it is left out) by blanking the others'
 * triangles in the merged index: no merging again, and the see-through ray tests, which read the
 * same index, skip them too.
 */
function showPieces(group: MergedGroup, shown: readonly boolean[] | undefined): void {
    const index = group.geometry.index;
    if (!index) return;
    const array = index.array as Uint32Array;
    for (const { piece, start, count } of group.ranges) {
        if (shown && shown[piece] === false) array.fill(0, start, start + count);
        else array.set(group.indices.subarray(start, start + count), start);
    }
    index.needsUpdate = true;
}

interface MergedPropsProps {
    readonly pieces: readonly PropPiece[];
    /**
     * Which pieces are drawn, by piece number (all when left out). Changing it is cheap; changing
     * `pieces` merges everything again.
     */
    readonly shown?: readonly boolean[];
    /** Buildings: a see-through cut opens around the player while it hides them (seeThrough.ts). */
    readonly seeThrough?: boolean;
}

/**
 * Static scenery built from many props, drawn with one mesh per material instead of one per
 * prop. Measured: the cabin alone was 21 meshes (42 draw calls with shadows).
 */
export function MergedProps({ pieces, shown, seeThrough = false }: MergedPropsProps) {
    const { nodes } = useProps();
    const groups = useMemo(() => mergePieces(nodes, pieces), [nodes, pieces]);
    useLayoutEffect(() => {
        if (!shown) return;
        for (const group of groups) showPieces(group, shown);
    }, [groups, shown]);
    useEffect(
        () => () => {
            for (const group of groups) group.geometry.dispose();
        },
        [groups],
    );
    if (seeThrough) return <SeeThroughMeshes parts={groups} />;
    return (
        <group>
            {groups.map((group, i) => (
                <mesh
                    key={i}
                    geometry={group.geometry}
                    material={group.material}
                    castShadow
                    receiveShadow
                />
            ))}
        </group>
    );
}
