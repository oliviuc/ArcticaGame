"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Object3D, type InstancedMesh } from "three";
import { STEP_SECONDS } from "@/game/content/balance";
import { showInstances } from "@/game/core/render/instancing/instances";
import { SEE_THROUGH_RENDER_ORDER } from "@/game/core/render/seeThrough/seeThrough";
import type { SceneProps } from "@/game/state/game";
import { createImpactFlash } from "./impactFlash";

/** Flashes a hit at (`x`, `y`, `z`), its glints turned by `angle`, `size` times the usual. */
export type SpawnFlash = (x: number, y: number, z: number, angle: number, size: number) => void;

interface ImpactFlashesProps extends SceneProps {
    /** Subscribes `spawn` to the hits to flash; returns the unsubscribe function. */
    readonly subscribe: (spawn: SpawnFlash) => () => void;
    readonly tipColor?: string;
    readonly baseColor?: string;
    readonly count?: number;
    readonly seconds?: number;
}

interface Flash {
    at: number;
    x: number;
    y: number;
    z: number;
    angle: number;
    size: number;
}

/**
 * Bright, camera-facing star bursts where tools hit (a club on a bear, a pickaxe on a rock): each
 * pops, swells and fades in a fifth of a second. One instanced draw call.
 */
export function ImpactFlashes({
    game,
    clock,
    subscribe,
    tipColor,
    baseColor,
    count = 16,
    seconds = 0.2,
}: ImpactFlashesProps) {
    const mesh = useRef<InstancedMesh>(null);
    const geometry = useMemo(() => createImpactFlash(tipColor, baseColor), [tipColor, baseColor]);
    const pose = useMemo(() => new Object3D(), []);
    const flashes = useMemo(
        () =>
            Array.from({ length: count }, (): Flash => ({
                at: -Infinity,
                x: 0,
                y: 0,
                z: 0,
                angle: 0,
                size: 0,
            })),
        [count],
    );
    useEffect(() => () => geometry.dispose(), [geometry]);
    useEffect(() => {
        let next = 0;
        return subscribe((x, y, z, angle, size) => {
            const flash = flashes[next];
            next = (next + 1) % flashes.length;
            if (!flash) return;
            flash.at = game.world.time;
            flash.x = x;
            flash.y = y;
            flash.z = z;
            flash.angle = angle;
            flash.size = size;
        });
    }, [game, flashes, subscribe]);

    useFrame(({ camera }) => {
        if (!mesh.current) return;
        const now = game.world.time + clock.alpha * STEP_SECONDS;
        let shown = 0;
        for (const flash of flashes) {
            const t = (now - flash.at) / seconds;
            if (t >= 1 || t < 0) continue;
            pose.position.set(flash.x, flash.y + t * 0.35, flash.z);
            pose.quaternion.copy(camera.quaternion);
            pose.rotateZ(flash.angle + t * 0.32);
            pose.scale.setScalar(flash.size * (0.7 + Math.sin(t * Math.PI) * 0.55) * (1 - t * t));
            pose.updateMatrix();
            mesh.current.setMatrixAt(shown++, pose.matrix);
        }
        showInstances(mesh.current, shown);
    });

    return (
        <instancedMesh
            ref={mesh}
            args={[geometry, undefined, count]}
            frustumCulled={false}
            renderOrder={SEE_THROUGH_RENDER_ORDER.contents + 1}
        >
            <meshBasicMaterial
                vertexColors
                transparent
                depthTest={false}
                depthWrite={false}
                toneMapped={false}
            />
        </instancedMesh>
    );
}
