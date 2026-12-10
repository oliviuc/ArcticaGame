"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Matrix4, type Group } from "three";
import {
    createSeeThroughBuilding,
    getSeeThroughDepthMaterial,
    SEE_THROUGH_RENDER_ORDER,
    updateSeeThrough,
    type SeeThroughPart,
} from "./seeThrough";

interface SeeThroughMeshesProps {
    /** One building's meshes (local to this component's position). */
    readonly parts: readonly SeeThroughPart[];
}

/**
 * A building's meshes, with a cut opening around the player while the building hides them
 * (seeThrough.ts). The depth pass only draws while the cut is open.
 */
export function SeeThroughMeshes({ parts }: SeeThroughMeshesProps) {
    const group = useRef<Group>(null);
    const depthPass = useRef<Group>(null);
    const building = useMemo(() => createSeeThroughBuilding(parts), [parts]);
    const toLocal = useMemo(() => new Matrix4(), []);
    useEffect(() => () => building.dispose(), [building]);

    useFrame(({ camera }, delta) => {
        const root = group.current;
        if (!root) return;
        toLocal.copy(root.matrixWorld).invert();
        const open = updateSeeThrough(building, toLocal, camera.position, delta);
        if (depthPass.current) depthPass.current.visible = open;
    });

    return (
        <group ref={group}>
            <group ref={depthPass} visible={false}>
                {building.parts.map((part, i) => (
                    <mesh
                        key={i}
                        geometry={part.geometry}
                        material={getSeeThroughDepthMaterial()}
                        renderOrder={SEE_THROUGH_RENDER_ORDER.depth}
                    />
                ))}
            </group>
            {building.parts.map((part, i) => (
                <mesh
                    key={i}
                    geometry={part.geometry}
                    material={part.material}
                    renderOrder={SEE_THROUGH_RENDER_ORDER.building}
                    castShadow
                    receiveShadow
                />
            ))}
        </group>
    );
}
