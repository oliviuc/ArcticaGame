"use client";

import { Clone } from "@react-three/drei";
import type { ThreeElements } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import { Object3D, type InstancedMesh, type Matrix4 } from "three";
import { getPropMesh, getPropNode, useProps } from "./models";

type GroupProps = ThreeElements["group"];

interface PropProps extends Omit<GroupProps, "id"> {
    /** Node name in props.glb. */
    readonly id: string;
    readonly shadows?: boolean;
}

/** One static model from props.glb. Geometry and materials are shared, never copied. */
export function Prop({ id, shadows = true, ...group }: PropProps) {
    const { nodes } = useProps();
    return (
        <group {...group}>
            <Clone object={getPropNode(nodes, id)} castShadow={shadows} receiveShadow />
        </group>
    );
}

export interface PropPlacement {
    readonly x: number;
    readonly z: number;
    readonly y?: number;
    readonly rotation?: number;
    readonly scale?: number;
}

interface PropInstancesProps {
    readonly id: string;
    readonly placements: readonly PropPlacement[];
    readonly shadows?: boolean;
}

function placeInstances(
    mesh: InstancedMesh,
    placements: readonly PropPlacement[],
    propMatrix: Matrix4,
): void {
    const dummy = new Object3D();
    placements.forEach((p, i) => {
        dummy.position.set(p.x, p.y ?? 0, p.z);
        dummy.rotation.set(0, p.rotation ?? 0, 0);
        dummy.scale.setScalar(p.scale ?? 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix.multiply(propMatrix));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
}

/** Many copies of one prop in a single draw call. Placements are static. */
export function PropInstances({ id, placements, shadows = true }: PropInstancesProps) {
    const { nodes } = useProps();
    const { geometry, material, matrix } = getPropMesh(nodes, id);
    const ref = useRef<InstancedMesh>(null);

    useLayoutEffect(() => {
        if (ref.current) placeInstances(ref.current, placements, matrix);
    }, [placements, matrix]);

    return (
        <instancedMesh
            ref={ref}
            args={[geometry, material, placements.length]}
            castShadow={shadows}
            receiveShadow
        />
    );
}
