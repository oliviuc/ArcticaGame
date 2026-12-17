"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useState } from "react";
import { useStore } from "zustand";
import {
    BOOTH_IDS,
    marketOrigin,
    marketWidth,
    type BoothId,
    type MarketLevel,
} from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import { RESOURCE_IDS, type ResourceId } from "@/game/content/resources";
import { useTranslation } from "@/game/core/i18n/i18n";
import { recordFrom } from "@/game/core/records";
import { GroundPad } from "@/game/core/render/ground/GroundPad";
import { MARKER_COLORS } from "@/game/core/render/ground/groundMarkers";
import { SquashGroup } from "@/game/core/render/motion/SquashGroup";
import { ResourceStack } from "@/game/core/render/stacks/ResourceStack";
import { useStackCount } from "@/game/core/render/stacks/useStackCount";
import { getCount, getLimit } from "@/game/features/inventory";
import {
    getBoothPoints,
    getBoothRuntime,
    getMarketLevel,
    isBoothBuilt,
    MARKET_INVENTORY,
} from "@/game/features/marketplace";
import { getMapLevel, moveWithMarket } from "@/game/features/terrain";
import type { Game, SceneProps } from "@/game/state/game";
import { getShelfDisplay, SHELF_GOODS, shelfGoods } from "./marketShelves";
import { MarketHall, type HallBuzz } from "./MarketHall";
import { MarketPartyFx } from "./MarketPartyFx";
import { MarketUpgradeFx } from "./MarketUpgradeFx";

/** One good on the shelves: every unit in stock, landing when its delivery does. */
function ShelfGoods({
    game,
    market,
    goods,
    resource,
    count,
}: Pick<SceneProps, "game"> & {
    market: MarketLevel;
    goods: number;
    resource: ResourceId;
    count: (resource: ResourceId) => number;
}) {
    const limit = useStore(game.store, (s) => getLimit(s, MARKET_INVENTORY, resource));
    const { layout, shown } = getShelfDisplay(market, goods, resource);
    if (limit <= 0) return null;
    return (
        <ResourceStack
            resource={resource}
            capacity={shown}
            fullAt={limit}
            layout={layout}
            count={() => count(resource)}
        />
    );
}

/** Behind-the-counter spot: the player sells here when no cashier works that counter. */
function OperatorPad({ game, booth }: Pick<SceneProps, "game"> & { booth: BoothId }) {
    const level = useStore(game.store, getMapLevel);
    const { operator } = getBoothPoints(level, booth);
    const origin = marketOrigin(level);
    const runtime = getBoothRuntime(game, booth);
    return (
        <GroundPad
            x={operator.x - origin.x}
            z={operator.z - origin.z}
            radius={MAP.market.operatorZoneRadius}
            color={MARKER_COLORS.sell}
            onDeck
            isVisible={() => isBoothBuilt(game.store.getState(), booth) && !runtime.staffed}
            isActive={() => runtime.playerOperating}
        />
    );
}

/** How the hall's jump at a sale fades (seconds), and how much harder a VIP's sale kicks. */
const SALE_KICK = { seconds: 0.3, vip: 1.7 } as const;

/**
 * The trade as the hall shows it (`HallBuzz`): every sale kicks the hall and rings its counter's
 * bell, and rush hour sets its lights chasing.
 */
function useHallBuzz(game: Game): HallBuzz {
    const [buzz] = useState((): HallBuzz => ({
        kick: 0,
        rung: recordFrom(BOOTH_IDS, () => Infinity),
        rush: false,
    }));
    useEffect(() => {
        const offSale = game.events.on("saleCompleted", ({ booth, vip }) => {
            buzz.kick = vip ? SALE_KICK.vip : 1;
            buzz.rung[booth] = 0;
        });
        const offRush = game.events.on("rushStarted", () => {
            buzz.rush = true;
        });
        const offCalm = game.events.on("rushEnded", () => {
            buzz.rush = false;
        });
        return () => {
            offSale();
            offRush();
            offCalm();
        };
    }, [game, buzz]);
    useFrame((_, delta) => fadeHallBuzz(buzz, delta));
    return buzz;
}

/** Lets the last sale's kick die away and ages the bells' rings. */
function fadeHallBuzz(buzz: HallBuzz, delta: number): void {
    buzz.kick = Math.max(0, buzz.kick - delta / SALE_KICK.seconds);
    for (const booth of BOOTH_IDS) buzz.rung[booth] += delta;
}

/** The halls on show: the current one, and the one it replaced while that squashes away. */
interface Halls {
    readonly shown: MarketLevel;
    readonly leaving: MarketLevel | null;
    /** The current hall was just upgraded to, so it builds itself with a celebration. */
    readonly celebrate: boolean;
}

/**
 * The market: one hall that grows a level with each upgrade (wider, taller, grander), its
 * storage on the shelves behind the counters, its stock on the sign and a sell spot behind each
 * open counter. When the map grows and the market moves, it squashes away at its old place and
 * springs up at the new one (mapTransition.ts).
 */
export function Market({ game, clock }: SceneProps) {
    const level = useStore(game.store, getMapLevel);
    const market = useStore(game.store, getMarketLevel);
    const goods = useStore(game.store, shelfGoods);
    const sellsLogs = (goods & SHELF_GOODS.log) !== 0;
    const { t } = useTranslation();
    const label = t("world.market").toLocaleUpperCase();
    const [halls, setHalls] = useState<Halls>({ shown: market, leaving: null, celebrate: false });
    if (halls.shown !== market) {
        // An upgrade (a save loading in its first second just stands there already).
        setHalls({ shown: market, leaving: halls.shown, celebrate: game.world.time >= 1 });
    }
    const count = useStackCount(game, MARKET_INVENTORY, (resource) =>
        getCount(game.store.getState(), MARKET_INVENTORY, resource),
    );
    /** The sign's numbers tick up as each delivery lands on the shelves. */
    const stock = {
        count,
        capacity: (resource: ResourceId) =>
            getLimit(game.store.getState(), MARKET_INVENTORY, resource),
    };
    const buzz = useHallBuzz(game);
    const origin = marketOrigin(level);
    const half = marketWidth(market) / 2;
    const center = { x: origin.x + half, z: origin.z };
    return (
        <>
            <SquashGroup
                x={center.x}
                z={center.z}
                move={(out) => moveWithMarket(game, clock.alpha, center.x, center.z, out)}
            >
                <group position-x={-half}>
                    {halls.leaving !== null && (
                        <MarketHall
                            key={halls.leaving}
                            market={halls.leaving}
                            sellsLogs={sellsLogs}
                            stock={stock}
                            label={label}
                            celebrate={false}
                            leaving
                            onGone={() => setHalls((now) => ({ ...now, leaving: null }))}
                        />
                    )}
                    <MarketHall
                        key={market}
                        market={market}
                        sellsLogs={sellsLogs}
                        stock={stock}
                        label={label}
                        celebrate={halls.celebrate}
                        buzz={buzz}
                    >
                        {RESOURCE_IDS.map((resource) => (
                            <ShelfGoods
                                key={resource}
                                game={game}
                                market={market}
                                goods={goods}
                                resource={resource}
                                count={count}
                            />
                        ))}
                    </MarketHall>
                    {BOOTH_IDS.map((booth) => (
                        <OperatorPad key={booth} game={game} booth={booth} />
                    ))}
                </group>
            </SquashGroup>
            <MarketUpgradeFx game={game} clock={clock} />
            <MarketPartyFx game={game} clock={clock} />
        </>
    );
}
