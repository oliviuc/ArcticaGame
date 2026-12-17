"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { MeshStandardMaterial, type Group, type MeshBasicMaterial } from "three";
import { useStore } from "zustand";
import { PRODUCTION_IDS, PRODUCTIONS, type ProductionId } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import { PURCHASES } from "@/game/content/purchases";
import { MARKER_COLORS } from "@/game/core/render/ground/groundMarkers";
import { animatePop, createPop } from "@/game/core/render/motion/popWhenBuilt";
import { TransferPlate } from "@/game/core/render/plates/TransferPlate";
import { ResourceStack } from "@/game/core/render/stacks/ResourceStack";
import { useStackCount } from "@/game/core/render/stacks/useStackCount";
import { getCount, getLimit, hopperInventoryId } from "@/game/features/inventory";
import {
    getIngredients,
    getProductionRuntime,
    isProductionBuilt,
} from "@/game/features/production";
import { getMaterialsBrought, isPurchaseAvailable } from "@/game/features/purchases";
import type { SceneProps } from "@/game/state/game";
import { CanneryWorks } from "./CanneryWorks";
import { GrillWorks } from "./GrillWorks";
import { createBuildingGeometry, createFootprintGeometry } from "./productionGeometry";
import { hopperPile, SITE_PILES } from "./productionLayout";

const PLATE_SIZE = 1.9;
/** The side of its drop plate each building stands on. */
const BUILDING_SIDE = { grill: "north", cannery: "north" } as const;

/**
 * A built grill or cannery: the building, a pile per ingredient in its hopper, its machine at
 * work and its drop plate. It runs by itself whenever its hopper has every ingredient.
 */
function Building({ game, clock, building }: SceneProps & { building: ProductionId }) {
    const place = MAP[building];
    const { input, extra } = PRODUCTIONS[building];
    const hopper = hopperInventoryId(building);
    const group = useRef<Group>(null);
    const pop = useRef(createPop());
    // Standing when the game loads: no pop.
    const instant = useRef(game.world.time < 1);
    const look = useMemo(
        () => ({
            geometry: createBuildingGeometry(building),
            material: new MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.8,
                flatShading: true,
            }),
        }),
        [building],
    );
    useEffect(
        () => () => {
            look.geometry.dispose();
            look.material.dispose();
        },
        [look],
    );
    useFrame((_, delta) => {
        if (group.current) animatePop(group.current, true, pop.current, delta, instant.current);
    });
    const stack = useStackCount(game, hopper, (resource) =>
        getCount(game.store.getState(), hopper, resource),
    );
    const limit = useStore(game.store, (s) => getLimit(s, hopper, input));
    return (
        <>
            <group position={[place.center.x, 0, place.center.z]}>
                <group ref={group}>
                    <mesh
                        geometry={look.geometry}
                        material={look.material}
                        castShadow
                        receiveShadow
                    />
                    {getIngredients(building).map((resource) => {
                        const pile = hopperPile(building, resource);
                        return (
                            <ResourceStack
                                key={resource}
                                resource={resource}
                                capacity={pile.shown}
                                fullAt={limit}
                                layout={pile.layout}
                                count={() => stack(resource)}
                            />
                        );
                    })}
                    {building === "grill" ? (
                        <GrillWorks game={game} clock={clock} />
                    ) : (
                        <CanneryWorks game={game} clock={clock} />
                    )}
                </group>
            </group>
            <TransferPlate
                x={place.dropPad.x}
                z={place.dropPad.z}
                size={PLATE_SIZE}
                direction="in"
                buildingSide={BUILDING_SIDE[building]}
                color={MARKER_COLORS.work}
                badge={input}
                secondBadge={extra}
                isActive={() => getProductionRuntime(game, building).playerOnPlate}
            />
        </>
    );
}

/** The plot's blueprint: faint, firming up as the materials come in; its outline pulses. */
const SITE_LOOK = { color: "#8fd8ff", opacity: 0.12, filled: 0.24, pulse: 0.05 } as const;

/**
 * The plot of a building that can be bought: its outline pulsing on the snow, a see-through
 * blueprint of the building and the materials brought so far, piled where its hopper will stand.
 */
function Site({ game, building }: Pick<SceneProps, "game"> & { building: ProductionId }) {
    const place = MAP[building];
    const materials = PURCHASES[building].materials;
    const ghost = useRef<MeshBasicMaterial>(null);
    const outline = useRef<MeshBasicMaterial>(null);
    const look = useMemo(
        () => ({
            body: createBuildingGeometry(building),
            footprint: createFootprintGeometry(building),
        }),
        [building],
    );
    useEffect(
        () => () => {
            look.body.dispose();
            look.footprint.dispose();
        },
        [look],
    );
    const brought = () => getMaterialsBrought(game.store.getState(), building);
    useFrame(() => {
        const share = materials ? Math.min(brought() / materials.amount, 1) : 0;
        const pulse = 0.5 + 0.5 * Math.sin(game.world.time * 4);
        if (ghost.current) {
            ghost.current.opacity =
                SITE_LOOK.opacity + SITE_LOOK.filled * share + SITE_LOOK.pulse * pulse;
        }
        if (outline.current) outline.current.opacity = 0.45 + 0.4 * pulse;
    });
    return (
        <group position={[place.center.x, 0, place.center.z]}>
            <mesh geometry={look.body} renderOrder={2}>
                <meshBasicMaterial
                    ref={ghost}
                    color={SITE_LOOK.color}
                    transparent
                    opacity={SITE_LOOK.opacity}
                    depthWrite={false}
                />
            </mesh>
            <mesh geometry={look.footprint}>
                <meshBasicMaterial ref={outline} color="#ffffff" transparent opacity={0.6} />
            </mesh>
            {materials && (
                <ResourceStack
                    resource={materials.resource}
                    capacity={materials.amount}
                    layout={SITE_PILES[building]}
                    count={brought}
                />
            )}
        </group>
    );
}

/** One building's place: its plot while it can be bought, the building once it stands. */
function ProductionPlace({ game, clock, building }: SceneProps & { building: ProductionId }) {
    const built = useStore(game.store, (s) => isProductionBuilt(s, building));
    const available = useStore(game.store, (s) => isPurchaseAvailable(s, building));
    if (built) return <Building game={game} clock={clock} building={building} />;
    if (available) return <Site game={game} building={building} />;
    return null;
}

/**
 * The grill and the cannery (map level 2): their plots until they are bought, then the
 * buildings at work. What they make lies on the storage's piles beside them (storage's render).
 */
export function ProductionBuildings({ game, clock }: SceneProps) {
    return (
        <>
            {PRODUCTION_IDS.map((building) => (
                <ProductionPlace key={building} game={game} clock={clock} building={building} />
            ))}
        </>
    );
}
