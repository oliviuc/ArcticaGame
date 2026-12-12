"use client";

import { createPortal, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import {
    AnimationClip,
    AnimationMixer,
    Vector3,
    type AnimationAction,
    type Group,
    type Object3D,
    type SkinnedMesh,
} from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { skipMatricesWhileHidden } from "./hiddenSubtree";
import { squashScale } from "@/game/core/render/motion/squash";
import { SHADOW_MATERIALS } from "@/game/core/render/instancing/shadowMaterials";
import {
    useCharacterGltf,
    type CharacterAnimation,
    type CharacterModelId,
} from "@/game/core/render/models/models";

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
    /**
     * 1 as built; below it the character squashes into the ground about its feet, gone at 0
     * (`applySquash`: the map growing moves the market's people this way). Reset to 1 before
     * every `pose` call, so only an owner that squashes sets it.
     */
    size: number;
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
        if (isSkinnedMesh(object)) object.customDepthMaterial = SHADOW_MATERIALS.skinned;
    });
}

function isSkinnedMesh(object: Object3D): object is SkinnedMesh {
    return (object as Partial<SkinnedMesh>).isSkinnedMesh === true;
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
    const mixer = useMemo(() => new AnimationMixer(scene), [scene]);
    useEffect(
        () => () => {
            mixer.stopAllAction();
            mixer.uncacheRoot(scene);
        },
        [mixer, scene],
    );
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
        size: 1,
    });

    /** Fades from the animation playing to `name`; false if the rig has no such clip. */
    const play = (name: CharacterAnimation): boolean => {
        const clip = AnimationClip.findByName(gltf.animations, name);
        if (!clip) return false;
        const next = mixer.clipAction(clip);
        const seconds = loopSeconds?.[name];
        fadeInFrom(next, seconds ? clip.duration / seconds : 1, loopStart?.[name] ?? 0);
        current.current?.fadeOut(FADE_SECONDS);
        current.current = next;
        currentName.current = name;
        return true;
    };

    useFrame((_, delta) => {
        const g = group.current;
        if (!g) return;
        const p = state.current;
        p.size = 1;
        pose(p);
        if (!p.visible) {
            // A hidden character (a free pool slot) animates nothing until it is shown again.
            if (g.visible) {
                g.visible = false;
                mixer.stopAllAction();
                current.current = null;
                currentName.current = null;
            }
            return;
        }
        g.visible = true;
        g.position.set(p.x, easeTowards(g.position.y, p.y, delta), p.z);
        g.rotation.y = p.heading;
        squashScale(g, p.size);
        if (hand.current) hand.current.visible = p.holding;
        if (p.animation !== currentName.current) play(p.animation);
        mixer.update(delta);
    });

    const bind = (object: Group | null) => {
        group.current = object;
        if (object) skipMatricesWhileHidden(object);
    };

    return (
        <group ref={bind}>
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
