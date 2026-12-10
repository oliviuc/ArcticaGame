"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { PURCHASES, type PurchaseDef, type PurchaseId } from "@/game/content/purchases";
import { WORKERS } from "@/game/content/workers";
import { formatNumber, i18n, useTranslation } from "@/game/core/i18n/i18n";
import { GroundPad } from "@/game/core/render/GroundPad";
import { Prop } from "@/game/core/render/Prop";
import { WorldLabel } from "@/game/core/render/WorldLabel";
import { CashIcon } from "@/game/core/ui/CashIcon";
import { isBoothBuilt } from "@/game/features/marketplace";
import {
    getPaid,
    getRemainingCost,
    isPurchaseAvailable,
    PURCHASE_IDS,
} from "@/game/features/purchases";
import type { Game, SceneProps } from "@/game/state/game";
import { PAD_COLOR, PURCHASE_ICONS } from "./purchaseVisuals";

/** Pad title: what the purchase gets you (a worker type or a booth). */
function titleKey(def: PurchaseDef) {
    return def.effect.kind === "hire"
        ? (`workers.${WORKERS[def.effect.worker].type}` as const)
        : "booth";
}

function PadLabel({ game, purchase }: { game: Game; purchase: PurchaseId }) {
    const { t } = useTranslation();
    const def = PURCHASES[purchase];
    const price = useRef<HTMLSpanElement>(null);
    const bar = useRef<HTMLDivElement>(null);
    const card = useRef<HTMLDivElement>(null);
    const last = useRef({ remaining: -1, affordable: false, language: "" });

    useFrame(() => {
        const state = game.store.getState();
        const remaining = getRemainingCost(state, purchase);
        const affordable = state.economy.money >= remaining;
        const { language } = i18n;
        const previous = last.current;
        if (
            remaining === previous.remaining &&
            affordable === previous.affordable &&
            language === previous.language
        )
            return;
        previous.remaining = remaining;
        previous.affordable = affordable;
        previous.language = language;
        if (price.current) price.current.textContent = formatNumber(remaining);
        if (bar.current)
            bar.current.style.width = `${(getPaid(state, purchase) / def.cost) * 100}%`;
        card.current?.classList.toggle("is-affordable", affordable);
    });

    return (
        <WorldLabel y={1.9} isVisible={() => isPurchaseAvailable(game.store.getState(), purchase)}>
            <div ref={card} className="purchase-card">
                <div className="purchase-card__icon" aria-hidden>
                    {PURCHASE_ICONS[def.icon]}
                </div>
                <div className="purchase-card__body">
                    <div className="purchase-card__name">{t(titleKey(def))}</div>
                    <div className="purchase-card__price">
                        <CashIcon />
                        <span ref={price} />
                    </div>
                    <div className="purchase-card__bar">
                        <div ref={bar} className="purchase-card__fill" />
                    </div>
                </div>
            </div>
        </WorldLabel>
    );
}

/** Lumber and a sign on empty booth plots, so future booths are visible before they unlock. */
function ConstructionSite({ game, purchase }: { game: Game; purchase: PurchaseId }) {
    const def = PURCHASES[purchase];
    const group = useRef<Group>(null);
    useFrame(() => {
        if (!group.current || def.effect.kind !== "build") return;
        group.current.visible = !isBoothBuilt(game.store.getState(), def.effect.booth);
    });
    if (def.effect.kind !== "build") return null;
    return (
        <group ref={group} position={[def.position.x, 0, def.position.z]}>
            <Prop id="resource-planks" position={[-1.6, 0, -0.6]} rotation-y={0.4} />
            <Prop id="resource-wood" position={[1.7, 0, -0.5]} rotation-y={-0.3} />
            <Prop id="signpost-single" position={[1.9, 0, 0.6]} rotation-y={-0.5} />
            <mesh position={[0, 0.015, 0]} rotation-x={-Math.PI / 2} receiveShadow>
                <planeGeometry args={[3.2, 2]} />
                <meshStandardMaterial color="#cdb79a" roughness={1} />
            </mesh>
        </group>
    );
}

/** In-world shop: a pad per available purchase, with price and payment progress. */
export function PurchasePads({ game }: SceneProps) {
    return (
        <group>
            {PURCHASE_IDS.map((purchase) => {
                const def = PURCHASES[purchase];
                const available = () => isPurchaseAvailable(game.store.getState(), purchase);
                return (
                    <group key={purchase}>
                        <ConstructionSite game={game} purchase={purchase} />
                        <GroundPad
                            x={def.position.x}
                            z={def.position.z}
                            radius={def.radius}
                            color={PAD_COLOR}
                            isVisible={available}
                            isActive={() => {
                                const state = game.store.getState();
                                return (
                                    game.world.purchases.activePad === purchase ||
                                    state.economy.money >= getRemainingCost(state, purchase)
                                );
                            }}
                        />
                        <group position={[def.position.x, 0, def.position.z]}>
                            <PadLabel game={game} purchase={purchase} />
                        </group>
                    </group>
                );
            })}
        </group>
    );
}
