"use client";

import { useCallback } from "react";
import { ImpactFlashes, type SpawnFlash } from "@/game/core/render/effects/ImpactFlashes";
import { RewardTally } from "@/game/core/render/labels/RewardTally";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getForestTrees } from "@/game/features/terrain";
import type { SceneProps } from "@/game/state/game";
import type { GameEvents } from "@/game/state/gameEvents";

const FLASH_COUNT = 20;
const FLASH_SECONDS = 0.19;
/** Height on the trunk where the axes bite. */
const BITE_HEIGHT = 1;

/** Every trunk gets its own flash, but rapid player rewards bounce one running total. */
export function AxeImpacts({ game, clock }: SceneProps) {
    const flashHits = useCallback(
        (spawn: SpawnFlash) => {
            const hit = ({ tree, fromX, fromZ }: GameEvents["treeChopHit"], size: number) => {
                const t = getForestTrees(game)[tree];
                if (!t) return;
                const dx = fromX - t.x;
                const dz = fromZ - t.z;
                const distance = Math.hypot(dx, dz) || 1;
                const near = Math.min(0.75 * t.size, Math.max(0, distance - 1.45)) / distance;
                spawn(t.x + dx * near, BITE_HEIGHT, t.z + dz * near, Math.atan2(dx, dz), size);
            };
            const offHit = game.events.on("treeChopHit", (event) => hit(event, 0.9));
            const offFall = game.events.on("treeFelled", (event) => hit(event, 1.45));
            return () => {
                offHit();
                offFall();
            };
        },
        [game],
    );
    const rewardLogs = useCallback(
        (reward: (amount: number) => void) => {
            const offFall = game.events.on("treeFelled", (event) => {
                if (event.inventory === PLAYER_INVENTORY) reward(event.amount);
            });
            const offPickup = game.events.on("logPickedUp", () => reward(1));
            return () => {
                offFall();
                offPickup();
            };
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
        </>
    );
}
