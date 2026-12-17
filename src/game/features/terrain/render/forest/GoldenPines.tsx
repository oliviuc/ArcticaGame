"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    AdditiveBlending,
    ExtrudeGeometry,
    MeshBasicMaterial,
    MeshStandardMaterial,
    Object3D,
    PlaneGeometry,
    Shape,
    type InstancedMesh,
} from "three";
import { showInstances } from "@/game/core/render/instancing/instances";
import { createViewCuller } from "@/game/core/render/instancing/viewCulling";
import { createGlowTexture } from "@/game/core/render/lighting/glowTexture";
import { createGlint } from "@/game/core/render/models/glint";
import type { Game } from "@/game/state/game";
import {
    getForestTrees,
    getForestVersion,
    isTreeGolden,
    MAX_TREES,
} from "@/game/features/terrain/forestState";
import { TREE_HEIGHT, treeHash } from "./forestPieces";

/** How a golden pine is marked: a gold star turning over its top, in a halo, with glints. */
const STAR = {
    /** Outer and inner radius of its five points, and how thick it is. */
    outer: 0.62,
    inner: 0.27,
    depth: 0.2,
    /** How far over the treetop it hovers, and how much it bobs. */
    lift: 0.5,
    bob: 0.14,
    /** Turns per second, and how far it leans back to face the camera. */
    spin: 1.5,
    tilt: -0.5,
    pulse: 0.1,
    color: "#ffc72e",
    glow: "#ff9d0a",
} as const;
const HALO = { size: 3.4, ground: 5.2, opacity: 0.85 } as const;
const GLINTS = { perTree: 3, orbit: 1.15, size: 0.42 } as const;
const HALO_STOPS = [
    [0, "rgba(255, 236, 150, 1)"],
    [0.3, "rgba(255, 196, 60, 0.6)"],
    [1, "rgba(255, 170, 30, 0)"],
] as const;
/** Golden pines drawn at once: far more than `BALANCE.forest.golden.share` of any forest. */
const MAX_GOLDEN = 48;

function createStarGeometry(): ExtrudeGeometry {
    const shape = new Shape();
    for (let i = 0; i < 10; i++) {
        const radius = i % 2 ? STAR.inner : STAR.outer;
        const angle = (i * Math.PI) / 5;
        const x = Math.sin(angle) * radius;
        const y = Math.cos(angle) * radius;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
    }
    shape.closePath();
    return new ExtrudeGeometry(shape, {
        depth: STAR.depth,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.05,
        bevelSegments: 1,
    }).translate(0, 0, -STAR.depth / 2);
}

/**
 * The marks of the forest's golden pines (`BALANCE.forest.golden`): a chunky gold star turning
 * over each one's top inside a warm halo, glints circling it, and a pool of golden light on the
 * snow round its foot. Only those in view are drawn; three instanced draw calls, no shadows.
 */
export function GoldenPines({ game }: { game: Game }) {
    const stars = useRef<InstancedMesh>(null);
    const halos = useRef<InstancedMesh>(null);
    const glints = useRef<InstancedMesh>(null);
    const golden = useRef<number[]>([]);
    const listed = useRef(-1);
    const culler = useMemo(() => createViewCuller(), []);
    const pose = useMemo(() => {
        const object = new Object3D();
        object.rotation.order = "YXZ";
        return object;
    }, []);
    const assets = useMemo(() => {
        const glow = createGlowTexture(HALO_STOPS);
        return {
            star: createStarGeometry(),
            starMaterial: new MeshStandardMaterial({
                color: STAR.color,
                emissive: STAR.glow,
                emissiveIntensity: 0.9,
                roughness: 0.35,
                metalness: 0.2,
            }),
            halo: new PlaneGeometry(1, 1),
            glow,
            haloMaterial: new MeshBasicMaterial({
                map: glow,
                transparent: true,
                opacity: HALO.opacity,
                depthWrite: false,
                blending: AdditiveBlending,
                toneMapped: false,
            }),
            glint: createGlint(),
            glintMaterial: new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
        };
    }, []);
    useEffect(
        () => () => {
            assets.star.dispose();
            assets.starMaterial.dispose();
            assets.halo.dispose();
            assets.glow.dispose();
            assets.haloMaterial.dispose();
            assets.glint.dispose();
            assets.glintMaterial.dispose();
        },
        [assets],
    );

    useFrame(({ camera, clock }) => {
        const s = stars.current;
        const h = halos.current;
        const g = glints.current;
        if (!s || !h || !g) return;
        // The list changes only when a tree falls, grows back or the forest is rolled anew.
        const version = getForestVersion(game);
        if (version !== listed.current) {
            listed.current = version;
            golden.current.length = 0;
            for (let tree = 0; tree < MAX_TREES; tree++) {
                if (isTreeGolden(game, tree) && golden.current.length < MAX_GOLDEN)
                    golden.current.push(tree);
            }
        }
        if (golden.current.length === 0) {
            showInstances(s, 0);
            showInstances(h, 0);
            showInstances(g, 0);
            return;
        }
        culler.update(camera);
        const trees = getForestTrees(game);
        const time = clock.elapsedTime;
        let count = 0;
        let lights = 0;
        let sparks = 0;
        for (const index of golden.current) {
            const tree = trees[index];
            if (!tree) continue;
            const height = TREE_HEIGHT * tree.size;
            if (!culler.sees(tree.x, height / 2, tree.z, height)) continue;
            const offset = treeHash(index) * Math.PI * 2;
            const y = height + STAR.lift + Math.sin(time * 2.4 + offset) * STAR.bob;
            const beat = 1 + Math.sin(time * 5 + offset) * STAR.pulse;
            pose.position.set(tree.x, y, tree.z);
            pose.rotation.set(STAR.tilt, time * STAR.spin + offset, 0);
            pose.scale.setScalar(tree.size * beat);
            pose.updateMatrix();
            s.setMatrixAt(count++, pose.matrix);

            // Its halo faces the camera; its light lies on the snow.
            pose.quaternion.copy(camera.quaternion);
            pose.scale.setScalar(HALO.size * tree.size * beat);
            pose.updateMatrix();
            h.setMatrixAt(lights++, pose.matrix);
            pose.position.set(tree.x, 0.09, tree.z);
            pose.rotation.set(-Math.PI / 2, 0, 0);
            pose.scale.setScalar(HALO.ground * tree.size * (0.92 + 0.08 * beat));
            pose.updateMatrix();
            h.setMatrixAt(lights++, pose.matrix);

            for (let n = 0; n < GLINTS.perTree; n++) {
                const turn = time * 1.7 + offset + (n * Math.PI * 2) / GLINTS.perTree;
                const flash = Math.max(0, Math.sin(time * 3.1 + n * 2.1 + offset)) ** 2;
                pose.position.set(
                    tree.x + Math.sin(turn) * GLINTS.orbit * tree.size,
                    y - 0.4 - n * 0.75 * tree.size,
                    tree.z + Math.cos(turn) * GLINTS.orbit * tree.size,
                );
                pose.quaternion.copy(camera.quaternion);
                pose.scale.setScalar(GLINTS.size * (0.25 + flash));
                pose.updateMatrix();
                g.setMatrixAt(sparks++, pose.matrix);
            }
        }
        showInstances(s, count);
        showInstances(h, lights);
        showInstances(g, sparks);
    });

    return (
        <>
            <instancedMesh
                name="Golden pine stars"
                ref={stars}
                args={[assets.star, assets.starMaterial, MAX_GOLDEN]}
                frustumCulled={false}
            />
            <instancedMesh
                ref={halos}
                args={[assets.halo, assets.haloMaterial, MAX_GOLDEN * 2]}
                frustumCulled={false}
                renderOrder={6}
            />
            <instancedMesh
                ref={glints}
                args={[assets.glint, assets.glintMaterial, MAX_GOLDEN * GLINTS.perTree]}
                frustumCulled={false}
            />
        </>
    );
}
