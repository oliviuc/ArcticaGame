"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { MeshStandardMaterial, type Group } from "three";
import { useStore } from "zustand";
import { MAP } from "@/game/content/map";
import { MARKER_COLORS } from "@/game/core/render/groundMarkers";
import { animatePop, createPop, type Pop } from "@/game/core/render/popWhenBuilt";
import { ResourceStack } from "@/game/core/render/ResourceStack";
import { StockLabel } from "@/game/core/render/StockLabel";
import { TransferPlate } from "@/game/core/render/TransferPlate";
import type { StackLayout } from "@/game/core/render/UnitStack";
import { getCount, getLimit } from "@/game/features/inventory";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import type { Game } from "@/game/state/game";
import { createWoodYardGeometry } from "./woodYardGeometry";

const { center, dropPad, takePads, padRadius, piles } = MAP.woodYard;
const PLATE_SIZE = padRadius * 2;

/**
 * Each half's pile: logs three across and ten deep per layer, plank bundles three by five. Every
 * unit the yard holds is shown (100 logs: 4 layers; 200 planks: 14 layers).
 */
const PILES = {
    log: {
        columns: 3,
        rows: 10,
        spacingX: 0.9,
        spacingZ: 0.26,
        origin: [0, 0.05, 0],
    },
    plank: {
        columns: 3,
        rows: 5,
        spacingX: 0.85,
        spacingZ: 0.52,
        origin: [0, 0.05, 0],
    },
} as const satisfies Record<WoodGood, StackLayout>;
/** One label over the whole yard (two over each half would overlap): a chip per good. */
const LABEL_Y = 2.2;
type WoodGood = "log" | "plank";
const WOOD_GOODS: readonly WoodGood[] = ["log", "plank"];

/** One half of the yard: its pile. */
function YardPile({ game, resource }: { game: Game; resource: WoodGood }) {
    const { x, z } = piles[resource];
    const limit = useStore(game.store, (s) => getLimit(s, STORAGE_INVENTORY, resource));
    const stored = () => getCount(game.store.getState(), STORAGE_INVENTORY, resource);
    return (
        <group position={[x - center.x, 0, z - center.z]}>
            <ResourceStack
                resource={resource}
                capacity={limit}
                layout={PILES[resource]}
                count={stored}
            />
        </group>
    );
}

/**
 * The storage's wood yard beside the sawmill (map level 2): a low fenced square, logs piled in its
 * west half and planks in its east half, with a take plate in front of each half and the drop
 * plate for all wood between them. Mounted once the storage keeps wood; it pops up with the map.
 */
export function WoodYard({ game }: { game: Game }) {
    const group = useRef<Group>(null);
    const pop = useRef<Pop>(createPop());
    const yard = useMemo(() => {
        const geometry = createWoodYardGeometry();
        const material = new MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.85,
            flatShading: true,
        });
        return { geometry, material };
    }, []);
    useEffect(
        () => () => {
            yard.geometry.dispose();
            yard.material.dispose();
        },
        [yard],
    );
    useFrame((_, delta) => {
        if (group.current) {
            animatePop(group.current, true, pop.current, delta, game.world.time < 1);
        }
    });

    const playerOn = (pad: "yardDrop" | "log" | "plank") => () =>
        game.world.storage.activePad === pad;
    return (
        <group>
            <group position={[center.x, 0, center.z]}>
                <group ref={group}>
                    <mesh
                        geometry={yard.geometry}
                        material={yard.material}
                        castShadow
                        receiveShadow
                    />
                    <YardPile game={game} resource="log" />
                    <YardPile game={game} resource="plank" />
                </group>
                <StockLabel
                    resources={WOOD_GOODS}
                    capacity={(resource) =>
                        getLimit(game.store.getState(), STORAGE_INVENTORY, resource)
                    }
                    count={(resource) =>
                        getCount(game.store.getState(), STORAGE_INVENTORY, resource)
                    }
                    y={LABEL_Y}
                    warnWhen="full"
                />
            </group>
            <TransferPlate
                x={dropPad.x}
                z={dropPad.z}
                size={PLATE_SIZE}
                direction="in"
                buildingSide="north"
                color={MARKER_COLORS.fish}
                isActive={playerOn("yardDrop")}
            />
            {WOOD_GOODS.map((resource) => (
                <TransferPlate
                    key={resource}
                    x={takePads[resource].x}
                    z={takePads[resource].z}
                    size={PLATE_SIZE}
                    direction="out"
                    buildingSide="north"
                    color={MARKER_COLORS.take}
                    badge={resource}
                    isActive={playerOn(resource)}
                />
            ))}
        </group>
    );
}
