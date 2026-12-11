"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { MAP_LEVEL_IDS } from "@/game/content/mapLevels";
import { PURCHASE_IDS, PURCHASES, type PurchaseId } from "@/game/content/purchases";
import { maxWorkerLevel, WORKERS } from "@/game/content/workers";
import { PayPlate, type PayPlateView } from "@/game/core/render/PayPlate";
import type { PlateIcon } from "@/game/core/render/plateIcons";
import { Prop } from "@/game/core/render/Prop";
import { getMoney } from "@/game/features/economy";
import { isBoothBuilt } from "@/game/features/marketplace";
import {
    getPaid,
    getPurchaseHold,
    getRemainingCost,
    isPurchaseAvailable,
} from "@/game/features/purchases";
import type { SceneProps } from "@/game/state/game";
import {
    BOOTH_PLATE_ICON,
    HOUSE_PLATE_ICON,
    PURCHASE_PLATE,
    WORKER_PLATE_ICONS,
} from "./purchaseVisuals";

/** The plate's icon: the worker it hires or upgrades, the booth it builds or the house. */
function plateIconOf(purchase: PurchaseId): PlateIcon {
    const effect = PURCHASES[purchase].effect;
    switch (effect.kind) {
        case "build":
            return BOOTH_PLATE_ICON;
        case "expand":
            return HOUSE_PLATE_ICON;
        case "hire":
        case "upgrade":
            return WORKER_PLATE_ICONS[WORKERS[effect.worker].type];
    }
}

/** Upgrade plates show the level now, out of how many there are. */
function plateLevelOf(purchase: PurchaseId): { level: number; max: number } | null {
    const effect = PURCHASES[purchase].effect;
    switch (effect.kind) {
        case "upgrade":
            return { level: effect.level - 1, max: maxWorkerLevel(effect.worker) };
        case "expand":
            return { level: effect.level - 1, max: MAP_LEVEL_IDS.length };
        case "hire":
        case "build":
            return null;
    }
}

function PurchasePlate({ game, purchase }: Pick<SceneProps, "game"> & { purchase: PurchaseId }) {
    const def = PURCHASES[purchase];
    const plateLevel = plateLevelOf(purchase);
    const read = (view: PayPlateView) => {
        const state = game.store.getState();
        view.visible = isPurchaseAvailable(state, purchase);
        if (!view.visible) return;
        view.price = getRemainingCost(state, purchase);
        view.paid = getPaid(state, purchase) / def.cost;
        view.hold = getPurchaseHold(game, purchase);
        view.affordable = getMoney(state) >= view.price;
    };
    return (
        <PayPlate
            x={def.position.x}
            z={def.position.z}
            width={PURCHASE_PLATE.width}
            depth={PURCHASE_PLATE.depth}
            icon={plateIconOf(purchase)}
            level={plateLevel?.level}
            maxLevel={plateLevel?.max}
            read={read}
        />
    );
}

/** Lumber and a sign on empty booth plots, so future booths are visible before they unlock. */
function ConstructionSite({ game, purchase }: Pick<SceneProps, "game"> & { purchase: PurchaseId }) {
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

/** In-world shop: a pay plate per available purchase, with an icon for what it buys and the price due. */
export function PurchasePads({ game }: SceneProps) {
    return (
        <group>
            {PURCHASE_IDS.map((purchase) => (
                <group key={purchase}>
                    <ConstructionSite game={game} purchase={purchase} />
                    <PurchasePlate game={game} purchase={purchase} />
                </group>
            ))}
        </group>
    );
}
