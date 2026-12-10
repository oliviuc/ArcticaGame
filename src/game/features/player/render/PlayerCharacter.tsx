"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { BALANCE } from "@/game/content/balance";
import { useTranslation } from "@/game/core/i18n/i18n";
import { AnimatedCharacter, type CharacterPose } from "@/game/core/render/AnimatedCharacter";
import { interpolateMover, type GroundPose } from "@/game/core/render/interpolate";
import type { CharacterAnimation } from "@/game/core/render/models";
import { ResourceStack } from "@/game/core/render/ResourceStack";
import { BACK_STACK } from "@/game/core/render/resourceVisuals";
import { WorldLabel } from "@/game/core/render/WorldLabel";
import { getPlayerCatchProgress } from "@/game/features/gathering";
import { getFreeSpace, getCount } from "@/game/features/inventory";
import { PLAYER_INVENTORY } from "@/game/features/player";
import type { Game, SceneProps } from "@/game/state/game";
import type { PlayerActivity } from "@/game/state/gameWorld";

const ANIMATIONS: Readonly<Record<PlayerActivity, CharacterAnimation>> = {
    idle: "idle",
    walking: "walk",
    fishing: "holding-right",
    working: "interact-right",
};

/** Ring that fills while a fish is on the way, and a "FULL" tag when the bag is full. */
function PlayerStatus({ game }: { game: Game }) {
    const { t } = useTranslation();
    const ring = useRef<HTMLDivElement>(null);
    const full = useRef<HTMLDivElement>(null);
    useFrame(() => {
        const fishing = game.world.player.activity === "fishing";
        const isFull =
            getFreeSpace(game.store.getState(), PLAYER_INVENTORY) === 0 &&
            game.world.gathering.playerBlockedFull;
        if (ring.current) {
            ring.current.style.display = fishing ? "" : "none";
            if (fishing) {
                const turn = Math.min(getPlayerCatchProgress(game), 1);
                ring.current.style.setProperty("--progress", `${turn * 360}deg`);
            }
        }
        if (full.current) full.current.style.display = isFull ? "" : "none";
    });
    return (
        <WorldLabel y={2.55}>
            <div className="player-status">
                <div ref={ring} className="catch-ring" style={{ display: "none" }}>
                    <span aria-hidden>🐟</span>
                </div>
                <div ref={full} className="full-tag" style={{ display: "none" }}>
                    {t("world.full")}
                </div>
            </div>
        </WorldLabel>
    );
}

export function PlayerCharacter({ game, clock }: SceneProps) {
    const ground = useRef<GroundPose>({ x: 0, z: 0, heading: 0 });
    const pose = (out: CharacterPose) => {
        const player = game.world.player;
        interpolateMover(player, clock.alpha, ground.current);
        out.visible = true;
        out.x = ground.current.x;
        out.z = ground.current.z;
        out.heading = ground.current.heading;
        out.animation = ANIMATIONS[player.activity];
    };
    return (
        <AnimatedCharacter model="soldier" pose={pose}>
            <ResourceStack
                resource="fish"
                capacity={BALANCE.player.carryCapacity}
                layout={BACK_STACK}
                count={() => getCount(game.store.getState(), PLAYER_INVENTORY, "fish")}
            />
            <PlayerStatus game={game} />
        </AnimatedCharacter>
    );
}
