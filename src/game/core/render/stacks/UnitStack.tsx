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

/** How units are arranged in a stack, relative to its parent. */
export interface StackLayout {
    readonly columns: number;
    readonly rows: number;
    readonly spacingX: number;
    readonly spacingZ: number;
    /** Centre of the bottom layer. */
    readonly origin: readonly [number, number, number];
    /** Extra rotation around Y applied to each unit. */
    readonly yaw?: number;
    /** Up to this much (radians) of fixed per-unit yaw variation, for a hand-stacked look. */
    readonly yawJitter?: number;
    /**
     * Shift alternate layers a quarter of the spacing either way along this axis (the one across
     * the logs), so round units settle into the gaps of the layer below like a real woodpile.
     */
    readonly stagger?: "x" | "z";
}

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
    /** Size of one unit relative to its model; 1 when omitted. */
    readonly scale?: number;
}

interface UnitStackProps {
    readonly unit: StackUnit;
    /** Most units ever shown. */
    readonly capacity: number;
    /** Polled every frame; only a change re-places the units. */
    readonly count: () => number;
    readonly layout: StackLayout;
    readonly castShadow?: boolean;
    readonly renderOrder?: number;
}

const POP_SECONDS = 0.16;
/** The newest unit swells past its size as it pops in: room for that in the stack's bounds. */
const POP_MARGIN = 1.3;

/** Deterministic -1..1 per index, so a stack looks hand-placed but never shuffles. */
function wobble(index: number): number {
    return ((index * 7919) % 13) / 6 - 1;
}

function placeUnit(
    mesh: InstancedMesh,
    index: number,
    scale: number,
    unit: StackUnit,
    layout: StackLayout,
    scratch: TransformScratch,
): void {
    const perLayer = layout.columns * layout.rows;
    const layer = Math.floor(index / perLayer);
    const within = index % perLayer;
    const column = within % layout.columns;
    const row = Math.floor(within / layout.columns);
    const shift = layout.stagger ? (layer % 2 === 0 ? -0.25 : 0.25) : 0;
    const shiftX = layout.stagger === "x" ? shift : 0;
    const shiftZ = layout.stagger === "z" ? shift : 0;
    scratch.position.set(
        layout.origin[0] + (column - (layout.columns - 1) / 2 + shiftX) * layout.spacingX,
        layout.origin[1] + layer * unit.thickness,
        layout.origin[2] + (row - (layout.rows - 1) / 2 + shiftZ) * layout.spacingZ,
    );
    const yaw = (layout.yaw ?? 0) + wobble(index) * (layout.yawJitter ?? 0);
    scratch.euler.set(unit.flat[0], unit.flat[1] + yaw, unit.flat[2]);
    scratch.quaternion.setFromEuler(scratch.euler);
    scratch.scale.setScalar(scale * (unit.scale ?? 1));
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
    count,
    layout,
    castShadow = true,
    renderOrder = 0,
}: UnitStackProps) {
    const ref = useRef<InstancedMesh>(null);
    const shown = useRef(-1);
    const popAge = useRef(POP_SECONDS);
    const scratch = useMemo(() => createTransformScratch(), []);

    useFrame((_, delta) => {
        const mesh = ref.current;
        if (!mesh) return;
        const next = Math.min(Math.max(count(), 0), capacity);
        if (next !== shown.current) {
            if (next > shown.current && shown.current >= 0) popAge.current = 0;
            for (let i = 0; i < next; i++) placeUnit(mesh, i, 1, unit, layout, scratch);
            shown.current = next;
            showInstances(mesh, next);
            boundInstances(mesh, POP_MARGIN);
        }
        if (popAge.current < POP_SECONDS && next > 0) {
            popAge.current += delta;
            const t = Math.min(popAge.current / POP_SECONDS, 1);
            const scale = 0.4 + 0.6 * t + Math.sin(t * Math.PI) * 0.25;
            placeUnit(mesh, next - 1, scale, unit, layout, scratch);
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
