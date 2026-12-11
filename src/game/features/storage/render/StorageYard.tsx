"use client";

import { useStore } from "zustand";
import { MAP } from "@/game/content/map";
import type { ResourceId } from "@/game/content/resources";
import { MARKER_COLORS } from "@/game/core/render/groundMarkers";
import { MergedProps, type PropPiece } from "@/game/core/render/MergedProps";
import { ResourceStack } from "@/game/core/render/ResourceStack";
import { StockLabel } from "@/game/core/render/StockLabel";
import type { StackLayout } from "@/game/core/render/UnitStack";
import { TransferPlate } from "@/game/core/render/TransferPlate";
import { getCount, getLimit } from "@/game/features/inventory";
import { hasWoodYard, STORAGE_INVENTORY } from "@/game/features/storage";
import type { SceneProps } from "@/game/state/game";
import { WoodYard } from "./WoodYard";

const { center, dropPad, takePads, padRadius } = MAP.storage;
const PLATE_SIZE = padRadius * 2;

/** Fish pile: 3 x 6 per layer inside the shelter (clear of the barrels and crate), up to 100. */
const PILE_LAYOUT = {
    columns: 3,
    rows: 6,
    spacingX: 0.95,
    spacingZ: 0.56,
    origin: [0, 0.32, -0.18],
} satisfies StackLayout;
const STOCK_LABEL_Y = 3.6;
const FISH = ["fish"] as const;

/** Floor boards, roof and clutter, relative to the storage centre. */
const SHELTER: readonly PropPiece[] = [
    { id: "floor-old", x: -0.7, z: -0.65, scale: [2.3, 1, 1.9] },
    { id: "floor-old", x: 0.7, z: -0.65, scale: [2.3, 1, 1.9] },
    { id: "floor-old", x: -0.7, z: 0.65, scale: [2.3, 1, 1.9] },
    { id: "floor-old", x: 0.7, z: 0.65, scale: [2.3, 1, 1.9] },
    { id: "structure-roof", x: 0, z: 0, scale: [2.4, 1.25, 2] },
    { id: "barrel", x: -1.45, z: -1.15 },
    { id: "barrel-open", x: 1.45, z: -1.15 },
    { id: "box-large", x: -1.55, z: 0.9, rotation: 0.2 },
];

/**
 * The shared store: the shelter with the fish pile and its plates (drop fish, take fish) and,
 * once it keeps wood (map level 2), its wood yard by the sawmill.
 */
export function StorageYard({ game }: SceneProps) {
    const playerOn = (pad: "drop" | ResourceId) => () => game.world.storage.activePad === pad;
    const storedFish = () => getCount(game.store.getState(), STORAGE_INVENTORY, "fish");
    const fishLimit = useStore(game.store, (s) => getLimit(s, STORAGE_INVENTORY, "fish"));
    const wood = useStore(game.store, hasWoodYard);
    return (
        <group>
            <group position={[center.x, 0, center.z]}>
                <MergedProps pieces={SHELTER} seeThrough />
                <group position={[0, 0.12, 0]}>
                    <ResourceStack
                        resource="fish"
                        capacity={fishLimit}
                        layout={PILE_LAYOUT}
                        count={storedFish}
                        insideSeeThrough
                    />
                </group>
                <StockLabel
                    resources={FISH}
                    capacity={() => fishLimit}
                    count={storedFish}
                    y={STOCK_LABEL_Y}
                    warnWhen="full"
                />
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
        </group>
    );
}
