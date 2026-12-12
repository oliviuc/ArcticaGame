"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { useStore } from "zustand";
import { BOOTHS, type BoothId, type ConstructionId } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import { PURCHASE_IDS, PURCHASES, type PurchaseId } from "@/game/content/purchases";
import { WORKERS } from "@/game/content/workers";
import { PayPlate, type PayPlateView } from "@/game/core/render/PayPlate";
import type { PlateIcon } from "@/game/core/render/plateIcons";
import { Prop } from "@/game/core/render/Prop";
import { ResourceStack } from "@/game/core/render/ResourceStack";
import type { StackLayout } from "@/game/core/render/UnitStack";
import { getMoney } from "@/game/features/economy";
import { isBoothBuilt } from "@/game/features/marketplace";
import { getCount } from "@/game/features/inventory";
import { PLAYER_INVENTORY } from "@/game/features/player";
import {
    getMaterialsBrought,
    getPaid,
    getPurchaseHold,
    getRemainingCost,
    getRemainingMaterials,
    isPurchaseAvailable,
} from "@/game/features/purchases";
import type { SceneProps } from "@/game/state/game";
import {
    BOOTH_PLATE_ICON,
    HOUSE_PLATE_ICON,
    MATERIALS_PLATE,
    PURCHASE_PLATE,
    SAWMILL_PLATE_ICON,
    WORKER_PLATE_ICONS,
} from "./purchaseVisuals";

/** Bare ground on a plot waiting to be built on, and the stakes marking it out. */
const SITE_GROUND = "#cdb79a";
const SITE_STAKE = "#8a5a3c";

/** The plate's icon: the worker it hires or upgrades, the booth it builds or the house. */
function plateIconOf(purchase: PurchaseId): PlateIcon {
    const effect = PURCHASES[purchase].effect;
    switch (effect.kind) {
        case "build":
            return BOOTH_PLATE_ICON;
        case "expand":
            return HOUSE_PLATE_ICON;
        case "construct":
            return SAWMILL_PLATE_ICON;
        case "hire":
        case "upgrade":
            return WORKER_PLATE_ICONS[WORKERS[effect.worker].type];
    }
}

function PurchasePlate({ game, purchase }: Pick<SceneProps, "game"> & { purchase: PurchaseId }) {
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
    return (
        <PayPlate
            x={def.position.x}
            z={def.position.z}
            width={plate.width}
            depth={plate.depth}
            icon={plateIconOf(purchase)}
            upgrade={def.effect.kind === "upgrade" || def.effect.kind === "expand"}
            read={read}
        />
    );
}

/**
 * Lumber and a sign on empty booth plots, so future booths are visible before they unlock (those
 * of a later map level only once the map has grown).
 */
function BoothSite({ game, purchase, booth }: SiteProps & { booth: BoothId }) {
    const def = PURCHASES[purchase];
    const group = useRef<Group>(null);
    useFrame(() => {
        if (!group.current) return;
        const state = game.store.getState();
        group.current.visible =
            !isBoothBuilt(state, booth) && state.terrain.level >= BOOTHS[booth].level;
    });
    return (
        <group ref={group} position={[def.position.x, 0, def.position.z]}>
            <Prop id="resource-planks" position={[-1.6, 0, -0.6]} rotation-y={0.4} />
            <Prop id="resource-wood" position={[1.7, 0, -0.5]} rotation-y={-0.3} />
            <Prop id="signpost-single" position={[1.9, 0, 0.6]} rotation-y={-0.5} />
            <mesh position={[0, 0.015, 0]} rotation-x={-Math.PI / 2} receiveShadow>
                <planeGeometry args={[3.2, 2]} />
                <meshStandardMaterial color={SITE_GROUND} roughness={1} />
            </mesh>
        </group>
    );
}

/** The materials brought so far, piled in the middle of the plot. */
const SITE_PILE = {
    columns: 2,
    rows: 5,
    spacingX: 0.94,
    spacingZ: 0.25,
    origin: [0, 0.02, -0.2],
} satisfies StackLayout;

/**
 * The plot of a building paid partly in materials (the sawmill), while it can be bought: bare
 * ground staked out to the building's footprint, some lumber and a sign, and the materials
 * delivered so far piling up in the middle.
 */
function BuildingSite({ game, purchase, building }: SiteProps & { building: ConstructionId }) {
    const def = PURCHASES[purchase];
    const available = useStore(game.store, (s) => isPurchaseAvailable(s, purchase));
    if (!available || !def.materials) return null;
    const { center, halfWidth, halfDepth, angle } = MAP[building];
    const { resource, amount } = def.materials;
    const brought = () => getMaterialsBrought(game.store.getState(), purchase);
    return (
        <group position={[center.x, 0, center.z]} rotation-y={angle}>
            <mesh position={[0, 0.015, 0]} rotation-x={-Math.PI / 2} receiveShadow>
                <planeGeometry args={[halfWidth * 2, halfDepth * 2]} />
                <meshStandardMaterial color={SITE_GROUND} roughness={1} />
            </mesh>
            {[-1, 1].map((sx) =>
                [-1, 1].map((sz) => (
                    <mesh
                        key={`${sx}${sz}`}
                        position={[sx * (halfWidth - 0.1), 0.35, sz * (halfDepth - 0.1)]}
                        castShadow
                    >
                        <cylinderGeometry args={[0.05, 0.06, 0.7, 6]} />
                        <meshStandardMaterial color={SITE_STAKE} roughness={0.9} flatShading />
                    </mesh>
                )),
            )}
            <ResourceStack
                resource={resource}
                capacity={amount}
                layout={SITE_PILE}
                count={brought}
            />
            <Prop id="resource-planks" position={[-halfWidth + 0.8, 0, -0.5]} rotation-y={0.3} />
            <Prop id="resource-wood" position={[halfWidth - 0.7, 0, -0.7]} rotation-y={-0.4} />
            <Prop id="signpost-single" position={[halfWidth - 0.6, 0, 0.7]} rotation-y={-0.5} />
        </group>
    );
}

interface SiteProps extends Pick<SceneProps, "game"> {
    readonly purchase: PurchaseId;
}

/** What stands on a purchase's plot before it is built, if anything. */
function ConstructionSite({ game, purchase }: SiteProps) {
    const effect = PURCHASES[purchase].effect;
    switch (effect.kind) {
        case "build":
            return <BoothSite game={game} purchase={purchase} booth={effect.booth} />;
        case "construct":
            return <BuildingSite game={game} purchase={purchase} building={effect.building} />;
        default:
            return null;
    }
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
