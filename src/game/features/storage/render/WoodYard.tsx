"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, MeshBasicMaterial, MeshStandardMaterial, type Group } from "three";
import { useStore } from "zustand";
import { MAP } from "@/game/content/map";
import { MARKER_COLORS } from "@/game/core/render/ground/groundMarkers";
import { animatePop, createPop, type Pop } from "@/game/core/render/motion/popWhenBuilt";
import { useStackCount } from "@/game/core/render/stacks/useStackCount";
import { ResourceStack } from "@/game/core/render/stacks/ResourceStack";
import { createGlowTexture, LANTERN_GLOW_STOPS } from "@/game/core/render/lighting/glowTexture";
import { SeeThroughMeshes } from "@/game/core/render/seeThrough/SeeThroughMeshes";
import type { SeeThroughPart } from "@/game/core/render/seeThrough/seeThrough";
import { TransferPlate } from "@/game/core/render/plates/TransferPlate";
import type { StackLayout } from "@/game/core/render/stacks/UnitStack";
import { getCount, getLimit } from "@/game/features/inventory";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import type { Game } from "@/game/state/game";
import {
    createWoodYardGeometry,
    createWoodYardGlass,
    createWoodYardHalos,
    CRIB,
    CRIB_SIGN,
} from "./woodYardGeometry";
import { StockSign } from "./StockSign";

const { center, dropPad, takePads, padRadius } = MAP.woodYard;
const PLATE_SIZE = padRadius * 2;
/** The lanterns' soft halos: how wide, and how strong. */
const LANTERN_GLOW = { size: 1.7, opacity: 0.6 } as const;

/**
 * The logs in the shed: pointing at the camera (their sawn ends show), thirteen across and two
 * deep per layer, each layer settling into the gaps of the one below. A full shed shows six
 * layers (156 logs, up to its beams) and the stack grows in proportion; the sign gives the
 * count.
 */
export const STACK = {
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

/**
 * The storage's log crib (map level 2), north of the lumber camp: an open-fronted log shed
 * under a snowy gable roof (see-through around the player) with the logs stacked in it, the
 * stock sign on its roof, glowing lanterns, the drop plate for logs in front of its west half
 * and the take plate in front of its east half. Mounted once the storage keeps logs; it pops up with the
 * map.
 */
export function WoodYard({ game }: { game: Game }) {
    const group = useRef<Group>(null);
    const pop = useRef<Pop>(createPop());
    const crib = useMemo(() => {
        const shed = createWoodYardGeometry();
        const glass = createWoodYardGlass();
        const halos = createWoodYardHalos(LANTERN_GLOW.size);
        const glow = createGlowTexture(LANTERN_GLOW_STOPS);
        const materials = {
            shed: new MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.85,
                flatShading: true,
            }),
            glass: new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
            halos: new MeshBasicMaterial({
                map: glow,
                transparent: true,
                opacity: LANTERN_GLOW.opacity,
                blending: AdditiveBlending,
                depthWrite: false,
                toneMapped: false,
            }),
        };
        const parts: readonly SeeThroughPart[] = [{ geometry: shed, material: materials.shed }];
        return {
            parts,
            glass,
            halos,
            materials,
            dispose() {
                for (const geometry of [shed, glass, halos]) geometry.dispose();
                for (const material of Object.values(materials)) material.dispose();
                glow.dispose();
            },
        };
    }, []);
    useEffect(() => () => crib.dispose(), [crib]);
    useFrame((_, delta) => {
        if (group.current) {
            animatePop(group.current, true, pop.current, delta, game.world.time < 1);
        }
    });
    const stack = useStackCount(game, STORAGE_INVENTORY, (resource) =>
        getCount(game.store.getState(), STORAGE_INVENTORY, resource),
    );
    const limit = useStore(game.store, (s) => getLimit(s, STORAGE_INVENTORY, "log"));
    const stored = () => getCount(game.store.getState(), STORAGE_INVENTORY, "log");
    const playerOn = (pad: "yardDrop" | "log") => () => game.world.storage.activePad === pad;
    return (
        <group>
            <group position={[center.x, 0, center.z]}>
                <group ref={group}>
                    <SeeThroughMeshes parts={crib.parts} />
                    <mesh geometry={crib.glass} material={crib.materials.glass} />
                    <mesh geometry={crib.halos} material={crib.materials.halos} renderOrder={2} />
                    <ResourceStack
                        resource="log"
                        capacity={STACK.shown}
                        fullAt={limit}
                        layout={STACK.layout}
                        count={() => stack("log")}
                        insideSeeThrough
                    />
                    <group position={[0, CRIB_SIGN.y, CRIB_SIGN.z]} rotation-x={-CRIB_SIGN.tilt}>
                        <StockSign
                            resource="log"
                            count={stored}
                            capacity={limit}
                            shape={CRIB_SIGN}
                        />
                    </group>
                </group>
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
