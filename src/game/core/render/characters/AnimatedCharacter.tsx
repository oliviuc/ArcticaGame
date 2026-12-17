"use client";

import { createPortal, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import {
    AnimationClip,
    AnimationMixer,
    type AnimationAction,
    type Group,
    type Object3D,
    type SkinnedMesh,
} from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { createViewCuller } from "@/game/core/render/instancing/viewCulling";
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
    /** Takes `y` as it is, without easing (a drop from the sky). Reset before every `pose`. */
    snapY: boolean;
    z: number;
    heading: number;
    visible: boolean;
    animation: CharacterAnimation;
    /**
     * 1 as built; below it the character squashes into the ground about its feet, gone at 0
     * (`applySquash`: the map growing moves the market's people this way). Reset to 1 before
     * every `pose` call, so only an owner that squashes sets it.
     */
    size: number;
    /**
     * Stretched tall (above 1) or squashed flat (below 1), keeping their volume: the drop from
     * the sky and its landing. Reset to 1 before every `pose` call, like `size`.
     */
    stretch: number;
}

interface AnimatedCharacterProps {
    model: CharacterModelId;
    /** Called every frame; write the current pose into `out` (no allocations). */
    pose: (out: CharacterPose) => void;
    /** Attached to the character (fish stack on the back, labels...). */
    children?: ReactNode;
    /** Optional accessory follows the animated head joint. */
    headwear?: ReactNode;
    /** Real shadow-map shadows (2 extra draw calls). Crowds use a blob shadow instead. */
    castShadow?: boolean;
}

const FADE_SECONDS = 0.18;

/**
 * Metres around a character's middle that its pose can be seen in: its body, what it holds and
 * its shadow falling into the view. Outside the view by more, it is not animated.
 */
const ANIMATED_REACH = 3;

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
    headwear,
    castShadow = true,
}: AnimatedCharacterProps) {
    const gltf = useCharacterGltf(model);
    const scene = useMemo(() => {
        const copy = cloneSkinned(gltf.scene);
        setCastShadow(copy, castShadow);
        return copy;
    }, [gltf.scene, castShadow]);
    const head = useMemo(
        () => (headwear ? scene.getObjectByName("head") : undefined),
        [scene, headwear],
    );
    const group = useRef<Group>(null);
    const mixer = useMemo(() => new AnimationMixer(scene), [scene]);
    useEffect(
        () => () => {
            mixer.stopAllAction();
            mixer.uncacheRoot(scene);
        },
        [mixer, scene],
    );
    const view = useMemo(() => createViewCuller(), []);
    const unplayed = useRef(0);
    const current = useRef<AnimationAction | null>(null);
    const currentName = useRef<CharacterAnimation | null>(null);
    const state = useRef<CharacterPose>({
        x: 0,
        y: 0,
        z: 0,
        heading: 0,
        visible: true,
        animation: "idle",
        size: 1,
        snapY: false,
        stretch: 1,
    });

    /** Fades from the animation playing to `name`; false if the rig has no such clip. */
    const play = (name: CharacterAnimation): boolean => {
        const clip = AnimationClip.findByName(gltf.animations, name);
        if (!clip) return false;
        const next = mixer.clipAction(clip);
        next.reset().fadeIn(FADE_SECONDS).play();
        current.current?.fadeOut(FADE_SECONDS);
        current.current = next;
        currentName.current = name;
        return true;
    };

    useFrame(({ camera }, delta) => {
        const g = group.current;
        if (!g) return;
        const p = state.current;
        p.size = 1;
        p.snapY = false;
        p.stretch = 1;
        pose(p);
        if (!p.visible) {
            // A hidden character (a free pool slot) animates nothing until it is shown again.
            if (g.visible) {
                g.visible = false;
                mixer.stopAllAction();
                current.current = null;
                currentName.current = null;
                unplayed.current = 0;
            }
            return;
        }
        g.visible = true;
        g.position.set(p.x, p.snapY ? p.y : easeTowards(g.position.y, p.y, delta), p.z);
        g.rotation.y = p.heading;
        squashScale(g, p.size);
        if (p.stretch !== 1) {
            const narrow = 1 / Math.sqrt(p.stretch);
            g.scale.set(g.scale.x * narrow, g.scale.y * p.stretch, g.scale.z * narrow);
        }
        if (p.animation !== currentName.current) play(p.animation);
        // Off screen, the pose is not seen: the time is kept and played on its return.
        unplayed.current += delta;
        view.update(camera);
        if (view.sees(g.position.x, g.position.y + 1, g.position.z, ANIMATED_REACH)) {
            mixer.update(unplayed.current);
            unplayed.current = 0;
        }
    });

    const bind = (object: Group | null) => {
        group.current = object;
        if (object) skipMatricesWhileHidden(object);
    };

    return (
        <group ref={bind}>
            <primitive object={scene} />
            {head && createPortal(headwear, head)}
            {children}
        </group>
    );
}
