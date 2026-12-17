"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { CylinderGeometry, MeshStandardMaterial, type Group, type InstancedMesh } from "three";
import type { MapLevel } from "@/game/content/mapLevels";
import { MergedProps } from "@/game/core/render/models/MergedProps";
import { Prop } from "@/game/core/render/models/Prop";
import { createTransformScratch } from "@/game/core/render/instancing/transformScratch";
import type { Game } from "@/game/state/game";
import {
    getForestTrees,
    getForestVersion,
    isTreeStanding,
} from "@/game/features/terrain/forestState";
import { FALL, FOREST_TREES, TREE_MODELS, treeHash } from "./forestPieces";
import { boundInstances, showInstances } from "@/game/core/render/instancing/instances";
import { SHADOW_MATERIALS } from "@/game/core/render/instancing/shadowMaterials";
import { ForestFx } from "./ForestFx";
import { GoldenPines } from "./GoldenPines";
import { LooseTreeViews } from "./LooseTreeViews";
import { createLooseTrees, isTreeLoose, nowSeconds, type LooseTrees } from "./looseTrees";
import { Saplings } from "./Saplings";

/**
 * Trees are merged in squares this big: each square is culled off screen on its own, and has
 * its own see-through cut, so only the trees hiding the player open up. Felling a tree only
 * blanks its triangles in its square, instead of merging the square again and rebuilding its
 * ray-test tree and see-through materials at every chop.
 */
const CHUNK_SIZE = 16;

/** One square of trees, by tree index. */
type Chunk = readonly number[];

function chunkTrees(level: MapLevel): Chunk[] {
    const chunks = new Map<string, number[]>();
    FOREST_TREES[level].forEach((piece, index) => {
        const key = `${Math.floor(piece.x / CHUNK_SIZE)},${Math.floor(piece.z / CHUNK_SIZE)}`;
        const chunk = chunks.get(key);
        if (chunk) chunk.push(index);
        else chunks.set(key, [index]);
    });
    return [...chunks.values()];
}

const FOREST_CHUNKS: { readonly [L in MapLevel]: readonly Chunk[] } = {
    1: chunkTrees(1),
    2: chunkTrees(2),
};

/**
 * The square's still standing trees (not felled, not drawn loose), as a key that changes only
 * when one of them falls, grows back, or comes loose to move.
 */
function standingKey(game: Game, loose: LooseTrees, chunk: Chunk): string {
    let key = "";
    for (const tree of chunk) {
        key += isTreeStanding(game, tree) && !isTreeLoose(loose, tree) ? "1" : "0";
    }
    return key;
}

interface ForestChunkProps {
    readonly game: Game;
    readonly level: MapLevel;
    readonly chunk: Chunk;
    readonly loose: LooseTrees;
}

/** A square of standing trees; one that falls, regrows or moves is hidden or shown in it. */
function ForestChunk({ game, level, chunk, loose }: ForestChunkProps) {
    const [standing, setStanding] = useState(() => standingKey(game, loose, chunk));
    useEffect(() => {
        const update = () => setStanding(standingKey(game, loose, chunk));
        const onTree = ({ tree }: { tree: number }) => {
            if (chunk.includes(tree)) update();
        };
        const offFelled = game.events.on("treeFelled", onTree);
        const offRegrown = game.events.on("treeRegrown", onTree);
        loose.listeners.add(update);
        return () => {
            offFelled();
            offRegrown();
            loose.listeners.delete(update);
        };
    }, [game, chunk, loose]);
    // Merged once with all its trees; a felled or moving one is only hidden (no re-merge).
    const pieces = useMemo(() => {
        const trees = FOREST_TREES[level];
        return chunk.flatMap((tree) => trees[tree] ?? []);
    }, [level, chunk]);
    const shown = useMemo(
        () => chunk.flatMap((tree, i) => (FOREST_TREES[level][tree] ? [standing[i] === "1"] : [])),
        [level, chunk, standing],
    );
    return (
        <group visible={shown.includes(true)}>
            <MergedProps pieces={pieces} shown={shown} seeThrough />
        </group>
    );
}

/** Most stumps drawn at once (the oldest beyond this are left out until they regrow). */
const MAX_STUMPS = 96;
const STUMP = { radius: 0.32, height: 0.38, color: "#7a4a26", snow: "#f4f8fb" } as const;

/** Felled trees' stumps: one instanced draw call, redrawn when the forest changes. */
function Stumps({ game }: { game: Game }) {
    const wood = useRef<InstancedMesh>(null);
    const snow = useRef<InstancedMesh>(null);
    const drawn = useRef(-1);
    const scratch = useMemo(() => createTransformScratch(), []);
    const { woodGeometry, snowGeometry, woodMaterial, snowMaterial } = useMemo(
        () => ({
            woodGeometry: new CylinderGeometry(0.85, 1, 1, 7).translate(0, 0.5, 0),
            snowGeometry: new CylinderGeometry(0.8, 0.86, 0.12, 7).translate(0, 1.04, 0),
            woodMaterial: new MeshStandardMaterial({ color: STUMP.color, roughness: 1 }),
            snowMaterial: new MeshStandardMaterial({ color: STUMP.snow, roughness: 1 }),
        }),
        [],
    );
    useEffect(
        () => () => {
            woodGeometry.dispose();
            snowGeometry.dispose();
            woodMaterial.dispose();
            snowMaterial.dispose();
        },
        [woodGeometry, snowGeometry, woodMaterial, snowMaterial],
    );
    useFrame(() => {
        const version = getForestVersion(game);
        const w = wood.current;
        const s = snow.current;
        if (!w || !s || version === drawn.current) return;
        drawn.current = version;
        const trees = getForestTrees(game);
        let count = 0;
        for (let i = 0; i < trees.length && count < MAX_STUMPS; i++) {
            const tree = trees[i];
            if (!tree || isTreeStanding(game, i)) continue;
            const size = tree.size;
            scratch.position.set(tree.x, 0, tree.z);
            scratch.euler.set(0, treeHash(i + 0.5) * Math.PI * 2, 0);
            scratch.quaternion.setFromEuler(scratch.euler);
            scratch.scale.set(STUMP.radius * size, STUMP.height * size, STUMP.radius * size);
            scratch.matrix.compose(scratch.position, scratch.quaternion, scratch.scale);
            w.setMatrixAt(count, scratch.matrix);
            s.setMatrixAt(count, scratch.matrix);
            count++;
        }
        showInstances(w, count);
        showInstances(s, count);
        boundInstances(w);
        boundInstances(s);
    });
    return (
        <>
            <instancedMesh
                ref={wood}
                args={[woodGeometry, woodMaterial, MAX_STUMPS]}
                castShadow
                customDepthMaterial={SHADOW_MATERIALS.instanced}
                receiveShadow
                frustumCulled={false}
            />
            <instancedMesh
                ref={snow}
                args={[snowGeometry, snowMaterial, MAX_STUMPS]}
                receiveShadow
                frustumCulled={false}
            />
        </>
    );
}

const FALL_TOTAL = FALL.seconds + FALL.bounceSeconds + FALL.restSeconds + FALL.sinkSeconds;
/** Trees falling at once; a new fall takes over the oldest. */
const FALL_SLOTS = 16;

interface Fall {
    tree: number;
    /** When it started falling (`performance.now()` seconds); past the end it is hidden. */
    startedAt: number;
    /** Heading the tree falls towards (away from the player). */
    heading: number;
}

/** One falling tree (`falls[index]`): the felled tree's own model, tipped over, then sunk away. */
function FallingTree({
    level,
    falls,
    index,
}: {
    level: MapLevel;
    falls: RefObject<Fall[]>;
    index: number;
}) {
    const yaw = useRef<Group>(null);
    const tip = useRef<Group>(null);
    const models = useRef<(Group | null)[]>([]);
    const shown = useRef(-2);
    useFrame(() => {
        const y = yaw.current;
        const t = tip.current;
        const fall = falls.current[index];
        if (!y || !t || !fall) return;
        const age = nowSeconds() - fall.startedAt;
        y.visible = fall.tree >= 0 && age < FALL_TOTAL;
        if (!y.visible) return;
        const piece = FOREST_TREES[level][fall.tree];
        if (!piece) return;
        if (shown.current !== fall.tree) {
            shown.current = fall.tree;
            models.current.forEach((model, i) => {
                if (model) model.visible = TREE_MODELS[i] === piece.id;
            });
            const s = typeof piece.scale === "number" ? piece.scale : 1;
            for (const model of models.current) {
                model?.rotation.set(0, piece.rotation ?? 0, 0);
                model?.scale.setScalar(s);
            }
        }
        const falling = Math.min(age / FALL.seconds, 1);
        const landed = age - FALL.seconds;
        const bounce =
            landed > 0 && landed < FALL.bounceSeconds
                ? Math.sin((landed / FALL.bounceSeconds) * Math.PI) * FALL.bounce
                : 0;
        const sinkFrom = FALL.seconds + FALL.bounceSeconds + FALL.restSeconds;
        const sinking = Math.max(age - sinkFrom, 0) / FALL.sinkSeconds;
        y.position.set(piece.x, -FALL.sinkDepth * sinking * sinking, piece.z);
        y.rotation.y = fall.heading;
        // Carry the last hit's lean into the fall, hang a moment, then whip over.
        t.rotation.x = FALL.lean + (FALL.angle - FALL.lean) * falling ** FALL.whip - bounce;
        // Flat into the snow on landing (the trunk lies along the group's y), springing back.
        const squash = landed > 0 ? FALL.squash * Math.exp(-landed * FALL.squashDamping) : 0;
        t.scale.set(1 + squash * 0.6, 1 + squash * 0.15, 1 - squash);
    });
    return (
        <group ref={yaw} visible={false}>
            <group ref={tip}>
                {TREE_MODELS.map((id, i) => (
                    <group
                        key={id}
                        ref={(model) => {
                            models.current[i] = model;
                        }}
                    >
                        <Prop id={id} />
                    </group>
                ))}
            </group>
        </group>
    );
}

/** Felled trees (by the player or a lumberjack), toppling away from whoever felled them. */
function FallingTrees({ game, level }: { game: Game; level: MapLevel }) {
    const falls = useRef<Fall[]>(
        Array.from({ length: FALL_SLOTS }, () => ({ tree: -1, startedAt: 0, heading: 0 })),
    );
    useEffect(
        () =>
            game.events.on("treeFelled", ({ tree, fromX, fromZ }) => {
                const piece = FOREST_TREES[level][tree];
                if (!piece) return;
                let slot = falls.current[0];
                for (const fall of falls.current) {
                    if (slot && fall.startedAt < slot.startedAt) slot = fall;
                }
                if (!slot) return;
                slot.tree = tree;
                slot.startedAt = nowSeconds();
                slot.heading = Math.atan2(piece.x - fromX, piece.z - fromZ);
            }),
        [game, level],
    );
    return (
        <>
            {Array.from({ length: FALL_SLOTS }, (_, i) => (
                <FallingTree key={i} level={level} falls={falls} index={i} />
            ))}
        </>
    );
}

/**
 * The forest outside the fence (none at level 1): standing trees, trees falling as they are
 * felled, and stumps where they were.
 */
export function Forest({ game, level }: { game: Game; level: MapLevel }) {
    const chunks = FOREST_CHUNKS[level];
    const loose = useMemo(() => createLooseTrees(), []);
    return (
        <group>
            {chunks.map((chunk, i) => (
                <ForestChunk
                    key={`${level}-${i}`}
                    game={game}
                    level={level}
                    chunk={chunk}
                    loose={loose}
                />
            ))}
            <LooseTreeViews game={game} level={level} loose={loose} />
            <Stumps game={game} />
            <Saplings game={game} level={level} />
            <FallingTrees game={game} level={level} />
            <GoldenPines game={game} />
            <ForestFx game={game} level={level} />
        </group>
    );
}
