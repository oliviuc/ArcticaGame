"use client";

import { useCallback, useEffect } from "react";
import { hitStop } from "@/game/core/loop/hitStop";
import { shakeCamera } from "@/game/core/render/camera/cameraShake";
import { ImpactFlashes, type SpawnFlash } from "@/game/core/render/effects/ImpactFlashes";
import { RewardTally } from "@/game/core/render/labels/RewardTally";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getForestTrees } from "@/game/features/terrain";
import type { SceneProps } from "@/game/state/game";
import type { GameEvents } from "@/game/state/gameEvents";
import { AxeSweep } from "./AxeSweep";

const FLASH_COUNT = 24;
const FLASH_SECONDS = 0.2;
/** The flash at the cut: each blow's is bigger than the last, the felling one biggest. */
const FLASH_SIZE = { first: 0.95, perHit: 0.3, fell: 2.1 } as const;
/**
 * The weight of the player's own blows (never a lumberjack's): the game holds still for an
 * instant (seconds) and the camera is knocked (0..1), more with every blow on a tree, most as it
 * comes down; a golden pine's fall hits hardest.
 */
const WEIGHT = {
    hit: { stop: 0.026, stopPerHit: 0.012, shake: 0.17, shakePerHit: 0.05 },
    fell: { stop: 0.075, shake: 0.4 },
    golden: { stop: 0.09, shake: 0.62 },
} as const;
/** Height on the trunk where the axes bite. */
const BITE_HEIGHT = 1;

type Cut = Pick<GameEvents["treeChopHit"], "tree" | "fromX" | "fromZ">;

/**
 * Every trunk gets its own flash, the player's swing its slash, hit stop and camera knock, and
 * the logs flying into their bag one bouncing running total.
 */
export function AxeImpacts({ game, clock }: SceneProps) {
    useEffect(() => {
        const offHit = game.events.on("treeChopHit", ({ inventory, hit }) => {
            if (inventory !== PLAYER_INVENTORY) return;
            hitStop(WEIGHT.hit.stop + WEIGHT.hit.stopPerHit * hit);
            shakeCamera(WEIGHT.hit.shake + WEIGHT.hit.shakePerHit * hit);
        });
        const offFell = game.events.on("treeFelled", ({ inventory, golden }) => {
            if (inventory !== PLAYER_INVENTORY) return;
            const weight = golden ? WEIGHT.golden : WEIGHT.fell;
            hitStop(weight.stop);
            shakeCamera(weight.shake);
        });
        return () => {
            offHit();
            offFell();
        };
    }, [game]);
    const flashHits = useCallback(
        (spawn: SpawnFlash) => {
            const hit = ({ tree, fromX, fromZ }: Cut, size: number) => {
                const t = getForestTrees(game)[tree];
                if (!t) return;
                const dx = fromX - t.x;
                const dz = fromZ - t.z;
                const distance = Math.hypot(dx, dz) || 1;
                const near = Math.min(0.75 * t.size, Math.max(0, distance - 1.45)) / distance;
                spawn(t.x + dx * near, BITE_HEIGHT, t.z + dz * near, Math.atan2(dx, dz), size);
            };
            const offHit = game.events.on("treeChopHit", (event) =>
                hit(event, FLASH_SIZE.first + FLASH_SIZE.perHit * (event.hit - 1)),
            );
            const offFall = game.events.on("treeFelled", (event) => hit(event, FLASH_SIZE.fell));
            return () => {
                offHit();
                offFall();
            };
        },
        [game],
    );
    const rewardLogs = useCallback(
        (reward: (amount: number) => void) => {
            // The player's logs all come in off the snow, one by one.
            return game.events.on("lootPickedUp", ({ resource }) => {
                if (resource === "log") reward(1);
            });
        },
        [game],
    );

    return (
        <>
            <ImpactFlashes
                game={game}
                clock={clock}
                subscribe={flashHits}
                count={FLASH_COUNT}
                seconds={FLASH_SECONDS}
            />
            <RewardTally game={game} clock={clock} resource="log" subscribe={rewardLogs} />
            <AxeSweep game={game} />
        </>
    );
}
