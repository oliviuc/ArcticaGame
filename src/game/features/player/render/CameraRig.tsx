"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import { Vector3, type DirectionalLight } from "three";
import { damp, interpolateMover, type GroundPose } from "@/game/core/render/interpolate";
import { setSeeThroughTarget } from "@/game/core/render/seeThrough";
import type { SceneProps } from "@/game/state/game";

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
 * buildings in the way (the see-through circle follows the player).
 */
export function CameraRig({ game, clock, sun }: CameraRigProps) {
    const focus = useRef<Vector3 | null>(null);
    const pose = useRef<GroundPose>({ x: 0, z: 0, heading: 0 });
    const offset = useMemo(() => new Vector3(), []);
    const sunOffset = useMemo(() => new Vector3(8, 18, 6), []);
    const sunAxes = useMemo(
        () => ({ right: new Vector3(), up: new Vector3(), focus: new Vector3() }),
        [],
    );

    useFrame(({ camera, size }, delta) => {
        interpolateMover(game.world.player, clock.alpha, pose.current);
        setSeeThroughTarget(pose.current.x, pose.current.z);
        const target = focus.current ?? new Vector3(pose.current.x, 0, pose.current.z);
        focus.current = target;
        const t = damp(FOLLOW_SHARPNESS, delta);
        target.x += (pose.current.x - target.x) * t;
        target.z += (pose.current.z + LOOK_AHEAD_Z - target.z) * t;
        const distance = viewDistance(size.width, size.height);
        offset.set(0, Math.sin(PITCH) * distance, Math.cos(PITCH) * distance);
        camera.position.copy(target).add(offset);
        camera.lookAt(target);
        const light = sun?.current;
        if (light) {
            snapToShadowTexels(light, target, sunOffset, sunAxes);
            light.position.copy(light.target.position).add(sunOffset);
            light.target.updateMatrixWorld();
        }
    });

    return null;
}

/** Distance at which VISIBLE_WIDTH metres fit across the screen at the player. */
function viewDistance(width: number, height: number): number {
    const aspect = width / Math.max(height, 1);
    const halfV = (CAMERA_FOV * Math.PI) / 360;
    const needed = VISIBLE_WIDTH / 2 / (Math.tan(halfV) * aspect);
    return Math.min(Math.max(needed, MIN_DISTANCE), MAX_DISTANCE);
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
