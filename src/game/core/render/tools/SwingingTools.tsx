"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Object3D, type BufferGeometry, type InstancedMesh, type Material } from "three";
import { instancedMaterial, showInstances } from "@/game/core/render/instancing/instances";
import { SHADOW_MATERIALS } from "@/game/core/render/instancing/shadowMaterials";

/** One swinger's tool this frame: who swings, at what, and how far through the swing. */
export interface ToolSwing {
    /** Swinging now (a target in reach). */
    active: boolean;
    /** Where the swinger stands. */
    fromX: number;
    fromZ: number;
    /** Where the tool lands, and how high. */
    targetX: number;
    targetY: number;
    targetZ: number;
    /** 0..1 through the current swing: the tool lands at 1. */
    phase: number;
}

/** The swing's shape: the tool tilts from raised behind to struck down in front (radians). */
const SWING = {
    raised: -0.7,
    struck: 1.85,
    /** Shares of a swing: springing back up, winding further back, then the strike. */
    rebound: 0.32,
    windUp: 0.7,
    windBack: 0.28,
    /** How fast the tool comes out and goes away (1/s), and its kick on each hit. */
    deploy: 7,
    stow: 9,
    kick: 0.22,
    kickDecay: 14,
    /** Where a stowed tool waits: above the swinger's shoulder. */
    shoulderY: 1.5,
} as const;

/** The tool's tilt at `phase` of a swing (0 just struck, 1 about to strike). */
export function swingTilt(phase: number): number {
    const { raised, struck, rebound, windUp, windBack } = SWING;
    if (phase < rebound) {
        const t = 1 - phase / rebound;
        return raised + (struck - raised) * t * t * t;
    }
    if (phase < windUp) {
        return raised - windBack * Math.sin((Math.PI * (phase - rebound)) / (windUp - rebound));
    }
    const t = (phase - windUp) / (1 - windUp);
    return raised + (struck - raised) * t * t;
}

interface Swinger {
    deploy: number;
    kick: number;
    lastPhase: number;
    yaw: number;
    pivotX: number;
    pivotY: number;
    pivotZ: number;
}

interface SwingingToolsProps {
    readonly name: string;
    /** The tool, its handle along +y from the grip at the origin, the head at `reach` up it. */
    readonly geometry: BufferGeometry;
    readonly material: Material;
    readonly reach: number;
    /** Everyone who can swing one, by a fixed index (the player first). */
    readonly swingers: number;
    /** Fills `out` for swinger `index`; called every frame. */
    readonly read: (index: number, out: ToolSwing) => void;
    readonly scale?: number;
}

/**
 * Big floating tools that hammer down on what their swingers work at (a club on a bear, a pickaxe
 * on an ore rock), in the style of the orbiting axes: each comes out of its swinger's shoulder
 * when there is something in reach, rears back and slams down in time with the swing, kicks on
 * every hit and goes away again. One instanced draw call for all of them.
 */
export function SwingingTools({
    name,
    geometry,
    material,
    reach,
    swingers,
    read,
    scale = 1,
}: SwingingToolsProps) {
    const mesh = useRef<InstancedMesh>(null);
    // Mutated every frame: refs, not memos (the React Compiler's rule).
    const state = useRef<Swinger[]>([]);
    const swingRef = useRef<ToolSwing>({
        active: false,
        fromX: 0,
        fromZ: 0,
        targetX: 0,
        targetY: 0,
        targetZ: 0,
        phase: 0,
    });
    const pose = useMemo(() => {
        const object = new Object3D();
        object.rotation.order = "YXZ";
        return object;
    }, []);
    const length = reach * scale;
    // Where the grip floats so the head lands on the target when struck.
    const strikeOut = length * Math.sin(SWING.struck);
    const strikeUp = -length * Math.cos(SWING.struck);

    useFrame((_, delta) => {
        const tools = mesh.current;
        if (!tools) return;
        const dt = Math.min(delta, 0.1);
        let count = 0;
        const swing = swingRef.current;
        for (let i = 0; i < swingers; i++) {
            const s = (state.current[i] ??= {
                deploy: 0,
                kick: 0,
                lastPhase: 0,
                yaw: 0,
                pivotX: 0,
                pivotY: 0,
                pivotZ: 0,
            });
            swing.active = false;
            read(i, swing);
            const rate = swing.active ? SWING.deploy : -SWING.stow;
            s.deploy = Math.min(1, Math.max(0, s.deploy + dt * rate));
            if (s.deploy === 0) {
                s.lastPhase = 0;
                continue;
            }
            const phase = swing.active ? swing.phase : 0.5;
            if (swing.active) {
                const dx = swing.targetX - swing.fromX;
                const dz = swing.targetZ - swing.fromZ;
                if (dx * dx + dz * dz > 1e-6) s.yaw = Math.atan2(dx, dz);
                s.pivotX = swing.targetX - Math.sin(s.yaw) * strikeOut;
                s.pivotZ = swing.targetZ - Math.cos(s.yaw) * strikeOut;
                s.pivotY = swing.targetY + strikeUp;
                if (phase < s.lastPhase - 0.4) s.kick = SWING.kick;
            }
            s.lastPhase = phase;
            s.kick *= Math.exp(-dt * SWING.kickDecay);
            // Out of the shoulder with a little overshoot, and back into it.
            const out = s.deploy;
            const spring = out * (1 + (1 - out) * (1 - out) * 2.2 * out);
            pose.position.set(
                swing.fromX + (s.pivotX - swing.fromX) * out,
                SWING.shoulderY + (s.pivotY - SWING.shoulderY) * out,
                swing.fromZ + (s.pivotZ - swing.fromZ) * out,
            );
            pose.rotation.set(swingTilt(phase), s.yaw, 0);
            const size = scale * spring * (1 + s.kick);
            pose.scale.set(size * (1 + s.kick * 0.5), size * (1 - s.kick * 0.3), size);
            pose.updateMatrix();
            tools.setMatrixAt(count++, pose.matrix);
        }
        showInstances(tools, count);
    });

    return (
        <instancedMesh
            name={name}
            ref={mesh}
            args={[geometry, instancedMaterial(material), swingers]}
            frustumCulled={false}
            castShadow
            customDepthMaterial={SHADOW_MATERIALS.instanced}
        />
    );
}
