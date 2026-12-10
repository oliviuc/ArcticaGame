"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { DoubleSide, type Group, type Mesh } from "three";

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
}

const SEGMENTS = 48;
const FADED_OPACITY = 0.35;

/**
 * A loading ring on the ground around a spot (like the fishing hole's ice ring, but readable
 * on snow): faded when idle, filling clockwise as the work there progresses.
 */
export function ProgressRing({ x, z, inner, outer, color, progress }: ProgressRingProps) {
    const group = useRef<Group>(null);
    const fill = useRef<Mesh>(null);
    useFrame(() => {
        const g = group.current;
        const f = fill.current;
        if (!g || !f) return;
        const value = progress();
        g.visible = value !== null;
        if (value === null) return;
        const segments = Math.round(Math.min(Math.max(value, 0), 1) * SEGMENTS);
        f.visible = segments > 0;
        f.geometry.setDrawRange(0, segments * 6); // two triangles per segment
    });
    return (
        <group ref={group} position={[x, 0.04, z]} visible={false}>
            <mesh rotation-x={-Math.PI / 2} renderOrder={3}>
                <ringGeometry args={[inner, outer, SEGMENTS]} />
                <meshBasicMaterial
                    color={color}
                    transparent
                    opacity={FADED_OPACITY}
                    depthWrite={false}
                    toneMapped={false}
                />
            </mesh>
            {/* Laid face-down (+PI/2) so increasing angles run clockwise on screen. */}
            <mesh ref={fill} position-y={0.005} rotation-x={Math.PI / 2} renderOrder={4}>
                <ringGeometry args={[inner, outer, SEGMENTS, 1, -Math.PI / 2, Math.PI * 2]} />
                <meshBasicMaterial
                    color={color}
                    side={DoubleSide}
                    transparent
                    depthWrite={false}
                    toneMapped={false}
                />
            </mesh>
        </group>
    );
}
