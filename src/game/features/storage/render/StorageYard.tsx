"use client";

import { useEffect, useMemo } from "react";
import { MeshStandardMaterial } from "three";
import { useStore } from "zustand";
import { MAP } from "@/game/content/map";
import type { ResourceId } from "@/game/content/resources";
import { MARKER_COLORS } from "@/game/core/render/ground/groundMarkers";
import { useStackCount } from "@/game/core/render/stacks/useStackCount";
import { ResourceStack } from "@/game/core/render/stacks/ResourceStack";
import type { StackLayout } from "@/game/core/render/stacks/UnitStack";
import { TransferPlate } from "@/game/core/render/plates/TransferPlate";
import { getCount, getLimit } from "@/game/features/inventory";
import { hasWoodYard, isStorageSectionOpen, STORAGE_INVENTORY } from "@/game/features/storage";
import type { SceneProps } from "@/game/state/game";
import {
    createFishBasketGeometry,
    FISH_BASKET_SHAPE,
    FISH_BASKET_SIGN,
} from "./fishBasketGeometry";
import { ProducedGoods } from "./ProducedGoods";
import { StockSign } from "./StockSign";
import { WoodYard } from "./WoodYard";

const { center, dropPad, takePads, padRadius } = MAP.storage;
const PLATE_SIZE = padRadius * 2;

/**
 * The catch heaped in the basket: six per layer on its floor, five layers at most, so a full
 * store rises well above the rim. Each fish shown then stands for a few (the sign gives the
 * count).
 */
export const PILE_LAYOUT = {
    columns: 2,
    rows: 3,
    spacingX: 0.92,
    spacingZ: 0.49,
    size: 0.74,
    alternate: true,
    origin: [0, FISH_BASKET_SHAPE.floorY, 0],
    yawJitter: 0.045,
} satisfies StackLayout;
export const PILE_UNITS = 30;

/** The basket (one mesh, built once). */
function useFishBasket() {
    const basket = useMemo(
        () => ({
            geometry: createFishBasketGeometry(),
            material: new MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.9,
                flatShading: true,
            }),
        }),
        [],
    );
    useEffect(
        () => () => {
            basket.geometry.dispose();
            basket.material.dispose();
        },
        [basket],
    );
    return basket;
}

/**
 * The shared store: the fish basket by the pond with the catch heaped in it, its plates (drop
 * fish, take fish) and, once it keeps logs (map level 2), its log crib by the lumber camp; then
 * the steaks on the grill's table and the cans on the cannery's pallet once those stand.
 */
export function StorageYard({ game }: SceneProps) {
    const playerOn = (pad: "drop" | ResourceId) => () => game.world.storage.activePad === pad;
    const storedFish = () => getCount(game.store.getState(), STORAGE_INVENTORY, "fish");
    const stack = useStackCount(game, STORAGE_INVENTORY, (resource) =>
        getCount(game.store.getState(), STORAGE_INVENTORY, resource),
    );
    const fishLimit = useStore(game.store, (s) => getLimit(s, STORAGE_INVENTORY, "fish"));
    const wood = useStore(game.store, hasWoodYard);
    const steaks = useStore(game.store, (s) => isStorageSectionOpen(s, "grill"));
    const cans = useStore(game.store, (s) => isStorageSectionOpen(s, "cannery"));
    const basket = useFishBasket();
    return (
        <group>
            <group position={[center.x, 0, center.z]}>
                <mesh
                    geometry={basket.geometry}
                    material={basket.material}
                    castShadow
                    receiveShadow
                />
                <ResourceStack
                    resource="fish"
                    capacity={Math.min(PILE_UNITS, fishLimit)}
                    fullAt={fishLimit}
                    layout={PILE_LAYOUT}
                    count={() => stack("fish")}
                />
                <group
                    position={[0, FISH_BASKET_SIGN.y, FISH_BASKET_SIGN.z]}
                    rotation-x={-FISH_BASKET_SIGN.tilt}
                >
                    <StockSign
                        resource="fish"
                        count={storedFish}
                        capacity={fishLimit}
                        shape={FISH_BASKET_SIGN}
                    />
                </group>
            </group>
            <TransferPlate
                x={dropPad.x}
                z={dropPad.z}
                size={PLATE_SIZE}
                direction="in"
                color={MARKER_COLORS.fish}
                isActive={playerOn("drop")}
            />
            <TransferPlate
                x={takePads.fish.x}
                z={takePads.fish.z}
                size={PLATE_SIZE}
                direction="out"
                color={MARKER_COLORS.take}
                isActive={playerOn("fish")}
            />
            {wood && <WoodYard game={game} />}
            {steaks && <ProducedGoods game={game} section="grill" />}
            {cans && <ProducedGoods game={game} section="cannery" />}
        </group>
    );
}
