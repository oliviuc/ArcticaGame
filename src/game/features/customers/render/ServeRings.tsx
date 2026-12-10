"use client";

import { BALANCE } from "@/game/content/balance";
import { BOOTH_IDS, BOOTH_TYPE } from "@/game/content/buildings";
import { ProgressRing } from "@/game/core/render/ProgressRing";
import { getBoothPoints, isBoothBuilt, isBoothOperated } from "@/game/features/marketplace";
import type { SceneProps } from "@/game/state/game";
import { getServeProgress, isBoothServing } from "@/game/features/customers";

const STEP_SECONDS = 1 / BALANCE.simulation.stepsPerSecond;
const RING = { inner: 1.0, outer: 1.28, color: "#5ee38a" } as const;

/**
 * A ring around the spot whoever runs each booth stands on (a hired salesperson or the
 * player): it fills clockwise with each transaction, so selling reads as loading.
 */
export function ServeRings({ game, clock }: SceneProps) {
    return (
        <group>
            {BOOTH_IDS.map((booth) => {
                const { operator } = getBoothPoints(booth);
                return (
                    <ProgressRing
                        key={booth}
                        x={operator.x}
                        z={operator.z}
                        {...RING}
                        progress={() => {
                            if (!isBoothBuilt(game.store.getState(), booth)) return null;
                            if (!isBoothOperated(game, booth)) return null;
                            if (!isBoothServing(game, booth)) return 0;
                            // Between steps the ring keeps filling, so it never stutters.
                            return (
                                getServeProgress(game, booth) +
                                (clock.alpha * STEP_SECONDS) / BOOTH_TYPE.transactionSeconds
                            );
                        }}
                    />
                );
            })}
        </group>
    );
}
