import { AirMail } from "@/game/features/freight/render/AirMail";
import { useMemo } from "react";
import { useStore } from "zustand";
import { MAP_LEVELS } from "@/game/content/mapLevels";
import { Customers } from "@/game/features/customers/render/Customers";
import { useCustomerHauls } from "@/game/features/customers/render/customerHauls";
import { ServeRings } from "@/game/features/customers/render/ServeRings";
import { CashFx } from "@/game/features/economy/render/CashFx";
import { CashPiles } from "@/game/features/economy/render/CashPiles";
import { MoneyPopups } from "@/game/features/economy/render/MoneyPopups";
import { AxeImpacts } from "@/game/features/gathering/render/AxeImpacts";
import { GroundLoot } from "@/game/features/groundLoot/render/GroundLoot";
import { FishingSpots } from "@/game/features/gathering/render/FishingSpots";
import { ChoppingAxes } from "@/game/features/gathering/render/ChoppingAxes";
import { TreeRings } from "@/game/features/gathering/render/TreeRings";
import { TransferFx } from "@/game/features/inventory/render/TransferFx";
import { Market } from "@/game/features/marketplace/render/Market";
import { PlayerCharacter } from "@/game/features/player/render/PlayerCharacter";
import { PurchasePads } from "@/game/features/purchases/render/PurchasePads";
import { FishermanChairs } from "@/game/features/staff/render/FishermanChairs";
import { HireArrivalFx } from "@/game/features/staff/render/HireArrivalFx";
import { LumberCamp } from "@/game/features/staff/render/LumberCamp";
import { Workers } from "@/game/features/staff/render/Workers";
import { StorageYard } from "@/game/features/storage/render/StorageYard";
import { Terrain } from "@/game/features/terrain/render/Terrain";
import { getMapLevel, forestWildsUnlocked, oreUnlocked } from "@/game/features/terrain";
import { GuideArrow } from "@/game/features/tutorial/render/GuideArrow";
import { Bears } from "@/game/features/hunting/render/Bears";
import { OreRocks } from "@/game/features/mining/render/OreRocks";
import { ProductionBuildings } from "@/game/features/production/render/ProductionBuildings";
import type { Game, RenderClock } from "@/game/state/game";
import {
    createAnchorResolver,
    createCustomerResolver,
    MACHINE_ANCHORS,
    resolveSpotSource,
} from "./inventoryAnchors";

interface GameSceneProps {
    readonly game: Game;
    readonly clock: RenderClock;
}

/**
 * Keep the forest's instance buffers, labels and frame hooks (its trees, bears and ore rocks)
 * out of the starting village.
 */
function ForestGathering({ game, clock }: GameSceneProps) {
    const level = useStore(game.store, getMapLevel);
    const wilds = useStore(game.store, forestWildsUnlocked);
    const ore = useStore(game.store, oreUnlocked);
    if (!MAP_LEVELS[level].forest) return null;
    return (
        <>
            <TreeRings game={game} clock={clock} />
            <ChoppingAxes game={game} clock={clock} />
            <AxeImpacts game={game} clock={clock} />
            <GroundLoot game={game} clock={clock} />
            {wilds && <Bears game={game} clock={clock} />}
            {ore && <OreRocks game={game} clock={clock} />}
        </>
    );
}

/**
 * Every feature's world renderer, in draw order. A new feature's renderer is mounted by adding
 * one line here; the canvas, lights and camera live in `GameCanvas`.
 */
export function GameScene({ game, clock }: GameSceneProps) {
    const resolveAnchor = useMemo(() => createAnchorResolver(game, clock), [game, clock]);
    const hauls = useCustomerHauls(game);
    const resolveCustomer = useMemo(
        () => createCustomerResolver(game, clock, hauls),
        [game, clock, hauls],
    );

    return (
        <>
            <Terrain game={game} clock={clock} />
            <AirMail game={game} clock={clock} />
            <FishingSpots game={game} clock={clock} />
            <ForestGathering game={game} clock={clock} />
            <StorageYard game={game} clock={clock} />
            <LumberCamp game={game} clock={clock} />
            <ProductionBuildings game={game} clock={clock} />
            <FishermanChairs />
            <Market game={game} clock={clock} />
            <CashPiles game={game} clock={clock} />
            <PurchasePads game={game} clock={clock} />
            <PlayerCharacter game={game} clock={clock} />
            <Workers game={game} clock={clock} />
            <HireArrivalFx game={game} clock={clock} />
            <ServeRings game={game} clock={clock} />
            <Customers game={game} clock={clock} hauls={hauls} />
            <TransferFx
                game={game}
                clock={clock}
                resolveAnchor={resolveAnchor}
                resolveSource={resolveSpotSource}
                resolveCustomer={resolveCustomer}
                machines={MACHINE_ANCHORS}
            />
            <CashFx game={game} clock={clock} />
            <MoneyPopups game={game} clock={clock} />
            <GuideArrow game={game} clock={clock} />
        </>
    );
}
