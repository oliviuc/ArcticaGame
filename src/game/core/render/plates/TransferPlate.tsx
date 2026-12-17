"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, SRGBColorSpace, type Mesh, type MeshBasicMaterial } from "three";
import type { ResourceId } from "@/game/content/resources";
import { GROUND_MARKER } from "@/game/core/render/ground/groundMarkers";
import { PLATE_PIXELS_PER_METRE } from "./payPlateCanvas";
import { drawTransferPlate, type PlateSide, type TransferDirection } from "./transferPlateCanvas";

interface TransferPlateProps {
    readonly x: number;
    readonly z: number;
    /** Side of the square plate in metres. */
    readonly size: number;
    readonly direction: TransferDirection;
    /** Where the building it fills or empties stands; the storage is west of its plates. */
    readonly buildingSide?: PlateSide;
    readonly color: string;
    /** The good it hands out, shown in a corner badge where plates hand out different goods. */
    readonly badge?: ResourceId | null;
    /** A second good the plate takes (the cannery's fish), in the other corner. */
    readonly secondBadge?: ResourceId | null;
    /** Polled every frame: the player stands on it. */
    readonly isActive: () => boolean;
}

/**
 * The place to stand to hand goods over: a see-through slab with white corner marks, in the
 * pay plates' look, showing an arrow (towards the building: put in, away from it: take out). It pulses and
 * lights up in its colour while the player stands on it. Drawn into a canvas texture,
 * redrawn only when that changes.
 */
export function TransferPlate({
    x,
    z,
    size,
    direction,
    buildingSide = "west",
    color,
    badge = null,
    secondBadge = null,
    isActive,
}: TransferPlateProps) {
    const mesh = useRef<Mesh>(null);
    const material = useRef<MeshBasicMaterial>(null);
    const drawn = useRef<{ active: boolean; badge: ResourceId | null } | null>(null);
    const { texture, ctx } = useMemo(() => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = Math.round(size * PLATE_PIXELS_PER_METRE);
        const map = new CanvasTexture(canvas);
        map.colorSpace = SRGBColorSpace;
        map.anisotropy = 4;
        return { texture: map, ctx: canvas.getContext("2d") };
    }, [size]);
    useEffect(() => () => texture.dispose(), [texture]);

    useFrame(({ clock }) => {
        const m = mesh.current;
        if (!m || !ctx) return;
        const active = isActive();
        if (active !== drawn.current?.active || badge !== drawn.current.badge) {
            drawn.current = { active, badge };
            drawTransferPlate(ctx, direction, buildingSide, color, active, badge, secondBadge);
            const map = material.current?.map;
            if (map) map.needsUpdate = true;
        }
        const pulse = active ? 1 + Math.sin(clock.elapsedTime * 6) * 0.04 : 1;
        m.scale.set(pulse, pulse, 1);
    });

    return (
        <mesh
            ref={mesh}
            position={[x, GROUND_MARKER.height.plate, z]}
            rotation-x={-Math.PI / 2}
            renderOrder={GROUND_MARKER.renderOrder.plate}
        >
            <planeGeometry args={[size, size]} />
            <meshBasicMaterial
                ref={material}
                map={texture}
                transparent
                depthWrite={false}
                toneMapped={false}
            />
        </mesh>
    );
}
