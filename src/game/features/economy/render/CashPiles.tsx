"use client";

import { useMemo } from "react";
import { useStore } from "zustand";
import { CASH_PILE_IDS, cashPilePosition, type CashPileId } from "@/game/content/cashPiles";
import type { MapLevel } from "@/game/content/mapLevels";
import { recordFrom } from "@/game/core/records";
import { formatNumber } from "@/game/core/i18n/i18n";
import { CASH_BUNDLE, getCashBundle } from "@/game/core/render/models/cashVisuals";
import { UnitStack, type StackUnit } from "@/game/core/render/stacks/UnitStack";
import { useLiveText } from "@/game/core/render/labels/useLiveText";
import { WorldLabel } from "@/game/core/render/labels/WorldLabel";
import { CashIcon } from "@/game/core/ui/CashIcon";
import { getPileCash } from "@/game/features/economy";
import { getMapLevel, moveWithMap, type MapPlaces } from "@/game/features/terrain";
import { SquashGroup } from "@/game/core/render/motion/SquashGroup";
import type { SceneProps } from "@/game/state/game";
import { bundlesFor, CASH_PILE_VISUAL, MAX_PILE_BUNDLES } from "./cashPileVisuals";

function PileLabel({ game, pile }: Pick<SceneProps, "game"> & { pile: CashPileId }) {
    const amount = () => getPileCash(game.store.getState(), pile);
    const text = useLiveText(amount, formatNumber);
    return (
        <WorldLabel y={CASH_PILE_VISUAL.labelHeight} isVisible={() => amount() > 0}>
            <div className="label-chip cash-chip">
                <CashIcon />
                <span ref={text} />
            </div>
        </WorldLabel>
    );
}

/** Where each pile stands at each map level (it moves with the market). */
const PILE_PLACES = recordFrom(
    CASH_PILE_IDS,
    (pile): MapPlaces =>
        (level: MapLevel) =>
            cashPilePosition(level, pile),
);

/**
 * Uncollected money at each business: a stack of bundles that grows with sales, and its amount.
 * When the map grows and a pile moves, it squashes away and springs up at its new place.
 */
export function CashPiles({ game, clock }: SceneProps) {
    const unit = useMemo<StackUnit>(() => {
        const { geometry, material } = getCashBundle();
        return {
            geometry,
            material,
            flat: [0, 0, 0],
            thickness: CASH_BUNDLE.height * CASH_PILE_VISUAL.bundleScale,
            scale: CASH_PILE_VISUAL.bundleScale,
        };
    }, []);
    const level = useStore(game.store, getMapLevel);
    return (
        <group>
            {CASH_PILE_IDS.map((pile) => {
                const { x, z } = cashPilePosition(level, pile);
                return (
                    <SquashGroup
                        key={pile}
                        x={x}
                        z={z}
                        move={(out) => moveWithMap(game, clock.alpha, PILE_PLACES[pile], out)}
                    >
                        <UnitStack
                            unit={unit}
                            capacity={MAX_PILE_BUNDLES}
                            layout={CASH_PILE_VISUAL.layout}
                            count={() => bundlesFor(getPileCash(game.store.getState(), pile))}
                            castShadow={CASH_PILE_VISUAL.castShadow}
                        />
                        <PileLabel game={game} pile={pile} />
                    </SquashGroup>
                );
            })}
        </group>
    );
}
