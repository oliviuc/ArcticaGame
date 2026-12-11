"use client";

import { useAnimations } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type ReactNode } from "react";
import type { AnimationAction, Group, Object3D } from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { useCharacterGltf, type CharacterAnimation, type CharacterModelId } from "./models";

/** Filled in every frame by the owner of the character. */
export interface CharacterPose {
    x: number;
    z: number;
    heading: number;
    visible: boolean;
    animation: CharacterAnimation;
}

interface AnimatedCharacterProps {
    model: CharacterModelId;
    /** Called every frame; write the current pose into `out` (no allocations). */
    pose: (out: CharacterPose) => void;
    /** Attached to the character (fish stack on the back, labels...). */
    children?: ReactNode;
    /** Real shadow-map shadows (2 extra draw calls). Crowds use a blob shadow instead. */
    castShadow?: boolean;
    /** Seconds one loop of an animation takes, where it must keep time with the simulation. */
    loopSeconds?: Readonly<Partial<Record<CharacterAnimation, number>>>;
}

const FADE_SECONDS = 0.18;

function setCastShadow(root: Object3D, castShadow: boolean): void {
    root.traverse((object) => {
        object.castShadow = castShadow;
    });
}

/**
 * A rigged character that follows a simulated entity. Geometry and materials are shared
 * between clones; only the skeleton is copied.
 */
export function AnimatedCharacter({
    model,
    pose,
    children,
    castShadow = true,
    loopSeconds,
}: AnimatedCharacterProps) {
    const gltf = useCharacterGltf(model);
    const scene = useMemo(() => {
        const copy = cloneSkinned(gltf.scene);
        setCastShadow(copy, castShadow);
        return copy;
    }, [gltf.scene, castShadow]);
    const group = useRef<Group>(null);
    const { actions } = useAnimations(gltf.animations, group);
    const current = useRef<AnimationAction | null>(null);
    const currentName = useRef<CharacterAnimation | null>(null);
    const state = useRef<CharacterPose>({
        x: 0,
        z: 0,
        heading: 0,
        visible: true,
        animation: "idle",
    });

    useFrame(() => {
        const g = group.current;
        if (!g) return;
        const p = state.current;
        pose(p);
        g.visible = p.visible;
        if (!p.visible) return;
        g.position.set(p.x, 0, p.z);
        g.rotation.y = p.heading;
        if (p.animation === currentName.current) return;
        const next = actions[p.animation];
        if (!next) return;
        const seconds = loopSeconds?.[p.animation];
        const timeScale = seconds ? next.getClip().duration / seconds : 1;
        next.reset().setEffectiveTimeScale(timeScale).fadeIn(FADE_SECONDS).play();
        current.current?.fadeOut(FADE_SECONDS);
        current.current = next;
        currentName.current = p.animation;
    });

    return (
        <group ref={group}>
            <primitive object={scene} />
            {children}
        </group>
    );
}
