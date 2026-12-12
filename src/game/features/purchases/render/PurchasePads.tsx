"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { getMapLevel, moveWithMap } from "@/game/features/terrain";
import type { Group } from "three";
import { useStore } from "zustand";
import { BOOTHS, type BoothId } from "@/game/content/buildings";
import {
    PURCHASE_IDS,
    purchasePosition,
    PURCHASES,
    type PurchaseId,
} from "@/game/content/purchases";
import { WORKERS } from "@/game/content/workers";
import { PayPlate, type PayPlateView } from "@/game/core/render/plates/PayPlate";
import type { PlateIcon } from "@/game/core/render/plates/plateIcons";
import { Prop } from "@/game/core/render/models/Prop";
import { getMoney } from "@/game/features/economy";
import { getCount } from "@/game/features/inventory";
import { isBoothBuilt } from "@/game/features/marketplace";
import { PLAYER_INVENTORY } from "@/game/features/player";
import {
    getPaid,
    getPurchaseHold,
    getRemainingCost,
    getRemainingMaterials,
    isPurchaseAvailable,
} from "@/game/features/purchases";
import type { SceneProps } from "@/game/state/game";
import { SquashGroup } from "@/game/core/render/motion/SquashGroup";
import { LumberYardSite } from "./LumberYardSite";
import { PAD_PLACES } from "./purchasePlaces";
import {
    BOOTH_PLATE_ICON,
    BUILD_PLATE_ICON,
    HOUSE_PLATE_ICON,
    MATERIALS_PLATE,
    PURCHASE_PLATE,
    WORKER_PLATE_ICONS,
} from "./purchaseVisuals";

/** Bare ground on a plot waiting to be built on. */
const SITE_GROUND = "#cdb79a";

/** The plate's icon: the worker it hires, the booth or building it puts up, or the house. */
function plateIconOf(purchase: PurchaseId): PlateIcon {
    const effect = PURCHASES[purchase].effect;
    switch (effect.kind) {
        case "build":
            return BOOTH_PLATE_ICON;
        case "expand":
            return HOUSE_PLATE_ICON;
        case "construct":
            return BUILD_PLATE_ICON;
        case "hire":
            return WORKER_PLATE_ICONS[WORKERS[effect.worker].type];
    }
}

/**
 * A purchase's pay plate. When the map grows, a plate that moves (with the market) squashes
 * away and springs up at its new place, and one the bigger map opens springs up with it.
 */
function PurchasePlate({ game, clock, purchase }: SceneProps & { purchase: PurchaseId }) {
    const def = PURCHASES[purchase];
    const read = (view: PayPlateView) => {
        const state = game.store.getState();
        view.visible = isPurchaseAvailable(state, purchase);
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
                upgrade={def.effect.kind === "expand"}
                read={read}
            />
        </SquashGroup>
    );
}

/**
 * Lumber and a sign on empty booth plots, so future booths are visible before they unlock (those
 * of a later map level only once the map has grown).
 */
function BoothSite({ game, clock, purchase, booth }: SiteProps) {
    const position = purchasePosition(useStore(game.store, getMapLevel), purchase);
    const group = useRef<Group>(null);
    useFrame(() => {
        if (!group.current) return;
        const state = game.store.getState();
        group.current.visible =
            !isBoothBuilt(state, booth) && state.terrain.level >= BOOTHS[booth].level;
    });
    return (
        <SquashGroup
            x={position.x}
            z={position.z}
            move={(out) => moveWithMap(game, clock.alpha, PAD_PLACES[purchase], out)}
        >
            <group ref={group}>
                <Prop id="resource-planks" position={[-1.6, 0, -0.6]} rotation-y={0.4} />
                <Prop id="resource-wood" position={[1.7, 0, -0.5]} rotation-y={-0.3} />
                <Prop id="signpost-single" position={[1.9, 0, 0.6]} rotation-y={-0.5} />
                <mesh position={[0, 0.015, 0]} rotation-x={-Math.PI / 2} receiveShadow>
                    <planeGeometry args={[3.2, 2]} />
                    <meshStandardMaterial color={SITE_GROUND} roughness={1} />
                </mesh>
            </group>
        </SquashGroup>
    );
}

interface SiteProps extends SceneProps {
    readonly purchase: PurchaseId;
    readonly booth: BoothId;
}

/** What stands on a purchase's plot before it is built, if anything. */
function ConstructionSite({ game, clock, purchase }: Omit<SiteProps, "booth">) {
    const effect = PURCHASES[purchase].effect;
    switch (effect.kind) {
        case "build":
            return <BoothSite game={game} clock={clock} purchase={purchase} booth={effect.booth} />;
        case "construct":
            return <LumberYardSite game={game} clock={clock} purchase={purchase} />;
        default:
            return null;
    }
}

/** In-world shop: a pay plate per available purchase, with an icon for what it buys and the price due. */
export function PurchasePads({ game, clock }: SceneProps) {
    return (
        <group>
            {PURCHASE_IDS.map((purchase) => (
                <group key={purchase}>
                    <ConstructionSite game={game} clock={clock} purchase={purchase} />
                    <PurchasePlate game={game} clock={clock} purchase={purchase} />
                </group>
            ))}
        </group>
    );
}
