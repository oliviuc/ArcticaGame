"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { getMapLevel, moveWithMap, moveWithMarket } from "@/game/features/terrain";
import type { Group } from "three";
import { useStore } from "zustand";
import { MARKET_LEVELS, marketExtension, type MarketLevel } from "@/game/content/buildings";
import {
    isFishermanHire,
    PURCHASE_IDS,
    purchasePosition,
    PURCHASES,
    type PurchaseId,
} from "@/game/content/purchases";
import { WORKER_IDS, WORKERS } from "@/game/content/workers";
import { PayPlate, type PayPlateView } from "@/game/core/render/plates/PayPlate";
import type { PlateIcon } from "@/game/core/render/plates/plateIcons";
import { Prop } from "@/game/core/render/models/Prop";
import { getMoney } from "@/game/features/economy";
import { getCount } from "@/game/features/inventory";
import { getMarketLevel } from "@/game/features/marketplace";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getWorkerEntity } from "@/game/features/staff";
import {
    getPaid,
    getPurchaseHold,
    getRemainingCost,
    getRemainingMaterials,
    isPurchaseAvailable,
} from "@/game/features/purchases";
import type { Game, SceneProps } from "@/game/state/game";
import { SquashGroup } from "@/game/core/render/motion/SquashGroup";
import { FisherHireStand } from "./FisherHireStand";
import { LumberYardSite } from "./LumberYardSite";
import { PAD_PLACES } from "./purchasePlaces";
import {
    CONSTRUCTION_PLATE_ICONS,
    HOUSE_PLATE_ICON,
    MARKET_PLATE_ICON,
    MATERIALS_PLATE,
    PURCHASE_PLATE,
    WORKER_PLATE_ICONS,
} from "./purchaseVisuals";

/** Bare ground on a plot waiting to be built on. */
const SITE_GROUND = "#cdb79a";

/** The plate's icon: the worker it hires, the market or house it upgrades, what it puts up. */
function plateIconOf(purchase: PurchaseId): PlateIcon {
    const effect = PURCHASES[purchase].effect;
    switch (effect.kind) {
        case "upgradeMarket":
            return MARKET_PLATE_ICON;
        case "expand":
            return HOUSE_PLATE_ICON;
        case "construct":
            return CONSTRUCTION_PLATE_ICONS[effect.building];
        case "hire":
            return WORKER_PLATE_ICONS[WORKERS[effect.worker].type];
    }
}

/** A new fisherman is still on the plate: the next hire's plate waits for them to set off. */
function isDroppingInOn(game: Game, purchase: PurchaseId): boolean {
    if (!isFishermanHire(purchase)) return false;
    return WORKER_IDS.some((id) => getWorkerEntity(game, id)?.phase === "arriving");
}

/**
 * A purchase's pay plate. When the map grows, a plate that moves (with the market) squashes
 * away and springs up at its new place, and one the bigger map opens springs up with it.
 */
function PurchasePlate({ game, clock, purchase }: SceneProps & { purchase: PurchaseId }) {
    const def = PURCHASES[purchase];
    const read = (view: PayPlateView) => {
        const state = game.store.getState();
        view.visible = isPurchaseAvailable(state, purchase) && !isDroppingInOn(game, purchase);
        if (!view.visible) return;
        view.price = getRemainingCost(state, purchase);
        view.paid = getPaid(state, purchase) / def.cost;
        view.hold = getPurchaseHold(game, purchase);
        view.affordable = getMoney(state) >= view.price;
        view.material = def.materials?.resource ?? null;
        view.materials = getRemainingMaterials(state, purchase);
        view.materialsAtHand =
            def.materials !== undefined &&
            getCount(state, PLAYER_INVENTORY, def.materials.resource) > 0;
    };
    const plate = def.materials ? MATERIALS_PLATE : PURCHASE_PLATE;
    const position = purchasePosition(useStore(game.store, getMapLevel), purchase);
    return (
        <SquashGroup
            x={position.x}
            z={position.z}
            move={(out) => moveWithMap(game, clock.alpha, PAD_PLACES[purchase], out)}
        >
            <PayPlate
                x={0}
                z={0}
                width={plate.width}
                depth={plate.depth}
                icon={plateIconOf(purchase)}
                upgrade={def.effect.kind === "expand" || def.effect.kind === "upgradeMarket"}
                read={read}
            />
        </SquashGroup>
    );
}

/**
 * The plot the market hall grows onto with its next upgrade: bared ground with lumber and a
 * sign, east of the hall, while that upgrade is the next one and the map is big enough for it.
 */
function MarketSite({ game, clock, market }: SceneProps & { market: MarketLevel }) {
    const plot = marketExtension(useStore(game.store, getMapLevel), market);
    const x = (plot.minX + plot.maxX) / 2;
    const z = (plot.minZ + plot.maxZ) / 2;
    const width = plot.maxX - plot.minX;
    const depth = plot.maxZ - plot.minZ;
    const group = useRef<Group>(null);
    useFrame(() => {
        if (!group.current) return;
        const state = game.store.getState();
        group.current.visible =
            getMarketLevel(state) === market - 1 &&
            getMapLevel(state) >= MARKET_LEVELS[market].mapLevel;
    });
    return (
        <SquashGroup x={x} z={z} move={(out) => moveWithMarket(game, clock.alpha, x, z, out)}>
            <group ref={group}>
                <Prop
                    id="resource-planks"
                    position={[-width / 2 + 1, 0, -depth / 2 + 0.9]}
                    rotation-y={0.4}
                />
                <Prop
                    id="resource-wood"
                    position={[width / 2 - 0.9, 0, -depth / 2 + 1]}
                    rotation-y={-0.3}
                />
                <Prop
                    id="signpost-single"
                    position={[width / 2 - 0.6, 0, depth / 2 - 0.5]}
                    rotation-y={-0.5}
                />
                <mesh position={[0, 0.015, 0]} rotation-x={-Math.PI / 2} receiveShadow>
                    <planeGeometry args={[width, depth]} />
                    <meshStandardMaterial color={SITE_GROUND} roughness={1} />
                </mesh>
            </group>
        </SquashGroup>
    );
}

/** What stands on a purchase's plot before it is built, if anything. */
function ConstructionSite({ game, clock, purchase }: SceneProps & { purchase: PurchaseId }) {
    const effect = PURCHASES[purchase].effect;
    switch (effect.kind) {
        case "upgradeMarket":
            return <MarketSite game={game} clock={clock} market={effect.level} />;
        case "construct":
            // The grill's and the cannery's plots are drawn with their buildings (production).
            if (effect.building !== "lumber_yard") return null;
            return <LumberYardSite game={game} clock={clock} purchase={purchase} />;
        default:
            return null;
    }
}

/** In-world shop: a pay plate per available purchase, with an icon for what it buys and the price due. */
export function PurchasePads({ game, clock }: SceneProps) {
    return (
        <group>
            <FisherHireStand game={game} clock={clock} />
            {PURCHASE_IDS.map((purchase) => (
                <group key={purchase}>
                    <ConstructionSite game={game} clock={clock} purchase={purchase} />
                    <PurchasePlate game={game} clock={clock} purchase={purchase} />
                </group>
            ))}
        </group>
    );
}
