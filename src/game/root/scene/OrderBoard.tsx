import { type Group } from "three";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useStore } from "zustand";
import {
    CONFETTI,
    createBurstEffects,
    disposeBurstEffects,
    placeBurstEffects,
} from "@/game/core/render/effects/celebrationBursts";
import { WorldLabel } from "@/game/core/render/labels/WorldLabel";
import { boardPosition, byBoard } from "@/game/features/aurora";
import { getMapLevel, getMapTransitionTime, MAP_TRANSITION_SECONDS } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import { OrderDetails } from "../VillageRewards";

function OpenBoard({ game }: { game: Game }) {
    const { x, z } = boardPosition;
    const group = useRef<Group>(null);
    const time = useRef(-Infinity);
    const fx = useMemo(
        () =>
            createBurstEffects([
                {
                    x,
                    z,
                    time: 0,
                    height: 1,
                    confetti: 32,
                    puffs: 6,
                    puffRadius: [0.7, 1.2],
                    power: 0.75,
                },
            ]),
        [x, z],
    );
    useEffect(() => () => disposeBurstEffects(fx), [fx]);
    useEffect(
        () =>
            game.events.on("orderFilled", () => {
                time.current = game.world.time;
            }),
        [game],
    );
    useFrame(() => {
        if (!group.current || time.current === -Infinity) return;
        const elapsed = game.world.time - time.current;
        group.current.visible = elapsed <= CONFETTI.lifetime;
        placeBurstEffects(fx, elapsed);
        if (elapsed > CONFETTI.lifetime) time.current = -Infinity;
    });
    return (
        <>
            <group position={[x, 0, z + 0.38]}>
                <WorldLabel
                    y={1.95}
                    isVisible={() =>
                        !byBoard(game) && getMapTransitionTime(game, 0) > MAP_TRANSITION_SECONDS
                    }
                >
                    <OrderDetails game={game} />
                </WorldLabel>
            </group>
            <group ref={group} visible={false}>
                <primitive object={fx.confettiMesh} />
                <primitive object={fx.puffMesh} />
            </group>
        </>
    );
}

export function OrderBoard({ game }: { game: Game }) {
    const level = useStore(game.store, getMapLevel);
    return level === 2 ? <OpenBoard game={game} /> : null;
}
