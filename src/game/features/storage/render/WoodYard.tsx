"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { MeshStandardMaterial, type Group } from "three";
import { useStore } from "zustand";
import { MAP } from "@/game/content/map";
import { MARKER_COLORS } from "@/game/core/render/ground/groundMarkers";
import { animatePop, createPop, type Pop } from "@/game/core/render/motion/popWhenBuilt";
import { ResourceStack } from "@/game/core/render/stacks/ResourceStack";
import { StockLabel } from "@/game/core/render/labels/StockLabel";
import { TransferPlate } from "@/game/core/render/plates/TransferPlate";
import type { StackLayout } from "@/game/core/render/stacks/UnitStack";
import { getCount, getLimit } from "@/game/features/inventory";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import type { Game } from "@/game/state/game";
import { createWoodYardGeometry, CRIB } from "./woodYardGeometry";

const { center, dropPad, takePads, padRadius } = MAP.woodYard;
const PLATE_SIZE = padRadius * 2;
const LOGS = ["log"] as const;

/**
 * The logs in the crib: pointing at the camera (their sawn ends show), thirteen across and two
 * deep per layer, each layer settling into the gaps of the one below. A full crib shows six
 * layers (156 logs, heaped over its rails) and the stack grows in proportion; the label gives
 * the count.
 */
const STACK = {
    layout: {
        columns: 13,
        rows: 2,
        spacingX: 0.4,
        spacingZ: 1.4,
        origin: [0, CRIB.floorY, 0],
        yaw: Math.PI / 2,
        stagger: "x",
        yawJitter: 0.03,
    },
    shown: 156,
} as const satisfies { layout: StackLayout; shown: number };
/** Over the heaped stack. */
const LABEL_Y = 3.1;

/**
 * The storage's log crib (map level 2), north of the lumber camp: an open-fronted log crib
 * with the logs stacked in it, the drop plate for logs in front of its west half and the take
 * plate in front of its east half. Mounted once the storage keeps logs; it pops up with the
 * map.
 */
export function WoodYard({ game }: { game: Game }) {
    const group = useRef<Group>(null);
    const pop = useRef<Pop>(createPop());
    const crib = useMemo(() => {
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
            crib.geometry.dispose();
            crib.material.dispose();
        },
        [crib],
    );
    useFrame((_, delta) => {
        if (group.current) {
            animatePop(group.current, true, pop.current, delta, game.world.time < 1);
        }
    });
    const limit = useStore(game.store, (s) => getLimit(s, STORAGE_INVENTORY, "log"));
    const stored = () => getCount(game.store.getState(), STORAGE_INVENTORY, "log");
    const playerOn = (pad: "yardDrop" | "log") => () => game.world.storage.activePad === pad;
    return (
        <group>
            <group position={[center.x, 0, center.z]}>
                <group ref={group}>
                    <mesh
                        geometry={crib.geometry}
                        material={crib.material}
                        castShadow
                        receiveShadow
                    />
                    <ResourceStack
                        resource="log"
                        capacity={STACK.shown}
                        fullAt={limit}
                        layout={STACK.layout}
                        count={stored}
                    />
                </group>
                <StockLabel
                    resources={LOGS}
                    capacity={() => limit}
                    count={stored}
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
            <TransferPlate
                x={takePads.log.x}
                z={takePads.log.z}
                size={PLATE_SIZE}
                direction="out"
                buildingSide="north"
                color={MARKER_COLORS.take}
                isActive={playerOn("log")}
            />
        </group>
    );
}
