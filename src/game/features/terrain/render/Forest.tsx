"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { CylinderGeometry, type Group, type InstancedMesh, MeshStandardMaterial } from "three";
import type { MapLevel } from "@/game/content/mapLevels";
import { MergedProps, type PropPiece } from "@/game/core/render/MergedProps";
import { Prop } from "@/game/core/render/Prop";
import { createTransformScratch } from "@/game/core/render/transformScratch";
import { hashNoise } from "@/game/core/random/hashNoise";
import type { Game } from "@/game/state/game";
import { getForestTrees, getForestVersion, isTreeStanding } from "../forestState";
import { MAP_SHAPES } from "../mapShapes";

const TREE_MODELS = ["tree-snow-a", "tree-snow-b", "tree-snow-c"] as const;

/**
 * Trees are merged in squares this big: each square is culled off screen on its own, and has
 * its own see-through cut, so only the trees hiding the player open up. Felling a tree re-merges
 * only its square.
 */
const CHUNK_SIZE = 16;

function hash(n: number): number {
    return hashNoise(n, 41.3, 289.1);
}

/** The level's trees (mapShapes.ts) as props, by tree index. */
function forestTrees(level: MapLevel): PropPiece[] {
    return MAP_SHAPES[level].trees.map((tree, i): PropPiece => ({
        id: TREE_MODELS[Math.floor(hash(i) * TREE_MODELS.length)] ?? TREE_MODELS[0],
        x: tree.x,
        z: tree.z,
        rotation: hash(i + 0.5) * Math.PI * 2,
        scale: tree.size,
    }));
}

/** Every tree of each level (for the reveal, which pops them up one by one, and falling trees). */
export const FOREST_TREES: { readonly [L in MapLevel]: readonly PropPiece[] } = {
    1: forestTrees(1),
    2: forestTrees(2),
};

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

/** The square's standing trees, as a key that changes only when one of them falls or regrows. */
function standingKey(game: Game, chunk: Chunk): string {
    let key = "";
    for (const tree of chunk) key += isTreeStanding(game, tree) ? "1" : "0";
    return key;
}

/** A square of standing trees, re-merged when one of its trees falls or grows back. */
function ForestChunk({ game, level, chunk }: { game: Game; level: MapLevel; chunk: Chunk }) {
    const [standing, setStanding] = useState(() => standingKey(game, chunk));
    useEffect(() => {
        const update = ({ tree }: { tree: number }) => {
            if (chunk.includes(tree)) setStanding(standingKey(game, chunk));
        };
        const offFelled = game.events.on("treeFelled", update);
        const offRegrown = game.events.on("treeRegrown", update);
        return () => {
            offFelled();
            offRegrown();
        };
    }, [game, chunk]);
    const pieces = useMemo(() => {
        const trees = FOREST_TREES[level];
        const kept: PropPiece[] = [];
        chunk.forEach((tree, i) => {
            const piece = trees[tree];
            if (piece && standing[i] === "1") kept.push(piece);
        });
        return kept;
    }, [level, chunk, standing]);
    if (pieces.length === 0) return null;
    return <MergedProps pieces={pieces} seeThrough />;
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
            scratch.euler.set(0, hash(i + 0.5) * Math.PI * 2, 0);
            scratch.quaternion.setFromEuler(scratch.euler);
            scratch.scale.set(STUMP.radius * size, STUMP.height * size, STUMP.radius * size);
            scratch.matrix.compose(scratch.position, scratch.quaternion, scratch.scale);
            w.setMatrixAt(count, scratch.matrix);
            s.setMatrixAt(count, scratch.matrix);
            count++;
        }
        w.count = s.count = count;
        w.instanceMatrix.needsUpdate = s.instanceMatrix.needsUpdate = true;
    });
    return (
        <>
            <instancedMesh
                ref={wood}
                args={[woodGeometry, woodMaterial, MAX_STUMPS]}
                castShadow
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

/** A felled tree topples away from the player, then sinks into the snow. */
const FALL = {
    seconds: 0.65,
    angle: Math.PI / 2 - 0.08,
    sinkSeconds: 0.45,
    sinkDepth: 1.2,
} as const;
/** Trees falling at once; a new fall takes over the oldest. */
const FALL_SLOTS = 3;

interface Fall {
    tree: number;
    /** When it started falling (`performance.now()` seconds); past the end it is hidden. */
    startedAt: number;
    /** Heading the tree falls towards (away from the player). */
    heading: number;
}

const nowSeconds = () => performance.now() / 1000;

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
        y.visible = fall.tree >= 0 && age < FALL.seconds + FALL.sinkSeconds;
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
        const sinking = Math.max(age - FALL.seconds, 0) / FALL.sinkSeconds;
        y.position.set(piece.x, -FALL.sinkDepth * sinking * sinking, piece.z);
        y.rotation.y = fall.heading;
        // Slow to start, then crashing down: the angle grows with the square of time.
        t.rotation.x = FALL.angle * falling * falling;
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
    return (
        <group>
            {chunks.map((chunk, i) => (
                <ForestChunk key={`${level}-${i}`} game={game} level={level} chunk={chunk} />
            ))}
            <Stumps game={game} />
            <FallingTrees game={game} level={level} />
        </group>
    );
}
