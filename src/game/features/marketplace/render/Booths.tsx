"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { useStore } from "zustand";
import { BOOTH_IDS, BOOTHS, type BoothId } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import { RESOURCE_IDS } from "@/game/content/resources";
import { GroundPad } from "@/game/core/render/GroundPad";
import { MARKER_COLORS } from "@/game/core/render/groundMarkers";
import { Prop } from "@/game/core/render/Prop";
import { ResourceStack } from "@/game/core/render/ResourceStack";
import { StockLabel } from "@/game/core/render/StockLabel";
import type { StackLayout } from "@/game/core/render/UnitStack";
import { acceptsResource, boothInventoryId, getCount, getLimit } from "@/game/features/inventory";
import {
    BOOTH_CAPACITY,
    getBoothPoints,
    getBoothRuntime,
    isBoothBuilt,
} from "@/game/features/marketplace";
import type { SceneProps } from "@/game/state/game";
import { STALL } from "./marketStallGeometry";
import { MarketStall } from "./MarketStall";
import { animatePop, createPop, type Pop } from "@/game/core/render/popWhenBuilt";

/**
 * Fish for sale lie in the counter's basket, on its ice (see `STALL.basket`), 2 x 2 per layer;
 * they are drawn larger (see RESOURCE_VISUALS). A full counter shows `FISH_SHOWN` of them; the
 * pile grows in proportion (the label gives the exact count).
 */
const FISH_SHOWN = 20;
const DISPLAY_LAYOUT = {
    columns: 2,
    rows: 2,
    spacingX: 0.85,
    spacingZ: 0.4,
    origin: [0, STALL.basket.bedTop + 0.01, STALL.basket.z],
    yawJitter: 0.12,
} satisfies StackLayout;

/**
 * Where the counter sells wood (map level 2), logs and plank bundles for sale stand at its front
 * corners, running back towards it, in place of the barrel and the crate. A full counter shows
 * `shown` units; the stacks grow in proportion (the label gives the exact count).
 */
const WOOD_DISPLAY = {
    log: {
        layout: {
            columns: 2,
            rows: 1,
            spacingX: 0.4,
            spacingZ: 0,
            origin: [-1.45, 0, 1.05],
            yaw: Math.PI / 2,
            yawJitter: 0.04,
        } satisfies StackLayout,
        shown: 8,
    },
    plank: {
        layout: {
            columns: 1,
            rows: 1,
            spacingX: 0,
            spacingZ: 0,
            origin: [1.2, 0, 1.1],
            yaw: Math.PI / 2,
            yawJitter: 0.06,
        } satisfies StackLayout,
        shown: 8,
    },
} as const;

/** The stock label floats above the stall, over its counter. */
const STOCK_LABEL = { y: 5, z: STALL.backZ } as const;

/** What stands on and beside one counter: the goods for sale, and crates where no wood is sold. */
function BoothModel({ game, booth }: Pick<SceneProps, "game"> & { booth: BoothId }) {
    const group = useRef<Group>(null);
    const pop = useRef<Pop>(createPop());
    const inventory = boothInventoryId(booth);
    const sellsWood = useStore(game.store, (s) => acceptsResource(s, inventory, "log"));
    useFrame((_, delta) => {
        if (!group.current) return;
        const built = isBoothBuilt(game.store.getState(), booth);
        animatePop(group.current, built, pop.current, delta, game.world.time < 1);
    });
    const count = (resource: "fish" | "log" | "plank") => () =>
        getCount(game.store.getState(), inventory, resource);
    return (
        <group ref={group}>
            {sellsWood ? (
                (["log", "plank"] as const).map((resource) => (
                    <ResourceStack
                        key={resource}
                        resource={resource}
                        capacity={WOOD_DISPLAY[resource].shown}
                        fullAt={BOOTH_CAPACITY[resource]}
                        layout={WOOD_DISPLAY[resource].layout}
                        count={count(resource)}
                    />
                ))
            ) : (
                <>
                    <Prop id="barrel-open" position={[-1.45, 0, 0.75]} />
                    <Prop id="box-open" position={[1.4, 0, 0.75]} rotation-y={0.3} />
                </>
            )}
            <ResourceStack
                resource="fish"
                capacity={FISH_SHOWN}
                fullAt={BOOTH_CAPACITY.fish}
                layout={DISPLAY_LAYOUT}
                count={count("fish")}
            />
        </group>
    );
}

/** Behind-the-counter spot: the player sells here when no salesperson is hired. */
function OperatorPad({ game, booth }: Pick<SceneProps, "game"> & { booth: BoothId }) {
    const { operator } = getBoothPoints(booth);
    const runtime = getBoothRuntime(game, booth);
    return (
        <GroundPad
            x={operator.x}
            z={operator.z}
            radius={MAP.market.operatorZoneRadius}
            color={MARKER_COLORS.sell}
            isVisible={() => isBoothBuilt(game.store.getState(), booth) && !runtime.staffed}
            isActive={() => runtime.playerOperating}
        />
    );
}

/** The market stall and, at each counter, its displayed stock and sell spot. */
export function Booths({ game }: SceneProps) {
    return (
        <group>
            <MarketStall game={game} />
            {BOOTH_IDS.map((booth) => {
                const { x, z } = BOOTHS[booth].position;
                return (
                    <group key={booth}>
                        <group position={[x, 0, z]}>
                            <BoothModel game={game} booth={booth} />
                            <group position={[0, 0, STOCK_LABEL.z]}>
                                <StockLabel
                                    resources={RESOURCE_IDS}
                                    capacity={(resource) =>
                                        getLimit(
                                            game.store.getState(),
                                            boothInventoryId(booth),
                                            resource,
                                        )
                                    }
                                    count={(resource) =>
                                        getCount(
                                            game.store.getState(),
                                            boothInventoryId(booth),
                                            resource,
                                        )
                                    }
                                    y={STOCK_LABEL.y}
                                    warnWhen="empty"
                                    isVisible={() => isBoothBuilt(game.store.getState(), booth)}
                                />
                            </group>
                        </group>
                        <OperatorPad game={game} booth={booth} />
                    </group>
                );
            })}
        </group>
    );
}
