"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import { Fog, Vector3, type DirectionalLight, type PerspectiveCamera } from "three";
import { stepCameraShake } from "@/game/core/render/camera/cameraShake";
import { getCameraShot, stepCameraShot } from "@/game/core/render/camera/cameraShot";
import {
    damp,
    interpolateMover,
    lerp,
    type GroundPose,
} from "@/game/core/render/motion/interpolate";
import { setSeeThroughTarget } from "@/game/core/render/seeThrough/seeThrough";
import type { SceneProps } from "@/game/state/game";
import { isPlayerWalking } from "@/game/features/player/player";

/** Fixed viewing angle: about 55 degrees down, looking north (-z). */
const PITCH = (55 * Math.PI) / 180;
/** Vertical field of view; the game root creates the camera with it. */
export const CAMERA_FOV = 35;
/** Ground width kept visible around the player, so portrait phones see enough. */
const VISIBLE_WIDTH = 18;
const MIN_DISTANCE = 20;
const MAX_DISTANCE = 70;
/** Looks slightly ahead (north) of the player so more of what's ahead is on screen. */
const LOOK_AHEAD_Z = -1.2;
const FOLLOW_SHARPNESS = 9;

interface CameraRigProps extends SceneProps {
    /** The sun follows the camera target so the shadow map covers what's visible. */
    readonly sun?: RefObject<DirectionalLight | null>;
}

/**
 * Follows the player smoothly at a constant angle and distance, and keeps them visible through
 * buildings in the way (the see-through circle follows the player). A camera shot
 * (core/render/camera/cameraShot.ts) pulls it back to another framing for a moment; the fog and the far
 * plane move back with it, so the wider view stays clear.
 */
export function CameraRig({ game, clock, sun }: CameraRigProps) {
    const focus = useRef<Vector3 | null>(null);
    const pose = useRef<GroundPose>({ x: 0, z: 0, heading: 0 });
    const offset = useMemo(() => new Vector3(), []);
    const view = useMemo(() => new Vector3(), []);
    const shake = useMemo(() => new Vector3(), []);
    /** The fog and far plane the game root set up, for the follow distance. */
    const depth = useRef<{ near: number; far: number; cameraFar: number } | null>(null);
    const sunOffset = useMemo(() => new Vector3(8, 18, 6), []);
    const sunAxes = useMemo(
        () => ({ right: new Vector3(), up: new Vector3(), focus: new Vector3() }),
        [],
    );

    useFrame(({ camera, scene, size }, delta) => {
        interpolateMover(game.world.player, clock.alpha, pose.current);
        setSeeThroughTarget(pose.current.x, pose.current.z);
        const target = focus.current ?? new Vector3(pose.current.x, 0, pose.current.z);
        focus.current = target;
        const t = damp(FOLLOW_SHARPNESS, delta);
        target.x += (pose.current.x - target.x) * t;
        target.z += (pose.current.z + LOOK_AHEAD_Z - target.z) * t;
        const follow = Math.min(
            Math.max(viewDistance(size.width, size.height, VISIBLE_WIDTH), MIN_DISTANCE),
            MAX_DISTANCE,
        );
        let distance = follow;
        view.copy(target);
        const shotWeight = stepCameraShot(delta, isPlayerWalking(game));
        const shot = getCameraShot();
        if (shot && shotWeight > 0) {
            view.set(lerp(target.x, shot.x, shotWeight), 0, lerp(target.z, shot.z, shotWeight));
            const wide = Math.max(viewDistance(size.width, size.height, shot.width), follow);
            distance = lerp(follow, wide, shotWeight);
        }
        pushBackDepth(scene.fog, camera as PerspectiveCamera, distance - follow, depth);
        offset.set(0, Math.sin(PITCH) * distance, Math.cos(PITCH) * distance);
        camera.position.copy(view).add(offset);
        camera.lookAt(view);
        // Impacts jolt the camera without moving what it follows (or the sun).
        camera.position.add(stepCameraShake(delta, shake));
        const light = sun?.current;
        if (light) {
            snapToShadowTexels(light, view, sunOffset, sunAxes);
            light.position.copy(light.target.position).add(sunOffset);
            light.target.updateMatrixWorld();
        }
    });

    return null;
}

/** Distance at which `visibleWidth` metres fit across the screen at the point looked at. */
function viewDistance(width: number, height: number, visibleWidth: number): number {
    const aspect = width / Math.max(height, 1);
    const halfV = (CAMERA_FOV * Math.PI) / 360;
    return visibleWidth / 2 / (Math.tan(halfV) * aspect);
}

/**
 * Moves the fog and the far plane `extra` metres further out than the game root set them, so
 * a camera pulled back for a shot sees as clearly as it does following the player.
 */
function pushBackDepth(
    fog: unknown,
    camera: PerspectiveCamera,
    extra: number,
    base: { current: { near: number; far: number; cameraFar: number } | null },
): void {
    if (!(fog instanceof Fog)) return;
    base.current ??= { near: fog.near, far: fog.far, cameraFar: camera.far };
    const { near, far, cameraFar } = base.current;
    fog.near = near + extra;
    fog.far = far + extra;
    const wantedFar = cameraFar + extra;
    if (camera.far !== wantedFar) {
        camera.far = wantedFar;
        camera.updateProjectionMatrix();
    }
}

/**
 * Puts the sun's target on `focus`, rounded to whole shadow-map texels in the sun's own view.
 * A shadow map that slides smoothly with the camera resamples the scene differently every
 * frame, so shadow edges crawl and flicker while walking; moving in whole texels keeps them
 * still.
 */
function snapToShadowTexels(
    light: DirectionalLight,
    focus: Vector3,
    sunOffset: Vector3,
    axes: { right: Vector3; up: Vector3; focus: Vector3 },
): void {
    const { camera, mapSize } = light.shadow;
    // The map is square but the box isn't, so a texel is a different size across and up.
    const texelX = (camera.right - camera.left) / Math.max(mapSize.x, 1);
    const texelY = (camera.top - camera.bottom) / Math.max(mapSize.y, 1);
    // The sun's view axes: right = world up × (towards the sun), up = (towards the sun) × right.
    axes.right.set(0, 1, 0).cross(sunOffset).normalize();
    axes.up.copy(sunOffset).cross(axes.right).normalize();
    const right = Math.round(focus.dot(axes.right) / texelX) * texelX;
    const up = Math.round(focus.dot(axes.up) / texelY) * texelY;
    const toward = focus.dot(sunOffset) / sunOffset.lengthSq();
    // Rebuild the point from its snapped coordinates, keeping its distance along the sun ray.
    light.target.position
        .copy(axes.right)
        .multiplyScalar(right)
        .addScaledVector(axes.up, up)
        .addScaledVector(sunOffset, toward);
}
