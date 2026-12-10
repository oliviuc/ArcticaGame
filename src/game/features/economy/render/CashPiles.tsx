"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { CASH_PILE_IDS, CASH_PILES, type CashPileId } from "@/game/content/cashPiles";
import { formatNumber, i18n } from "@/game/core/i18n/i18n";
import { CASH_BUNDLE, getCashBundle } from "@/game/core/render/cashVisuals";
import { UnitStack, type StackUnit } from "@/game/core/render/UnitStack";
import { WorldLabel } from "@/game/core/render/WorldLabel";
import { CashIcon } from "@/game/core/ui/CashIcon";
import type { Game, SceneProps } from "@/game/state/game";
import { getPileCash } from "../cashPiles";
import { bundlesFor, CASH_PILE_VISUAL, MAX_PILE_BUNDLES } from "./cashRenderConfig";

function PileLabel({ game, pile }: { game: Game; pile: CashPileId }) {
    const text = useRef<HTMLSpanElement>(null);
    const last = useRef({ amount: -1, language: "" });
    useFrame(() => {
        const amount = getPileCash(game.store.getState(), pile);
        const { language } = i18n;
        if (!text.current) return;
        if (amount === last.current.amount && language === last.current.language) return;
        last.current.amount = amount;
        last.current.language = language;
        text.current.textContent = formatNumber(amount);
    });
    return (
        <WorldLabel
            y={CASH_PILE_VISUAL.labelHeight}
            isVisible={() => getPileCash(game.store.getState(), pile) > 0}
        >
            <div className="label-chip cash-chip">
                <CashIcon />
                <span ref={text} />
            </div>
        </WorldLabel>
    );
}

/** Uncollected money at each business: a stack of bundles that grows with sales, and its amount. */
export function CashPiles({ game }: SceneProps) {
    const unit = useMemo<StackUnit>(() => {
        const { geometry, material } = getCashBundle();
        return { geometry, material, flat: [0, 0, 0], thickness: CASH_BUNDLE.height };
    }, []);
    return (
        <group>
            {CASH_PILE_IDS.map((pile) => {
                const { x, z } = CASH_PILES[pile].position;
                return (
                    <group key={pile} position={[x, 0, z]}>
                        <UnitStack
                            unit={unit}
                            capacity={MAX_PILE_BUNDLES}
                            layout={CASH_PILE_VISUAL.layout}
                            count={() => bundlesFor(getPileCash(game.store.getState(), pile))}
                            castShadow={CASH_PILE_VISUAL.castShadow}
                        />
                        <PileLabel game={game} pile={pile} />
                    </group>
                );
            })}
        </group>
    );
}
