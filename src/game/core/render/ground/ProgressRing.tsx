"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { DoubleSide, type Group, type Mesh } from "three";
import { DECK_MARKER, GROUND_MARKER } from "./groundMarkers";

/** Segments in every progress ring; the fill is drawn one whole segment at a time. */
export const RING_SEGMENTS = 48;
const FADED_OPACITY = 0.35;

/**
 * The geometry of a ring that fills clockwise from the top. Put it on a mesh laid face-down
 * (`rotation-x={Math.PI / 2}`) so increasing angles run clockwise on screen, then drive it
 * with `setRingFill`.
 */
export function RingFillGeometry({ inner, outer }: { inner: number; outer: number }) {
    return <ringGeometry args={[inner, outer, RING_SEGMENTS, 1, -Math.PI / 2, Math.PI * 2]} />;
}

/** Shows the first `progress` (0..1) of a `RingFillGeometry`; hides the mesh at 0. */
export function setRingFill(mesh: Mesh, progress: number): void {
    const segments = Math.round(Math.min(Math.max(progress, 0), 1) * RING_SEGMENTS);
    mesh.visible = segments > 0;
    mesh.geometry.setDrawRange(0, segments * 6); // two triangles per segment
}

interface ProgressRingProps {
    readonly x: number;
    readonly z: number;
    readonly inner: number;
    readonly outer: number;
    readonly color: string;
    /**
     * Polled every frame: null hides the ring, otherwise it is shown faded and a solid copy
     * fills it clockwise from the top up to this 0..1 progress.
     */
    readonly progress: () => number | null;
    /** It lies on a building's plank floor rather than the snow. */
    readonly onDeck?: boolean;
}

/**
 * A loading ring on the ground around a spot (like the fishing hole's ice ring, but readable
 * on snow): faded when idle, filling clockwise as the work there progresses.
 */
export function ProgressRing({
    x,
    z,
    inner,
    outer,
    color,
    progress,
    onDeck = false,
}: ProgressRingProps) {
    const group = useRef<Group>(null);
    const fill = useRef<Mesh>(null);
    useFrame(() => {
        const g = group.current;
        const f = fill.current;
        if (!g || !f) return;
        const value = progress();
        g.visible = value !== null;
        if (value !== null) setRingFill(f, value);
    });
    const { height, renderOrder } = onDeck ? DECK_MARKER : GROUND_MARKER;
    return (
        <group ref={group} position={[x, height.ring, z]} visible={false}>
            <mesh rotation-x={-Math.PI / 2} renderOrder={renderOrder.ringBase}>
                <ringGeometry args={[inner, outer, RING_SEGMENTS]} />
                <meshBasicMaterial
                    color={color}
                    transparent
                    opacity={FADED_OPACITY}
                    depthWrite={false}
                    toneMapped={false}
                />
            </mesh>
            <mesh
                ref={fill}
                position-y={0.005}
                rotation-x={Math.PI / 2}
                renderOrder={renderOrder.ringFill}
            >
                <RingFillGeometry inner={inner} outer={outer} />
                <meshBasicMaterial
                    color={color}
                    side={DoubleSide}
                    forceSinglePass
                    transparent
                    depthWrite={false}
                    toneMapped={false}
                />
            </mesh>
        </group>
    );
}
