"use client";

import { WinterHat, SnowTrail } from "./PlayerEffects";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { useTranslation } from "@/game/core/i18n/i18n";
import {
    AnimatedCharacter,
    type CharacterPose,
} from "@/game/core/render/characters/AnimatedCharacter";
import { interpolateMover } from "@/game/core/render/motion/interpolate";
import type { CharacterAnimation } from "@/game/core/render/models/models";
import { CarriedStack } from "@/game/core/render/stacks/CarriedStack";
import { getCarryOrder } from "@/game/core/render/stacks/carryOrder";
import { BACK_STACK } from "@/game/core/render/stacks/resourceVisuals";
import { HealthBars, type HealthBarRead } from "@/game/core/render/labels/HealthBars";
import { WorldLabel } from "@/game/core/render/labels/WorldLabel";
import { lerp } from "@/game/core/render/motion/interpolate";
import { isPlayerBlockedFull } from "@/game/features/gathering";
import { isPlayerHuntBlocked } from "@/game/features/hunting";
import { isPlayerMiningBlocked } from "@/game/features/mining";
import { useStackCount } from "@/game/core/render/stacks/useStackCount";
import { getCount, getFreeSpaceFor, getLimit } from "@/game/features/inventory";
import { useStore } from "zustand";
import {
    getPlayerActivity,
    getPlayerHealth,
    isPlayerFainted,
    PLAYER_INVENTORY,
} from "@/game/features/player";
import type { Game, SceneProps } from "@/game/state/game";
import type { PlayerActivity } from "@/game/state/gameWorld";

/** Above the player's head, clear of their fish stack. */
const STATUS_Y = 2.55;
/** The health bar, above the status tags; shown while the player is hurt. */
const HEALTH_BAR_Y = 3.7;
const MAX_HEALTH = BALANCE.player.health.max;

const ANIMATIONS: Readonly<Record<PlayerActivity, CharacterAnimation>> = {
    idle: "idle",
    walking: "walk",
    fishing: "holding-right",
    chopping: "attack-melee-right",
    working: "interact-right",
    hunting: "attack-melee-right",
    mining: "attack-melee-right",
    fainted: "sit",
};

/**
 * A "KNOCKED OUT" tag while the player lies fainted from bear bites, and a "FULL" tag while the player stands at a dock carrying all the fish they can, or by a bear
 * or an ore rock with no room for its meat or metal. Catch progress is shown on the dock's ice
 * ring (gathering's FishingSpots), chopping progress at the tree.
 */
function PlayerStatus({ game }: { game: Game }) {
    const { t } = useTranslation();
    const isFull = () =>
        (isPlayerBlockedFull(game) &&
            getFreeSpaceFor(game.store.getState(), PLAYER_INVENTORY, "fish") === 0) ||
        isPlayerHuntBlocked(game) ||
        isPlayerMiningBlocked(game);
    return (
        <>
            <WorldLabel y={STATUS_Y} isVisible={isFull}>
                <div className="player-status">
                    <div className="full-tag">{t("world.full")}</div>
                </div>
            </WorldLabel>
            <WorldLabel y={STATUS_Y} isVisible={() => isPlayerFainted(game)}>
                <div className="player-status">
                    <div className="knocked-out-tag">{t("world.fainted")}</div>
                </div>
            </WorldLabel>
        </>
    );
}

export function PlayerCharacter({ game, clock }: SceneProps) {
    // The stack on their back is sized for the bag, which a backpack upgrade makes bigger.
    const bag = useStore(game.store, (s) => getLimit(s, PLAYER_INVENTORY, "fish"));
    const carriedCount = useStackCount(game, PLAYER_INVENTORY, (resource) =>
        getCount(game.store.getState(), PLAYER_INVENTORY, resource),
    );
    const pose = (out: CharacterPose) => {
        interpolateMover(game.world.player, clock.alpha, out);
        out.visible = true;
        const activity = getPlayerActivity(game);
        out.animation = ANIMATIONS[activity];
        const age = game.world.time - game.world.player.dashAt + (clock.alpha - 1) * STEP_SECONDS;
        const glide = Math.max(0, Math.min(1, age / BALANCE.player.dash.seconds));
        out.snapY = true;
        out.y = 0.47 * Math.sin(glide * Math.PI);
        out.stretch = 1 - 0.16 * Math.sin(glide * Math.PI) + 0.09 * Math.sin(glide * Math.PI * 2);
    };
    const readHealth = (_: number, out: HealthBarRead) => {
        const health = getPlayerHealth(game);
        if (health >= MAX_HEALTH) return;
        const p = game.world.player;
        out.x = lerp(p.prevX, p.x, clock.alpha);
        out.z = lerp(p.prevZ, p.z, clock.alpha);
        out.y = HEALTH_BAR_Y;
        out.share = health / MAX_HEALTH;
        out.active = true;
    };
    return (
        <>
            <SnowTrail game={game} clock={clock} />
            <AnimatedCharacter model="soldier" pose={pose} headwear={<WinterHat />}>
                <CarriedStack
                    key={bag}
                    capacity={bag}
                    layout={BACK_STACK}
                    count={carriedCount}
                    order={() => getCarryOrder(game, PLAYER_INVENTORY)}
                />
                <PlayerStatus game={game} />
            </AnimatedCharacter>
            <HealthBars name="PlayerHealth" count={1} read={readHealth} size={1.2} />
        </>
    );
}
