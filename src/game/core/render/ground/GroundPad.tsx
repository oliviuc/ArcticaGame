"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group, MeshBasicMaterial } from "three";
import { DECK_MARKER, GROUND_MARKER } from "./groundMarkers";

interface GroundPadProps {
    readonly x: number;
    readonly z: number;
    readonly radius: number;
    readonly color: string;
    /** Polled every frame: brighten and pulse (player on it, affordable...). */
    readonly isActive?: () => boolean;
    /** Polled every frame. */
    readonly isVisible?: () => boolean;
    /** It lies on a building's plank floor rather than the snow. */
    readonly onDeck?: boolean;
}

const BASE_OPACITY = 0.22;
const ACTIVE_OPACITY = 0.5;

/** Flat marker on the ground showing where to stand for an interaction. */
export function GroundPad({
    x,
    z,
    radius,
    color,
    isActive,
    isVisible,
    onDeck = false,
}: GroundPadProps) {
    const { height, renderOrder } = onDeck ? DECK_MARKER : GROUND_MARKER;
    const group = useRef<Group>(null);
    const fill = useRef<MeshBasicMaterial>(null);

    useFrame(({ clock }) => {
        const g = group.current;
        if (!g) return;
        g.visible = isVisible ? isVisible() : true;
        if (!g.visible) return;
        const active = isActive ? isActive() : false;
        const pulse = active ? 1 + Math.sin(clock.elapsedTime * 6) * 0.04 : 1;
        g.scale.set(pulse, 1, pulse);
        if (fill.current) fill.current.opacity = active ? ACTIVE_OPACITY : BASE_OPACITY;
    });

    return (
        <group ref={group} position={[x, height.pad, z]}>
            <mesh rotation-x={-Math.PI / 2} renderOrder={renderOrder.padFill}>
                <circleGeometry args={[radius, 40]} />
                <meshBasicMaterial
                    ref={fill}
                    color={color}
                    transparent
                    opacity={BASE_OPACITY}
                    depthWrite={false}
                    toneMapped={false}
                />
            </mesh>
            <mesh rotation-x={-Math.PI / 2} renderOrder={renderOrder.padEdge}>
                <ringGeometry args={[radius - 0.1, radius, 48]} />
                <meshBasicMaterial
                    color={color}
                    transparent
                    opacity={0.95}
                    depthWrite={false}
                    toneMapped={false}
                />
            </mesh>
        </group>
    );
}
