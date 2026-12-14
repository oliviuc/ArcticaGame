"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { useStore } from "zustand";
import { BOOTH_IDS, boothPosition, type BoothId } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import { RESOURCE_IDS } from "@/game/content/resources";
import { GroundPad } from "@/game/core/render/ground/GroundPad";
import { MARKER_COLORS } from "@/game/core/render/ground/groundMarkers";
import { FISH_THICKNESS } from "@/game/core/render/models/fishModel";
import { Prop } from "@/game/core/render/models/Prop";
import { useStackCount } from "@/game/core/render/stacks/useStackCount";
import { ResourceStack } from "@/game/core/render/stacks/ResourceStack";
import { StockLabel } from "@/game/core/render/labels/StockLabel";
import type { StackLayout } from "@/game/core/render/stacks/UnitStack";
import { acceptsResource, boothInventoryId, getCount, getLimit } from "@/game/features/inventory";
import {
    BOOTH_CAPACITY,
    getBoothPoints,
    getBoothRuntime,
    isBoothBuilt,
} from "@/game/features/marketplace";
import { getMapLevel, moveWithMarket } from "@/game/features/terrain";
import type { SceneProps } from "@/game/state/game";
import { STALL } from "./marketStallGeometry";
import { MarketStall } from "./MarketStall";
import { animatePop, createPop, type Pop } from "@/game/core/render/motion/popWhenBuilt";
import { SquashGroup } from "@/game/core/render/motion/SquashGroup";

/**
 * Fish for sale lie in the counter's basket, on its ice (see `STALL.basket`), two side by side
 * per layer, head and tail swapping each layer, so they stack up as a tidy tower. Every fish the
 * counter holds is shown: a full counter is a tower of `FISH_SHOWN`.
 */
export const FISH_SHOWN = BOOTH_CAPACITY.fish;
export const DISPLAY_LAYOUT = {
    columns: 2,
    rows: 1,
    spacingX: 1,
    spacingZ: 0,
    size: 0.9,
    alternate: true,
    origin: [0, STALL.basket.bedTop + 0.01, STALL.basket.z],
    yawJitter: 0.04,
} satisfies StackLayout;

/**
 * Where the counter sells logs (map level 2), the logs for sale stand at its front west corner,
 * running back towards it, in place of the barrel. A full counter shows `LOGS_SHOWN`; the stack
 * grows in proportion (the label gives the exact count).
 */
export const LOGS_SHOWN = 8;
export const LOG_DISPLAY_LAYOUT = {
    columns: 2,
    rows: 1,
    spacingX: 0.4,
    spacingZ: 0,
    origin: [-1.45, 0, 1.05],
    yaw: Math.PI / 2,
    yawJitter: 0.04,
} satisfies StackLayout;

/** Top of a full counter's fish tower. */
const FISH_TOWER_TOP =
    DISPLAY_LAYOUT.origin[1] +
    Math.ceil(FISH_SHOWN / DISPLAY_LAYOUT.columns) * FISH_THICKNESS * DISPLAY_LAYOUT.size;

/** The stock label floats above the stall, over its counter, clear of a full fish tower. */
const STOCK_LABEL = { y: Math.max(5, FISH_TOWER_TOP + 0.8), z: STALL.backZ } as const;

/** What stands on and beside one counter: the goods for sale, a crate, and a barrel where no logs are sold. */
function BoothModel({ game, booth }: Pick<SceneProps, "game"> & { booth: BoothId }) {
    const group = useRef<Group>(null);
    const pop = useRef<Pop>(createPop());
    const inventory = boothInventoryId(booth);
    const sellsLogs = useStore(game.store, (s) => acceptsResource(s, inventory, "log"));
    useFrame((_, delta) => {
        if (!group.current) return;
        const built = isBoothBuilt(game.store.getState(), booth);
        animatePop(group.current, built, pop.current, delta, game.world.time < 1);
    });
    const stack = useStackCount(game, inventory, (resource) =>
        getCount(game.store.getState(), inventory, resource),
    );
    return (
        <group ref={group}>
            {sellsLogs ? (
                <ResourceStack
                    resource="log"
                    capacity={LOGS_SHOWN}
                    fullAt={BOOTH_CAPACITY.log}
                    layout={LOG_DISPLAY_LAYOUT}
                    count={() => stack("log")}
                />
            ) : (
                <Prop id="barrel-open" position={[-1.45, 0, 0.75]} />
            )}
            <Prop id="box-open" position={[1.4, 0, 0.75]} rotation-y={0.3} />
            <ResourceStack
                resource="fish"
                capacity={FISH_SHOWN}
                layout={DISPLAY_LAYOUT}
                count={() => stack("fish")}
            />
        </group>
    );
}

/** Behind-the-counter spot: the player sells here when no salesperson is hired. */
function OperatorPad({ game, booth }: Pick<SceneProps, "game"> & { booth: BoothId }) {
    const level = useStore(game.store, getMapLevel);
    const { operator } = getBoothPoints(level, booth);
    const at = boothPosition(level, booth);
    const runtime = getBoothRuntime(game, booth);
    return (
        <GroundPad
            x={operator.x - at.x}
            z={operator.z - at.z}
            radius={MAP.market.operatorZoneRadius}
            color={MARKER_COLORS.sell}
            isVisible={() => isBoothBuilt(game.store.getState(), booth) && !runtime.staffed}
            isActive={() => runtime.playerOperating}
        />
    );
}

/**
 * The market stall and, at each counter, its displayed stock and sell spot. When the map grows
 * and the market moves, each counter squashes away at its old place and springs up at the new
 * one (mapTransition.ts).
 */
export function Booths({ game, clock }: SceneProps) {
    const level = useStore(game.store, getMapLevel);
    return (
        <group>
            <MarketStall game={game} clock={clock} />
            {BOOTH_IDS.map((booth) => {
                const { x, z } = boothPosition(level, booth);
                return (
                    <SquashGroup
                        key={booth}
                        x={x}
                        z={z}
                        move={(out) => moveWithMarket(game, clock.alpha, x, z, out)}
                    >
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
                        <OperatorPad game={game} booth={booth} />
                    </SquashGroup>
                );
            })}
        </group>
    );
}
