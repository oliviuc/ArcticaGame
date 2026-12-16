"use client";

import { useEffect, useMemo } from "react";
import { BALANCE } from "@/game/content/balance";
import { WORKERS, WORKER_IDS } from "@/game/content/workers";
import { AXE_MODEL, createAxeGeometry, getAxeMesh } from "@/game/core/render/characters/axeModel";
import type { Mover } from "@/game/core/movement/mover";
import { lerp } from "@/game/core/render/motion/interpolate";
import { SwingingTools, type ToolSwing } from "@/game/core/render/tools/SwingingTools";
import { workerInventoryId } from "@/game/features/inventory";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getForestTrees } from "@/game/features/terrain";
import type { Game, SceneProps } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";
import type { TreeChop } from "@/game/state/gameWorld";
import { getTreeChops, isTreeChopActive } from "@/game/features/gathering/chopping";

const { chopHits } = BALANCE.forest;
/** Where on the trunk the axe bites: this high, on the side facing the chopper. */
const BITE_HEIGHT = 1;
const LUMBERJACKS = WORKER_IDS.filter((id) => WORKERS[id].type === "lumberjack");
const OWNERS: readonly InventoryId[] = [PLAYER_INVENTORY, ...LUMBERJACKS.map(workerInventoryId)];

/** The tree `inventory`'s axe is chopping right now, or null. */
function findChop(game: Game, inventory: InventoryId): TreeChop | null {
    for (const chop of getTreeChops(game)) {
        if (chop.inventory === inventory && isTreeChopActive(game, chop)) return chop;
    }
    return null;
}

/** The hired lumberjack `id` (gathering reads the world, not the staff feature that steers them). */
function findLumberjack(game: Game, id: string | undefined): Mover | null {
    for (const worker of game.world.staff.workers) {
        if (worker.id === id) return worker;
    }
    return null;
}

/**
 * One big axe each for the player and every lumberjack: it springs out of their shoulder only
 * while a tree is in reach, rears back and chops into the trunk `chopHits` times, its last blow
 * felling the tree, then tucks away again. One instanced draw call for all of them.
 */
export function ChoppingAxes({ game, clock }: SceneProps) {
    const geometry = useMemo(() => createAxeGeometry("orbit"), []);
    useEffect(() => () => geometry.dispose(), [geometry]);

    const read = (index: number, out: ToolSwing) => {
        const inventory = OWNERS[index];
        if (!inventory) return;
        const chop = findChop(game, inventory);
        const tree = chop && getForestTrees(game)[chop.tree];
        if (!chop || !tree) return;
        const mover =
            index === 0 ? game.world.player : findLumberjack(game, LUMBERJACKS[index - 1]);
        if (!mover) return;
        out.fromX = lerp(mover.prevX, mover.x, clock.alpha);
        out.fromZ = lerp(mover.prevZ, mover.z, clock.alpha);
        const dx = out.fromX - tree.x;
        const dz = out.fromZ - tree.z;
        const distance = Math.hypot(dx, dz) || 1;
        out.targetX = tree.x + (dx / distance) * tree.radius;
        out.targetZ = tree.z + (dz / distance) * tree.radius;
        out.targetY = BITE_HEIGHT;
        // Each blow lands as the cut crosses the next share of the tree.
        const hits = (chop.progress + chop.rate * clock.alpha) * chopHits;
        out.phase = hits - Math.floor(hits);
        out.active = true;
    };

    return (
        <SwingingTools
            name="Axes"
            geometry={geometry}
            material={getAxeMesh().material}
            reach={AXE_MODEL.head.y}
            swingers={OWNERS.length}
            read={read}
            scale={1.25}
        />
    );
}
