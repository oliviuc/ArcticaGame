"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CylinderGeometry, MeshStandardMaterial, type Group } from "three";
import { useStore } from "zustand";
import { MAP } from "@/game/content/map";
import { MARKER_COLORS } from "@/game/core/render/ground/groundMarkers";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";
import { animatePop, createPop } from "@/game/core/render/motion/popWhenBuilt";
import { TransferPlate } from "@/game/core/render/plates/TransferPlate";
import { ResourceStack } from "@/game/core/render/stacks/ResourceStack";
import type { StackLayout } from "@/game/core/render/stacks/UnitStack";
import { useStackCount } from "@/game/core/render/stacks/useStackCount";
import { getCount, getLimit } from "@/game/features/inventory";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import type { Game } from "@/game/state/game";
import { StockSign } from "./StockSign";
import { STOCK_SIGN_COLORS } from "./stockSignGeometry";

/** The parts of the storage beside the grill and the cannery, and the good each keeps. */
export type ProducedSection = "grill" | "cannery";
const GOOD = { grill: "steak", cannery: "can" } as const;

/**
 * Where the made goods pile up, round each section's middle (`MAP.grill.output`,
 * `MAP.cannery.output`): steaks lying lengthwise in two by two layers on the grill's table,
 * cans lying in rows of three on the cannery's pallet, each layer nestled in the one below. A
 * bigger store is shown in proportion. Shared with the transfer effects (the game root's
 * anchors).
 */
export const PRODUCED_PILES = {
    grill: {
        layout: {
            columns: 2,
            rows: 2,
            spacingX: 0.62,
            spacingZ: 0.8,
            size: 0.78,
            yaw: Math.PI / 2,
            origin: [0, MAP.grill.outputTop, 0],
            yawJitter: 0.08,
        },
        shown: 24,
    },
    cannery: {
        layout: {
            columns: 3,
            rows: 3,
            spacingX: 0.47,
            spacingZ: 0.5,
            size: 0.95,
            origin: [0, MAP.cannery.outputTop, 0],
            stagger: "x",
            yawJitter: 0.03,
        },
        shown: 27,
    },
} as const satisfies Record<ProducedSection, { layout: StackLayout; shown: number }>;

/**
 * The big stock sign on two posts low in front of each pile (the camera's side), leaning back
 * to face the camera, clear of the take plates and of the pile above it.
 */
const SIGN = {
    width: 2,
    height: 0.82,
    depth: 0.09,
    postX: 0.78,
    place: {
        grill: { y: 0.62, z: 1.05, tilt: 0.5 },
        cannery: { y: 0.6, z: 1.05, tilt: 0.5 },
    },
} as const;
const SIGN_SHAPE = { width: SIGN.width, height: SIGN.height, depth: SIGN.depth, postX: SIGN.postX };

/** Where each section's building stands, as seen from its take plate. */
const BUILDING_SIDE = { grill: "north", cannery: "south" } as const;
const PLATE_SIZE = MAP.grill.padRadius * 2;

function createSignPosts({ y, z: signZ, tilt }: { y: number; z: number; tilt: number }) {
    const top = y + (SIGN.height / 2) * Math.cos(tilt);
    const z = signZ - (SIGN.height / 2) * Math.sin(tilt) - SIGN.depth / 2 - 0.06;
    return mergeParts(
        [-1, 1].map((side) =>
            placePart(
                new CylinderGeometry(0.06, 0.07, top + 0.1, 6),
                STOCK_SIGN_COLORS.wood,
                side * SIGN.postX,
                (top + 0.1) / 2,
                z,
            ),
        ),
    );
}

/**
 * The storage's part beside the grill or the cannery, once that building stands: the goods it
 * made piled on its table or pallet (part of the building), their stock sign and the plate to
 * take them from. It pops up with the building.
 */
export function ProducedGoods({ game, section }: { game: Game; section: ProducedSection }) {
    const resource = GOOD[section];
    const { output, takePad } = MAP[section];
    const pile = PRODUCED_PILES[section];
    const sign = SIGN.place[section];
    const group = useRef<Group>(null);
    const pop = useRef(createPop());
    const instant = useRef(game.world.time < 1);
    const posts = useMemo(
        () => ({
            geometry: createSignPosts(sign),
            material: new MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.9,
                flatShading: true,
            }),
        }),
        [sign],
    );
    useEffect(
        () => () => {
            posts.geometry.dispose();
            posts.material.dispose();
        },
        [posts],
    );
    useFrame((_, delta) => {
        if (group.current) animatePop(group.current, true, pop.current, delta, instant.current);
    });
    const stack = useStackCount(game, STORAGE_INVENTORY, (good) =>
        getCount(game.store.getState(), STORAGE_INVENTORY, good),
    );
    const limit = useStore(game.store, (s) => getLimit(s, STORAGE_INVENTORY, resource));
    const stored = () => getCount(game.store.getState(), STORAGE_INVENTORY, resource);
    return (
        <>
            <group position={[output.x, 0, output.z]}>
                <group ref={group}>
                    <ResourceStack
                        resource={resource}
                        capacity={pile.shown}
                        fullAt={limit}
                        layout={pile.layout}
                        count={() => stack(resource)}
                    />
                    <mesh geometry={posts.geometry} material={posts.material} castShadow />
                    <group position={[0, sign.y, sign.z]} rotation-x={-sign.tilt}>
                        <StockSign
                            resource={resource}
                            count={stored}
                            capacity={limit}
                            shape={SIGN_SHAPE}
                        />
                    </group>
                </group>
            </group>
            <TransferPlate
                x={takePad.x}
                z={takePad.z}
                size={PLATE_SIZE}
                direction="out"
                buildingSide={BUILDING_SIDE[section]}
                color={MARKER_COLORS.take}
                badge={resource}
                isActive={() => game.world.storage.activePad === resource}
            />
        </>
    );
}
