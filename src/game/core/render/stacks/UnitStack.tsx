"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { BufferGeometry, InstancedMesh, Material, Matrix4 } from "three";
import { boundInstances, showInstances } from "@/game/core/render/instancing/instances";
import { SHADOW_MATERIALS } from "@/game/core/render/instancing/shadowMaterials";
import {
    createTransformScratch,
    type TransformScratch,
} from "@/game/core/render/instancing/transformScratch";
import { displayedUnits, stackPosition, type StackLayout } from "./stackLayout";
export type { StackLayout } from "./stackLayout";

/** One kind of stackable unit (a fish, a cash bundle...). */
export interface StackUnit {
    readonly geometry: BufferGeometry;
    readonly material: Material;
    /** Multiplied in after placement (a prop's own transform, see `getPropMesh`). */
    readonly matrix?: Matrix4;
    /** Rotation (radians, XYZ) that lays one unit flat. */
    readonly flat: readonly [number, number, number];
    /** Height of one flat unit (already multiplied by `scale`). */
    readonly thickness: number;
    /** The fish model is centred on its middle, the other models on their base. */
    readonly centered?: boolean;
    /** Size of one unit relative to its model; 1 when omitted. */
    readonly scale?: number;
}

interface UnitStackProps {
    readonly unit: StackUnit;
    /** Most units ever shown. */
    readonly capacity: number;
    readonly fullAt?: number | undefined;
    /** Polled every frame; only a change re-places the units. */
    readonly count: () => number;
    readonly layout: StackLayout;
    readonly castShadow?: boolean;
    readonly renderOrder?: number;
}

const POP_SECONDS = 0.26;
/** The newest unit swells past its size as it pops in: room for that in the stack's bounds. */
const POP_MARGIN = 1.3;

function placeUnit(
    mesh: InstancedMesh,
    index: number,
    pop: number,
    unit: StackUnit,
    layout: StackLayout,
    scratch: TransformScratch,
): void {
    const yaw = stackPosition(scratch.position, layout, index, unit.thickness);
    if (unit.centered) scratch.position.y += unit.thickness / 2;
    scratch.euler.set(unit.flat[0], unit.flat[1] + yaw, unit.flat[2]);
    scratch.quaternion.setFromEuler(scratch.euler);
    const size = unit.scale ?? 1;
    scratch.scale.set(size * (1 + pop * 0.19), size * (1 - pop * 0.32), size * (1 + pop * 0.19));
    scratch.position.y += Math.max(0, -pop) * 0.18;
    scratch.matrix.compose(scratch.position, scratch.quaternion, scratch.scale);
    if (unit.matrix) scratch.matrix.multiply(unit.matrix);
    mesh.setMatrixAt(index, scratch.matrix);
}

/**
 * Physically shows a quantity as stacked units in one draw call. The newest unit pops in;
 * removed units vanish from the top. Matrices are only rewritten when the count changes.
 */
export function UnitStack({
    unit,
    capacity,
    fullAt = capacity,
    count,
    layout,
    castShadow = true,
    renderOrder = 0,
}: UnitStackProps) {
    const ref = useRef<InstancedMesh>(null);
    const shown = useRef(-1);
    const stock = useRef(-1);
    const popAge = useRef(POP_SECONDS);
    const scratch = useMemo(() => createTransformScratch(), []);

    useFrame((_, delta) => {
        const mesh = ref.current;
        if (!mesh) return;
        const amount = Math.max(count(), 0);
        const next = displayedUnits(amount, capacity, fullAt);
        if (amount !== stock.current) {
            // Even when a tall pile represents several units per model, every delivery lands.
            popAge.current = amount > stock.current && stock.current >= 0 ? 0 : POP_SECONDS;
            stock.current = amount;
            if (next === shown.current && next > 0 && popAge.current === POP_SECONDS) {
                placeUnit(mesh, next - 1, 0, unit, layout, scratch);
                mesh.instanceMatrix.needsUpdate = true;
            }
        }
        if (next !== shown.current) {
            for (let i = 0; i < next; i++) placeUnit(mesh, i, 0, unit, layout, scratch);
            shown.current = next;
            showInstances(mesh, next);
            boundInstances(mesh, POP_MARGIN);
        }
        if (popAge.current < POP_SECONDS && next > 0) {
            popAge.current += delta;
            const t = Math.min(popAge.current / POP_SECONDS, 1);
            const pop = Math.cos(t * Math.PI * 2.7) * (1 - t) ** 2;
            placeUnit(mesh, next - 1, pop, unit, layout, scratch);
            mesh.instanceMatrix.needsUpdate = true;
        }
    });

    return (
        <instancedMesh
            ref={ref}
            args={[unit.geometry, unit.material, capacity]}
            castShadow={castShadow}
            customDepthMaterial={SHADOW_MATERIALS.instanced}
            renderOrder={renderOrder}
            // Until the first frame places and bounds the units.
            frustumCulled={false}
        />
    );
}
