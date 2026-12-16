"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    Color,
    MeshBasicMaterial,
    Object3D,
    PlaneGeometry,
    Vector3,
    type InstancedMesh,
} from "three";
import { showInstances } from "@/game/core/render/instancing/instances";

/** One bar this frame, filled in by the owner's `read`. */
export interface HealthBarRead {
    /** Shown now; a bar that stops being shown shrinks away where it last was. */
    active: boolean;
    /** The middle of the bar, in the world. */
    x: number;
    y: number;
    z: number;
    /** 0..1 of the health left. */
    share: number;
}

/** The bars' look and motion (metres, seconds, 1/s). */
const BAR = {
    width: 1.15,
    height: 0.2,
    border: 0.055,
    /** Coming out and going away. */
    popIn: 7,
    popOut: 5,
    /** The white trail of lost health catches up with the fill after `trailDelay`. */
    trailDelay: 0.22,
    trailSpeed: 1.6,
    /** A hit jolts the bar sideways, dying out at `joltDecay`. */
    jolt: 0.07,
    joltDecay: 6,
    back: new Color("#24161f"),
    trail: new Color("#ffffff"),
    full: new Color("#5ee04a"),
    half: new Color("#ffd23a"),
    low: new Color("#ff3d4d"),
} as const;

interface BarState {
    shown: number;
    trail: number;
    last: number;
    jolt: number;
    sinceDrop: number;
    x: number;
    y: number;
    z: number;
}

/**
 * Writes one bar piece's matrix: `share` of a `w` x `h` bar, its left end fixed, slid `shake`
 * along the screen.
 */
function placeBar(
    mesh: InstancedMesh,
    index: number,
    { pose, right }: { pose: Object3D; right: Vector3 },
    bar: BarState,
    shake: number,
    w: number,
    h: number,
    share: number,
): void {
    const along = shake - (1 - share) * w * 0.5;
    pose.position.set(bar.x + right.x * along, bar.y + right.y * along, bar.z + right.z * along);
    pose.scale.set(Math.max(w * share, 1e-4), Math.max(h, 1e-4), 1);
    pose.updateMatrix();
    mesh.setMatrixAt(index, pose.matrix);
}

interface HealthBarsProps {
    readonly name: string;
    /** Bars by a fixed index; `read` fills one in every frame. */
    readonly count: number;
    readonly read: (index: number, out: HealthBarRead) => void;
    /** Width relative to the standard bar. */
    readonly size?: number;
}

/**
 * Chunky floating health bars that always face the camera and draw over the scene: a dark
 * frame, a fill from green through yellow to red, and a white trail that shows each hit's
 * loss for a moment before it drains away. Every drop jolts the bar; bars pop in when shown
 * and shrink away when not. Three instanced draw calls for every bar of one owner.
 */
export function HealthBars({ name, count, read, size = 1 }: HealthBarsProps) {
    const back = useRef<InstancedMesh>(null);
    const trail = useRef<InstancedMesh>(null);
    const fill = useRef<InstancedMesh>(null);
    // Mutated every frame: refs, not memos (the React Compiler's rule).
    const bars = useRef<BarState[]>([]);
    const readRef = useRef<HealthBarRead>({ active: false, x: 0, y: 0, z: 0, share: 1 });
    const look = useMemo(() => {
        const material = (color: Color) =>
            new MeshBasicMaterial({ color, depthTest: false, depthWrite: false });
        return {
            geometry: new PlaneGeometry(1, 1),
            back: material(BAR.back),
            trail: material(BAR.trail),
            fill: material(new Color(1, 1, 1)),
        };
    }, []);
    useEffect(
        () => () => {
            look.geometry.dispose();
            look.back.dispose();
            look.trail.dispose();
            look.fill.dispose();
        },
        [look],
    );
    const scratch = useMemo(
        () => ({ pose: new Object3D(), right: new Vector3(), color: new Color() }),
        [],
    );

    useFrame((state, delta) => {
        const backMesh = back.current;
        const trailMesh = trail.current;
        const fillMesh = fill.current;
        if (!backMesh || !trailMesh || !fillMesh) return;
        const dt = Math.min(delta, 0.1);
        const { pose, right, color } = scratch;
        const camera = state.camera;
        right.set(1, 0, 0).applyQuaternion(camera.quaternion);
        pose.quaternion.copy(camera.quaternion);
        const width = BAR.width * size;
        const out = readRef.current;
        let shown = 0;
        for (let i = 0; i < count; i++) {
            const bar = (bars.current[i] ??= {
                shown: 0,
                trail: 1,
                last: 1,
                jolt: 0,
                sinceDrop: 0,
                x: 0,
                y: 0,
                z: 0,
            });
            out.active = false;
            read(i, out);
            if (out.active) {
                const share = Math.min(1, Math.max(0, out.share));
                if (bar.shown === 0) bar.last = bar.trail = share;
                if (share < bar.last - 1e-4) {
                    bar.jolt = 1;
                    bar.sinceDrop = 0;
                }
                bar.last = share;
                bar.x = out.x;
                bar.y = out.y;
                bar.z = out.z;
                bar.shown = Math.min(1, bar.shown + dt * BAR.popIn);
            } else {
                bar.shown = Math.max(0, bar.shown - dt * BAR.popOut);
            }
            if (bar.shown === 0) continue;
            bar.sinceDrop += dt;
            if (bar.trail < bar.last) bar.trail = bar.last;
            else if (bar.sinceDrop > BAR.trailDelay) {
                bar.trail = Math.max(bar.last, bar.trail - dt * BAR.trailSpeed);
            }
            bar.jolt = Math.max(0, bar.jolt - dt * BAR.joltDecay);
            // Ease out with a little overshoot on the way in.
            const t = bar.shown;
            const grow = t * (1 + 0.6 * Math.sin(Math.PI * t) * (1 - t));
            const shake = Math.sin(bar.sinceDrop * 70) * bar.jolt * BAR.jolt;
            const h = BAR.height * grow;
            const w = width * grow;

            const frame = BAR.border * 2;
            placeBar(backMesh, shown, scratch, bar, shake, w + frame, h + frame, 1);
            placeBar(trailMesh, shown, scratch, bar, shake, w, h, bar.trail);
            placeBar(fillMesh, shown, scratch, bar, shake, w, h, bar.last);
            if (bar.last > 0.5) color.lerpColors(BAR.half, BAR.full, (bar.last - 0.5) * 2);
            else color.lerpColors(BAR.low, BAR.half, bar.last * 2);
            if (bar.jolt > 0.6) color.lerp(BAR.trail, (bar.jolt - 0.6) * 2);
            fillMesh.setColorAt(shown, color);
            shown++;
        }

        if (fillMesh.instanceColor) fillMesh.instanceColor.needsUpdate = true;
        showInstances(backMesh, shown);
        showInstances(trailMesh, shown);
        showInstances(fillMesh, shown);
    });

    return (
        <group name={name}>
            <instancedMesh
                ref={back}
                args={[look.geometry, look.back, count]}
                frustumCulled={false}
                renderOrder={20}
            />
            <instancedMesh
                ref={trail}
                args={[look.geometry, look.trail, count]}
                frustumCulled={false}
                renderOrder={21}
            />
            <instancedMesh
                ref={fill}
                args={[look.geometry, look.fill, count]}
                frustumCulled={false}
                renderOrder={22}
            />
        </group>
    );
}
