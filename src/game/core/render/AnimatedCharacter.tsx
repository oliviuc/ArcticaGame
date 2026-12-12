"use client";

import { useAnimations } from "@react-three/drei";
import { createPortal, useFrame } from "@react-three/fiber";
import { useMemo, useRef, type ReactNode } from "react";
import { Vector3, type AnimationAction, type Group, type Object3D } from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { useCharacterGltf, type CharacterAnimation, type CharacterModelId } from "./models";

/** Filled in every frame by the owner of the character. */
export interface CharacterPose {
    x: number;
    /** Height above the ground (seated on a chair); eased towards, so they hop up and down. */
    y: number;
    z: number;
    heading: number;
    visible: boolean;
    animation: CharacterAnimation;
    /** Shows what the character holds in its right hand (`rightHand`). */
    holding: boolean;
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
    /**
     * Where in an animation (0..1) it starts, so a beat inside it (the axe striking) lands when
     * the simulation's loop comes round rather than at its start.
     */
    loopStart?: Readonly<Partial<Record<CharacterAnimation, number>>>;
    /** Held in the right fist (in metres, grip at the origin) while the pose says `holding`. */
    rightHand?: ReactNode;
}

const FADE_SECONDS = 0.18;

/** Fades `action` in from `start` (0..1 of its clip) at `timeScale`. */
function fadeInFrom(action: AnimationAction, timeScale: number, start: number): void {
    action.reset().setEffectiveTimeScale(timeScale).fadeIn(FADE_SECONDS).play();
    action.time = start * action.getClip().duration;
}

/** The rig's right arm bone, and where its fist is along it (bone units, before the model's scale). */
const RIGHT_ARM = { bone: "arm-right", fist: [-0.25, 0, 0.02] } as const;

/** The right arm bone of a character copy, with the scale that undoes the model's own. */
function findRightArm(root: Object3D): { bone: Object3D; unscale: number } | null {
    const bone = root.getObjectByName(RIGHT_ARM.bone);
    if (!bone) return null;
    root.updateMatrixWorld(true);
    const scale = bone.getWorldScale(new Vector3()).x;
    return { bone, unscale: scale > 0 ? 1 / scale : 1 };
}

/** How fast a character's height follows its pose (1/s): a quick hop onto a seat. */
const LIFT_RATE = 14;

function easeTowards(from: number, to: number, delta: number): number {
    return from + (to - from) * Math.min(1, delta * LIFT_RATE);
}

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
    loopStart,
    rightHand,
}: AnimatedCharacterProps) {
    const gltf = useCharacterGltf(model);
    const scene = useMemo(() => {
        const copy = cloneSkinned(gltf.scene);
        setCastShadow(copy, castShadow);
        return copy;
    }, [gltf.scene, castShadow]);
    const rightArm = useMemo(() => (rightHand ? findRightArm(scene) : null), [scene, rightHand]);
    const hand = useRef<Group>(null);
    const group = useRef<Group>(null);
    const { actions } = useAnimations(gltf.animations, group);
    const current = useRef<AnimationAction | null>(null);
    const currentName = useRef<CharacterAnimation | null>(null);
    const state = useRef<CharacterPose>({
        x: 0,
        y: 0,
        z: 0,
        heading: 0,
        visible: true,
        animation: "idle",
        holding: false,
    });

    useFrame((_, delta) => {
        const g = group.current;
        if (!g) return;
        const p = state.current;
        pose(p);
        g.visible = p.visible;
        if (!p.visible) return;
        g.position.set(p.x, easeTowards(g.position.y, p.y, delta), p.z);
        g.rotation.y = p.heading;
        if (hand.current) hand.current.visible = p.holding;
        if (p.animation === currentName.current) return;
        const next = actions[p.animation];
        if (!next) return;
        const seconds = loopSeconds?.[p.animation];
        const timeScale = seconds ? next.getClip().duration / seconds : 1;
        fadeInFrom(next, timeScale, loopStart?.[p.animation] ?? 0);
        current.current?.fadeOut(FADE_SECONDS);
        current.current = next;
        currentName.current = p.animation;
    });

    return (
        <group ref={group}>
            <primitive object={scene} />
            {rightArm &&
                createPortal(
                    <group
                        ref={hand}
                        position={RIGHT_ARM.fist}
                        scale={rightArm.unscale}
                        visible={false}
                    >
                        {rightHand}
                    </group>,
                    rightArm.bone,
                )}
            {children}
        </group>
    );
}
