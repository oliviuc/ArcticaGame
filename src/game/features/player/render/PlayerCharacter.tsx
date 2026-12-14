"use client";

import { BALANCE } from "@/game/content/balance";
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
import { WorldLabel } from "@/game/core/render/labels/WorldLabel";
import { isPlayerBlockedFull } from "@/game/features/gathering";
import { useStackCount } from "@/game/core/render/stacks/useStackCount";
import { getCount, getFreeSpaceFor } from "@/game/features/inventory";
import { getPlayerActivity, PLAYER_INVENTORY } from "@/game/features/player";
import type { Game, SceneProps } from "@/game/state/game";
import type { PlayerActivity } from "@/game/state/gameWorld";

/** Above the player's head, clear of their fish stack. */
const STATUS_Y = 2.55;

const ANIMATIONS: Readonly<Record<PlayerActivity, CharacterAnimation>> = {
    idle: "idle",
    walking: "walk",
    fishing: "holding-right",
    chopping: "interact-right",
    working: "interact-right",
};

/**
 * A "FULL" tag while the player stands at a dock carrying all the fish they can. Catch progress is
 * shown on the dock's ice ring (gathering's FishingSpots), chopping progress at the tree.
 */
function PlayerStatus({ game }: { game: Game }) {
    const { t } = useTranslation();
    const isFull = () =>
        isPlayerBlockedFull(game) &&
        getFreeSpaceFor(game.store.getState(), PLAYER_INVENTORY, "fish") === 0;
    return (
        <WorldLabel y={STATUS_Y} isVisible={isFull}>
            <div className="player-status">
                <div className="full-tag">{t("world.full")}</div>
            </div>
        </WorldLabel>
    );
}

export function PlayerCharacter({ game, clock }: SceneProps) {
    const carriedCount = useStackCount(game, PLAYER_INVENTORY, (resource) =>
        getCount(game.store.getState(), PLAYER_INVENTORY, resource),
    );
    const pose = (out: CharacterPose) => {
        interpolateMover(game.world.player, clock.alpha, out);
        out.visible = true;
        const activity = getPlayerActivity(game);
        out.animation = ANIMATIONS[activity];
    };
    return (
        <AnimatedCharacter model="soldier" pose={pose}>
            <CarriedStack
                capacity={BALANCE.player.carryPerGood}
                layout={BACK_STACK}
                count={carriedCount}
                order={() => getCarryOrder(game, PLAYER_INVENTORY)}
            />
            <PlayerStatus game={game} />
        </AnimatedCharacter>
    );
}
