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
import { aimSun } from "@/game/core/render/lighting/sunShadow";
import { setSeeThroughTarget } from "@/game/core/render/seeThrough/seeThrough";
import type { SceneProps } from "@/game/state/game";
import { isPlayerWalking } from "@/game/features/player/player";
import { nearbyBatch } from "@/game/features/production";
import { CAMERA_PITCH, distanceToFitDepth, followDistance } from "./cameraView";

/** Leave enough foreground for the landing spot and the fishing holes. */
const LOOK_AHEAD_Z = 0.45;
const FOLLOW_SHARPNESS = 9;

interface CameraRigProps extends SceneProps {
    /** The sun follows the camera target so the shadow map covers what's visible. */
    readonly sun?: RefObject<DirectionalLight | null>;
}

/**
 * Follows the player smoothly at a constant angle, easing closer to frame a catch, and keeps them visible through
 * buildings in the way (the see-through circle follows the player). A camera shot
 * (core/render/camera/cameraShot.ts) pulls it back to another framing for a moment; the fog and the far
 * plane move back with it, so the wider view stays clear.
 */
export function CameraRig({ game, clock, sun }: CameraRigProps) {
    const focus = useRef<Vector3 | null>(null);
    const pose = useRef<GroundPose>({ x: 0, z: 0, heading: 0 });
    const offset = useMemo(() => new Vector3(), []);
    const view = useMemo(() => new Vector3(), []);
    const zoom = useRef(1);
    const shake = useMemo(() => new Vector3(), []);

    useFrame(({ camera, scene, size }, delta) => {
        interpolateMover(game.world.player, clock.alpha, pose.current);
        setSeeThroughTarget(pose.current.x, pose.current.z);
        const target = focus.current ?? new Vector3(pose.current.x, 0, pose.current.z);
        focus.current = target;
        const t = damp(FOLLOW_SHARPNESS, delta);
        target.x += (pose.current.x - target.x) * t;
        target.z += (pose.current.z + LOOK_AHEAD_Z - target.z) * t;
        const aspect = size.width / Math.max(size.height, 1);
        const follow = followDistance(aspect);
        const fishing = game.world.player.activity === "fishing";
        const crafting = nearbyBatch(game);
        zoom.current += ((fishing ? 0.81 : crafting ? 0.73 : 1) - zoom.current) * damp(3.2, delta);
        let distance = follow * zoom.current;
        view.copy(target);
        const shotWeight = stepCameraShot(delta, isPlayerWalking(game));
        const shot = getCameraShot();
        if (shot && shotWeight > 0) {
            view.set(lerp(target.x, shot.x, shotWeight), 0, lerp(target.z, shot.z, shotWeight));
            const wide = Math.max(distanceToFitDepth(shot.depth), follow);
            distance = lerp(distance, wide, shotWeight);
        }
        pushBackDepth(scene.fog, camera as PerspectiveCamera, distance);
        offset.set(0, Math.sin(CAMERA_PITCH) * distance, Math.cos(CAMERA_PITCH) * distance);
        camera.position.copy(view).add(offset);
        camera.lookAt(view);
        // Impacts jolt the camera without moving what it follows (or the sun).
        camera.position.add(stepCameraShake(delta, shake));
        const light = sun?.current;
        if (light) aimSun(light, view);
    });

    return null;
}

/** Fog thickens from just behind the focus to fully sky-coloured this far behind it. */
const FOG_DEPTH = 25;

/**
 * Keeps the fog relative to the focus distance, and ends the view where the fog is complete:
 * anything further is drawn in the sky's colour over the sky, so it is not drawn at all (the
 * far plane culls it, from the hills behind the map to the far end of the forest).
 */
function pushBackDepth(fog: unknown, camera: PerspectiveCamera, distance: number): void {
    if (!(fog instanceof Fog)) return;
    fog.near = distance + 2.5;
    fog.far = distance + FOG_DEPTH;
    const wantedFar = fog.far + 1;
    if (camera.far !== wantedFar) {
        camera.far = wantedFar;
        camera.updateProjectionMatrix();
    }
}
