"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Color, InstancedBufferAttribute, RingGeometry, type InstancedMesh } from "three";
import { GROUND_MARKER, MARKER_COLORS } from "@/game/core/render/ground/groundMarkers";
import { RING_SEGMENTS } from "@/game/core/render/ground/ProgressRing";
import {
    createTransformScratch,
    type TransformScratch,
} from "@/game/core/render/instancing/transformScratch";
import {
    getFelledTrees,
    getForestTrees,
    getTreeRegrowProgress,
    type Tree,
} from "@/game/features/terrain";
import { showInstances } from "@/game/core/render/instancing/instances";
import type { SceneProps } from "@/game/state/game";
import { getTreeChops, isTreeChopActive } from "@/game/features/gathering/chopping";
import { createTreeRingMaterial, RING_PROGRESS_ATTRIBUTE } from "./treeRingMaterial";

/** Round a tree of size 1 being chopped, just outside its lowest branches (the camera sees its front). */
const RING = { inner: 1.55, outer: 1.82 } as const;
/** A stump's ring is this much smaller: snug round it, clear of its neighbours' rings. */
const STUMP_RING_SCALE = 0.5;
/** Each axe hit kicks a chopped tree's ring out by this much, springing back. */
const HIT_PULSE = { grow: 0.24, damping: 9 } as const;
/** Recent hits remembered for the pulse (one per tree being chopped). */
const HIT_SLOTS = 20;

interface RecentHit {
    tree: number;
    /** `performance.now()` seconds. */
    at: number;
}

/** Remembers an axe hit on `tree` for its ring's pulse, over the oldest one. */
function rememberHit(hits: RecentHit[], tree: number): void {
    let slot = hits[0];
    for (const hit of hits) {
        if (hit.tree === tree) {
            slot = hit;
            break;
        }
        if (slot && hit.at < slot.at) slot = hit;
    }
    if (!slot) return;
    slot.tree = tree;
    slot.at = performance.now() / 1000;
}

/** 1 for a ring with no recent hit, more just after one. */
function pulseOf(hits: readonly RecentHit[], tree: number, now: number): number {
    for (const hit of hits) {
        if (hit.tree === tree)
            return 1 + HIT_PULSE.grow * Math.exp(-(now - hit.at) * HIT_PULSE.damping);
    }
    return 1;
}

/** Rings drawn at once: every chop slot and plenty of stumps (the rest wait their turn). */
const MAX_RINGS = 100;

const COLORS = { chop: new Color(MARKER_COLORS.chop), regrow: new Color(MARKER_COLORS.regrow) };

interface RingTarget {
    readonly mesh: InstancedMesh;
    readonly progress: InstancedBufferAttribute;
    readonly scratch: TransformScratch;
}

/** Puts ring `index` round `tree`, filled to `value`. */
function placeRing(
    target: RingTarget,
    index: number,
    tree: Tree,
    scale: number,
    value: number,
    color: Color,
) {
    const { mesh, progress, scratch } = target;
    scratch.position.set(tree.x, GROUND_MARKER.height.ring, tree.z);
    scratch.quaternion.identity();
    scratch.scale.setScalar(tree.size * scale);
    scratch.matrix.compose(scratch.position, scratch.quaternion, scratch.scale);
    mesh.setMatrixAt(index, scratch.matrix);
    mesh.setColorAt(index, color);
    progress.setX(index, value);
}

/**
 * A ring round every tree being chopped (yellow, filling towards its fall; player and
 * lumberjacks alike) and round every stump (green, filling until the tree grows back). One
 * instanced draw call.
 */
export function TreeRings({ game, clock }: SceneProps) {
    const mesh = useRef<InstancedMesh>(null);
    const scratch = useMemo(() => createTransformScratch(), []);
    const { geometry, material, progress } = useMemo(() => {
        const ring = new RingGeometry(RING.inner, RING.outer, RING_SEGMENTS).rotateX(-Math.PI / 2);
        const fill = new InstancedBufferAttribute(new Float32Array(MAX_RINGS), 1);
        ring.setAttribute(RING_PROGRESS_ATTRIBUTE, fill);
        return { geometry: ring, material: createTreeRingMaterial(), progress: fill };
    }, []);
    useEffect(
        () => () => {
            geometry.dispose();
            material.dispose();
        },
        [geometry, material],
    );
    // Colours from the first frame on, so the material is built with them.
    const target = useRef<RingTarget | null>(null);
    const bind = (m: InstancedMesh | null) => {
        mesh.current = m;
        if (!m) return;
        m.instanceColor ??= new InstancedBufferAttribute(new Float32Array(MAX_RINGS * 3), 3);
        target.current = { mesh: m, progress, scratch };
    };

    const hits = useRef<RecentHit[]>(
        Array.from({ length: HIT_SLOTS }, () => ({ tree: -1, at: 0 })),
    );
    useEffect(
        () => game.events.on("treeChopHit", ({ tree }) => rememberHit(hits.current, tree)),
        [game],
    );

    useFrame(() => {
        const now = performance.now() / 1000;
        const t = target.current;
        if (!t) return;
        const m = t.mesh;
        const trees = getForestTrees(game);
        let count = 0;
        for (const chop of getTreeChops(game)) {
            const tree = trees[chop.tree];
            if (!tree || !isTreeChopActive(game, chop) || count >= MAX_RINGS) continue;
            const value = Math.min(chop.progress + chop.rate * clock.alpha, 1);
            const pulse = pulseOf(hits.current, chop.tree, now);
            placeRing(t, count++, tree, pulse, value, COLORS.chop);
        }
        for (const index of getFelledTrees(game)) {
            const tree = trees[index];
            if (!tree || count >= MAX_RINGS) continue;
            const value = getTreeRegrowProgress(game, index);
            placeRing(t, count++, tree, STUMP_RING_SCALE, value, COLORS.regrow);
        }
        showInstances(m, count);
        if (count === 0) return;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        t.progress.needsUpdate = true;
    });

    return (
        <instancedMesh
            ref={bind}
            args={[geometry, material, MAX_RINGS]}
            renderOrder={GROUND_MARKER.renderOrder.ringFill}
            frustumCulled={false}
        />
    );
}
