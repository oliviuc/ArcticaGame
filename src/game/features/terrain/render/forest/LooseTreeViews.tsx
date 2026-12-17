"use client";

import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import type { MapLevel } from "@/game/content/mapLevels";
import { MergedProps, type PropPiece } from "@/game/core/render/models/MergedProps";
import type { Game } from "@/game/state/game";
import { FOREST_TREES, TREE_MODELS } from "./forestPieces";
import {
    dropLooseTree,
    GROW_SECONDS,
    growLooseTree,
    hitLooseTree,
    LOOSE_SLOTS,
    nowSeconds,
    stepLooseTrees,
    type LooseTrees,
} from "./looseTrees";

/** How a chopped tree reacts to each axe hit, and how a regrown one springs up. */
const MOTION = {
    hit: {
        /** It is knocked away from the axe and rocks back, dying out; harder with every hit. */
        swing: 0.2,
        swingPerHit: 0.07,
        swingSpeed: 26,
        swingDamping: 6.5,
        /** It gives a little more with every hit, leaning away (the fall starts from there). */
        leanPerHit: 0.085,
        maxLean: 0.2,
        /** A squash down and out at the hit. */
        squash: 0.2,
        squashDamping: 11,
        /** The whole crown shudders sideways for an instant. */
        shiver: 0.07,
        shiverSpeed: 70,
        shiverDamping: 13,
    },
    grow: {
        /** From the sapling's size (`Saplings`) up to full size, overshooting and settling. */
        from: 0.5,
        damping: 5.5,
        speed: 10,
    },
} as const;

/** Each model once, at the origin, so a loose tree is merged and see-through like its square. */
const MODEL_PIECES: Readonly<Record<string, readonly PropPiece[]>> = Object.fromEntries(
    TREE_MODELS.map((id) => [id, [{ id, x: 0, z: 0 }]]),
);

interface LooseTreeViewProps {
    readonly level: MapLevel;
    readonly loose: LooseTrees;
    readonly index: number;
}

/** One loose slot's tree: rocking under the axe, or springing up as it grows back. */
function LooseTreeView({ level, loose, index }: LooseTreeViewProps) {
    const base = useRef<Group>(null);
    const tilt = useRef<Group>(null);
    const body = useRef<Group>(null);
    const models = useRef<(Group | null)[]>([]);
    const shown = useRef(-1);
    useFrame(() => {
        const b = base.current;
        const t = tilt.current;
        const m = body.current;
        const slot = loose.slots[index];
        if (!b || !t || !m || !slot) return;
        const piece = slot.tree >= 0 ? FOREST_TREES[level][slot.tree] : undefined;
        b.visible = piece !== undefined;
        if (!piece) {
            shown.current = -1;
            return;
        }
        if (shown.current !== slot.tree) {
            shown.current = slot.tree;
            models.current.forEach((model, i) => {
                if (model) model.visible = TREE_MODELS[i] === piece.id;
            });
        }
        const now = nowSeconds();
        const size = typeof piece.scale === "number" ? piece.scale : 1;
        b.position.set(piece.x, 0, piece.z);
        if (slot.kind === "chop") {
            const { hit } = MOTION;
            const since = now - slot.hitAt;
            const reach = hit.swing + hit.swingPerHit * Math.min(slot.hits, 3);
            // Knocked away at once (a cosine, so the blow shows on the frame it lands).
            const swing =
                reach * Math.exp(-since * hit.swingDamping) * Math.cos(since * hit.swingSpeed);
            const lean = Math.min(slot.hits * hit.leanPerHit, hit.maxLean);
            const squash = hit.squash * Math.exp(-since * hit.squashDamping);
            b.rotation.y = slot.awayHeading;
            t.rotation.x = lean + swing;
            t.rotation.z =
                hit.shiver *
                Math.exp(-since * hit.shiverDamping) *
                Math.sin(since * hit.shiverSpeed);
            m.scale.set(size * (1 + squash * 0.6), size * (1 - squash), size * (1 + squash * 0.6));
        } else {
            const { grow } = MOTION;
            const age = Math.min(now - slot.startedAt, GROW_SECONDS);
            const spring = Math.exp(-age * grow.damping) * Math.cos(age * grow.speed);
            const scale = 1 - (1 - grow.from) * spring;
            b.rotation.y = 0;
            t.rotation.set(0, 0, 0);
            m.scale.set(size * scale, size * scale, size * scale);
        }
        // The model keeps its own turn, whichever way the tree leans.
        m.rotation.y = (piece.rotation ?? 0) - b.rotation.y;
    });
    return (
        <group ref={base} visible={false}>
            <group ref={tilt}>
                <group ref={body}>
                    {TREE_MODELS.map((id, i) => (
                        <group
                            key={id}
                            ref={(model) => {
                                models.current[i] = model;
                            }}
                        >
                            <MergedProps pieces={MODEL_PIECES[id] ?? []} seeThrough />
                        </group>
                    ))}
                </group>
            </group>
        </group>
    );
}

/**
 * Trees out of their squares for a moment (looseTrees.ts): taken out at the first axe hit,
 * dropped as they fall (the falling copy takes over), and sprung up as they grow back.
 */
export function LooseTreeViews({
    game,
    level,
    loose,
}: {
    game: Game;
    level: MapLevel;
    loose: LooseTrees;
}) {
    useEffect(() => {
        const offHit = game.events.on("treeChopHit", ({ tree, fromX, fromZ }) => {
            const piece = FOREST_TREES[level][tree];
            if (piece) hitLooseTree(loose, tree, Math.atan2(piece.x - fromX, piece.z - fromZ));
        });
        const offFelled = game.events.on("treeFelled", ({ tree }) => dropLooseTree(loose, tree));
        const offRegrown = game.events.on("treeRegrown", ({ tree }) => growLooseTree(loose, tree));
        return () => {
            offHit();
            offFelled();
            offRegrown();
        };
    }, [game, level, loose]);
    useFrame(() => stepLooseTrees(loose, nowSeconds()));
    return (
        <>
            {Array.from({ length: LOOSE_SLOTS }, (_, i) => (
                <LooseTreeView key={i} level={level} loose={loose} index={i} />
            ))}
        </>
    );
}
