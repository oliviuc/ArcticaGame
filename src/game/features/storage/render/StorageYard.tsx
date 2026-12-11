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
import { hasWoodPiles, STORAGE_INVENTORY } from "@/game/features/storage";
import type { Game, SceneProps } from "@/game/state/game";

const { center, dropPad, takePads, padRadius, woodPiles, woodPileHalfWidth, woodPileHalfDepth } =
    MAP.storage;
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

/**
 * The open wood piles: logs side by side and board bundles in rows, each across a pallet. They
 * show at most this many units (the label gives the exact count), so a full store stays low.
 */
const WOOD_PILES = {
    log: {
        layout: {
            columns: 1,
            rows: 7,
            spacingX: 0,
            spacingZ: 0.255,
            origin: [0, 0.12, 0],
        } satisfies StackLayout,
        shown: 42,
    },
    plank: {
        layout: {
            columns: 1,
            rows: 4,
            spacingX: 0,
            spacingZ: 0.47,
            origin: [0, 0.12, 0],
        } satisfies StackLayout,
        shown: 48,
    },
} as const;
const WOOD_LABEL_Y = 2.3;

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

/** A pallet of old boards under each wood pile, filling its solid footprint. */
const PALLETS: readonly PropPiece[] = [woodPiles.log, woodPiles.plank].map((pile) => ({
    id: "floor-old",
    x: pile.x,
    z: pile.z,
    scale: [woodPileHalfWidth * 3.3, 1, woodPileHalfDepth * 3.3],
}));

/** One open pile of logs or planks beside its take plate, with its stock label. */
function WoodPile({ game, resource }: { game: Game; resource: "log" | "plank" }) {
    const { x, z } = woodPiles[resource];
    const { layout, shown } = WOOD_PILES[resource];
    const stored = () => getCount(game.store.getState(), STORAGE_INVENTORY, resource);
    const limit = useStore(game.store, (s) => getLimit(s, STORAGE_INVENTORY, resource));
    return (
        <group position={[x, 0, z]}>
            <ResourceStack resource={resource} capacity={shown} layout={layout} count={stored} />
            <StockLabel
                resources={[resource]}
                capacity={() => limit}
                count={stored}
                y={WOOD_LABEL_Y}
                warnWhen="full"
            />
        </group>
    );
}

/**
 * The shared store: shelter with the fish pile, the player's plates (drop everything; take each
 * good) and, once it keeps wood (map level 2), open log and plank piles beside their plates.
 */
export function StorageYard({ game }: SceneProps) {
    const playerOn = (pad: "drop" | ResourceId) => () => game.world.storage.activePad === pad;
    const storedFish = () => getCount(game.store.getState(), STORAGE_INVENTORY, "fish");
    const fishLimit = useStore(game.store, (s) => getLimit(s, STORAGE_INVENTORY, "fish"));
    const wood = useStore(game.store, hasWoodPiles);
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
                badge={wood ? "fish" : null}
                isActive={playerOn("fish")}
            />
            {wood && (
                <>
                    <MergedProps pieces={PALLETS} />
                    {(["log", "plank"] as const).map((resource) => (
                        <group key={resource}>
                            <TransferPlate
                                x={takePads[resource].x}
                                z={takePads[resource].z}
                                size={PLATE_SIZE}
                                direction="out"
                                buildingSide="east"
                                color={MARKER_COLORS.take}
                                badge={resource}
                                isActive={playerOn(resource)}
                            />
                            <WoodPile game={game} resource={resource} />
                        </group>
                    ))}
                </>
            )}
        </group>
    );
}
