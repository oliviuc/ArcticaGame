"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Euler, Matrix4, Quaternion, Vector3, type InstancedMesh } from "three";
import type { ResourceId } from "@/game/content/resources";
import { getPropMesh, useProps } from "@/game/core/render/models";
import { RESOURCE_VISUALS, type StackLayout } from "./resourceVisuals";

interface ResourceStackProps {
    readonly resource: ResourceId;
    /** Most units ever shown. */
    readonly capacity: number;
    /** Polled every frame. */
    readonly count: () => number;
    readonly layout: StackLayout;
}

const POP_SECONDS = 0.16;

/**
 * Physically shows a quantity as stacked models (one draw call). The newest unit pops in.
 */
export function ResourceStack({ resource, capacity, count, layout }: ResourceStackProps) {
    const visual = RESOURCE_VISUALS[resource];
    const { nodes } = useProps();
    const { geometry, material, matrix: propMatrix } = getPropMesh(nodes, visual.prop);
    const ref = useRef<InstancedMesh>(null);
    const shown = useRef(-1);
    const popAge = useRef(POP_SECONDS);

    const scratch = useMemo(
        () => ({
            matrix: new Matrix4(),
            position: new Vector3(),
            scale: new Vector3(),
            rotation: new Quaternion().setFromEuler(
                new Euler(visual.flat[0], visual.flat[1] + (layout.yaw ?? 0), visual.flat[2]),
            ),
        }),
        [visual, layout.yaw],
    );

    function placeUnit(mesh: InstancedMesh, index: number, scale: number): void {
        const perLayer = layout.columns * layout.rows;
        const layer = Math.floor(index / perLayer);
        const within = index % perLayer;
        const column = within % layout.columns;
        const row = Math.floor(within / layout.columns);
        scratch.position.set(
            layout.origin[0] + (column - (layout.columns - 1) / 2) * layout.spacingX,
            layout.origin[1] + layer * visual.thickness,
            layout.origin[2] + (row - (layout.rows - 1) / 2) * layout.spacingZ,
        );
        scratch.scale.setScalar(scale);
        scratch.matrix.compose(scratch.position, scratch.rotation, scratch.scale);
        mesh.setMatrixAt(index, scratch.matrix.multiply(propMatrix));
    }

    useFrame((_, delta) => {
        const mesh = ref.current;
        if (!mesh) return;
        const next = Math.min(Math.max(count(), 0), capacity);
        if (next !== shown.current) {
            if (next > shown.current && shown.current >= 0) popAge.current = 0;
            for (let i = 0; i < next; i++) placeUnit(mesh, i, 1);
            mesh.count = next;
            shown.current = next;
            mesh.instanceMatrix.needsUpdate = true;
        }
        if (popAge.current < POP_SECONDS && next > 0) {
            popAge.current += delta;
            const t = Math.min(popAge.current / POP_SECONDS, 1);
            placeUnit(mesh, next - 1, 0.4 + 0.6 * t + Math.sin(t * Math.PI) * 0.25);
            mesh.instanceMatrix.needsUpdate = true;
        }
    });

    return (
        <instancedMesh
            ref={ref}
            args={[geometry, material, capacity]}
            castShadow
            frustumCulled={false}
        />
    );
}
