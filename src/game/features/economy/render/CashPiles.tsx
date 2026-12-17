"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import type { Group } from "three";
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
import type { Game, SceneProps } from "@/game/state/game";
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

/** Makes a pile jump whenever money lands on it: stretched up, then settling with a wobble. */
function PileBounce({
    game,
    pile,
    children,
}: {
    game: Game;
    pile: CashPileId;
    children: ReactNode;
}) {
    const group = useRef<Group>(null);
    const age = useRef(Infinity);
    useEffect(
        () =>
            game.events.on("cashDeposited", (deposit) => {
                if (deposit.pile === pile) age.current = 0;
            }),
        [game, pile],
    );
    useFrame((_, delta) => {
        const { stretch, seconds } = CASH_PILE_VISUAL.bounce;
        if (!group.current || age.current > seconds) return;
        age.current += delta;
        const t = Math.min(age.current / seconds, 1);
        const kick = Math.cos(t * Math.PI * 2.5) * (1 - t) ** 2 * stretch;
        group.current.scale.set(1 - kick * 0.5, 1 + kick, 1 - kick * 0.5);
    });
    return <group ref={group}>{children}</group>;
}

/** Where each pile stands at each map level (it moves with the market). */
const PILE_PLACES = recordFrom(
    CASH_PILE_IDS,
    (pile): MapPlaces =>
        (level: MapLevel) =>
            cashPilePosition(level, pile),
);

/**
 * Uncollected money at each business: a fat stack of bundles that grows with sales and jumps as
 * each payment lands, and its amount.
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
                        <PileBounce game={game} pile={pile}>
                            <UnitStack
                                unit={unit}
                                capacity={MAX_PILE_BUNDLES}
                                layout={CASH_PILE_VISUAL.layout}
                                count={() => bundlesFor(getPileCash(game.store.getState(), pile))}
                                castShadow={CASH_PILE_VISUAL.castShadow}
                            />
                        </PileBounce>
                        <PileLabel game={game} pile={pile} />
                    </SquashGroup>
                );
            })}
        </group>
    );
}
