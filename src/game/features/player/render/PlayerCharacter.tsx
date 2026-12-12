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
import { CHOP_SWING_START, HeldAxe } from "@/game/core/render/characters/HeldAxe";
import { BACK_STACK } from "@/game/core/render/stacks/resourceVisuals";
import { WorldLabel } from "@/game/core/render/labels/WorldLabel";
import { isPlayerBlockedFull } from "@/game/features/gathering";
import { getCount, getFreeSpace } from "@/game/features/inventory";
import { getPlayerActivity, PLAYER_INVENTORY } from "@/game/features/player";
import type { Game, SceneProps } from "@/game/state/game";
import type { PlayerActivity } from "@/game/state/gameWorld";

/** Above the player's head, clear of their fish stack. */
const STATUS_Y = 2.55;

const ANIMATIONS: Readonly<Record<PlayerActivity, CharacterAnimation>> = {
    idle: "idle",
    walking: "walk",
    fishing: "holding-right",
    chopping: "attack-melee-right",
    working: "interact-right",
};

/** One axe swing per hit the simulation counts (BALANCE.forest.chopHits). */
const LOOP_SECONDS = {
    "attack-melee-right": BALANCE.forest.chopSeconds / BALANCE.forest.chopHits,
} as const;

/**
 * A "FULL" tag while the player stands at a dock or a tree with a full bag. Catch progress is
 * shown on the dock's ice ring (gathering's FishingSpots), chopping progress at the tree.
 */
function PlayerStatus({ game }: { game: Game }) {
    const { t } = useTranslation();
    const isFull = () =>
        isPlayerBlockedFull(game) && getFreeSpace(game.store.getState(), PLAYER_INVENTORY) === 0;
    return (
        <WorldLabel y={STATUS_Y} isVisible={isFull}>
            <div className="player-status">
                <div className="full-tag">{t("world.full")}</div>
            </div>
        </WorldLabel>
    );
}

export function PlayerCharacter({ game, clock }: SceneProps) {
    const pose = (out: CharacterPose) => {
        interpolateMover(game.world.player, clock.alpha, out);
        out.visible = true;
        const activity = getPlayerActivity(game);
        out.animation = ANIMATIONS[activity];
        out.holding = activity === "chopping";
    };
    return (
        <AnimatedCharacter
            model="soldier"
            pose={pose}
            loopSeconds={LOOP_SECONDS}
            loopStart={CHOP_SWING_START}
            rightHand={<HeldAxe />}
        >
            <CarriedStack
                capacity={BALANCE.player.carryCapacity}
                layout={BACK_STACK}
                count={(resource) => getCount(game.store.getState(), PLAYER_INVENTORY, resource)}
            />
            <PlayerStatus game={game} />
        </AnimatedCharacter>
    );
}
