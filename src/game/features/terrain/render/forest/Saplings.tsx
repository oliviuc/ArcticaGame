"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { InstancedMesh } from "three";
import type { MapLevel } from "@/game/content/mapLevels";
import { getPropMesh, useProps } from "@/game/core/render/models/models";
import { instancedMaterial, showInstances } from "@/game/core/render/instancing/instances";
import { SHADOW_MATERIALS } from "@/game/core/render/instancing/shadowMaterials";
import { createTransformScratch } from "@/game/core/render/instancing/transformScratch";
import type { Game } from "@/game/state/game";
import {
    getFelledTrees,
    getForestTrees,
    getTreeRegrowProgress,
} from "@/game/features/terrain/forestState";
import { FOREST_TREES, TREE_MODELS } from "./forestPieces";

/**
 * A sapling of the felled tree's own kind grows out of its stump while it waits to grow back:
 * a sprout on top of the stump at first, a small tree at the end (the size a regrown tree springs
 * up from, `LooseTreeViews`).
 */
const SAPLING = {
    from: 0.08,
    to: 0.5,
    /** The stump's top, at size 1 (Forest's `STUMP.height`), where the sprout starts. */
    stumpTop: 0.38,
} as const;
/** Most saplings drawn per kind of tree. */
const MAX_PER_MODEL = 64;

/** Growing saplings on the stumps: one instanced draw call per kind of tree. */
export function Saplings({ game, level }: { game: Game; level: MapLevel }) {
    const { nodes } = useProps();
    const meshes = useRef<(InstancedMesh | null)[]>([]);
    const countsRef = useRef(new Uint16Array(TREE_MODELS.length));
    const scratch = useMemo(() => createTransformScratch(), []);
    const models = useMemo(() => TREE_MODELS.map((id) => getPropMesh(nodes, id)), [nodes]);

    useFrame(() => {
        const counts = countsRef.current;
        counts.fill(0);
        const trees = getForestTrees(game);
        const pieces = FOREST_TREES[level];
        for (const index of getFelledTrees(game)) {
            const tree = trees[index];
            const piece = pieces[index];
            if (!tree || !piece) continue;
            const kind = TREE_MODELS.indexOf(piece.id as (typeof TREE_MODELS)[number]);
            const mesh = meshes.current[kind];
            const model = models[kind];
            const count = counts[kind] ?? 0;
            if (!mesh || !model || count >= MAX_PER_MODEL) continue;
            const p = getTreeRegrowProgress(game, index);
            // Eased so it shoots up early, then fills out.
            const grown = 1 - (1 - p) * (1 - p);
            const size = tree.size * (SAPLING.from + (SAPLING.to - SAPLING.from) * grown);
            scratch.position.set(tree.x, SAPLING.stumpTop * tree.size * (1 - grown), tree.z);
            scratch.euler.set(0, piece.rotation ?? 0, 0);
            scratch.quaternion.setFromEuler(scratch.euler);
            scratch.scale.setScalar(size);
            scratch.matrix
                .compose(scratch.position, scratch.quaternion, scratch.scale)
                .multiply(model.matrix);
            mesh.setMatrixAt(count, scratch.matrix);
            counts[kind] = count + 1;
        }
        for (let kind = 0; kind < TREE_MODELS.length; kind++) {
            const mesh = meshes.current[kind];
            if (!mesh) continue;
            showInstances(mesh, counts[kind] ?? 0);
        }
    });

    return (
        <>
            {models.map((model, kind) => (
                <instancedMesh
                    key={TREE_MODELS[kind]}
                    ref={(mesh) => {
                        meshes.current[kind] = mesh;
                    }}
                    args={[model.geometry, instancedMaterial(model.material), MAX_PER_MODEL]}
                    castShadow
                    customDepthMaterial={SHADOW_MATERIALS.instanced}
                    receiveShadow
                    frustumCulled={false}
                />
            ))}
        </>
    );
}
