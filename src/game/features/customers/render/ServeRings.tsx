"use client";

import { useStore } from "zustand";
import { BOOTH_IDS, BOOTH_TYPE } from "@/game/content/buildings";
import { MARKER_COLORS } from "@/game/core/render/ground/groundMarkers";
import { progressBetweenSteps } from "@/game/core/render/motion/interpolate";
import { ProgressRing } from "@/game/core/render/ground/ProgressRing";
import { getServeProgress, isBoothServing } from "@/game/features/customers";
import { getBoothPoints, isBoothBuilt, isBoothOperated } from "@/game/features/marketplace";
import { getMapLevel } from "@/game/features/terrain";
import type { SceneProps } from "@/game/state/game";

/** Wide enough to show around the counter's front edge. */
const RING = { inner: 1.0, outer: 1.28 } as const;

/**
 * A ring around the spot whoever runs each booth stands on (a hired salesperson or the
 * player): it fills clockwise with each transaction, so selling reads as loading.
 */
export function ServeRings({ game, clock }: SceneProps) {
    const level = useStore(game.store, getMapLevel);
    return (
        <group>
            {BOOTH_IDS.map((booth) => {
                const { operator } = getBoothPoints(level, booth);
                return (
                    <ProgressRing
                        key={booth}
                        x={operator.x}
                        z={operator.z}
                        {...RING}
                        color={MARKER_COLORS.sell}
                        progress={() => {
                            if (!isBoothBuilt(game.store.getState(), booth)) return null;
                            if (!isBoothOperated(game, booth)) return null;
                            if (!isBoothServing(game, booth)) return 0;
                            return progressBetweenSteps(
                                getServeProgress(game, booth),
                                BOOTH_TYPE.transactionSeconds,
                                clock.alpha,
                            );
                        }}
                    />
                );
            })}
        </group>
    );
}
