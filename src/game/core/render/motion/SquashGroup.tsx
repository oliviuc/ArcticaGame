"use client";

import { useFrame } from "@react-three/fiber";
import { useRef, useState, type ReactNode } from "react";
import type { Group } from "three";
import { applySquash, createSquashMove, type SquashMove } from "./squash";

interface SquashGroupProps {
    /** Where the children stand: they are laid out around this point, on the ground. */
    readonly x: number;
    readonly z: number;
    /** Called every frame: write how big the children are and where they show (`out`). */
    readonly move: (out: SquashMove) => void;
    readonly children: ReactNode;
}

/**
 * Children that squash into the ground and spring up out of it about their own spot, as `move`
 * says each frame (the map growing moves things this way).
 */
export function SquashGroup({ x, z, move, children }: SquashGroupProps) {
    const group = useRef<Group>(null);
    const [state] = useState(createSquashMove);
    useFrame(() => {
        if (!group.current) return;
        move(state);
        applySquash(group.current, state.size, state.offsetX, state.offsetZ);
    });
    return (
        <group position={[x, 0, z]}>
            <group ref={group}>{children}</group>
        </group>
    );
}
