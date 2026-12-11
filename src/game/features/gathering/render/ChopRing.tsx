"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { BALANCE } from "@/game/content/balance";
import { MARKER_COLORS } from "@/game/core/render/groundMarkers";
import {
    interpolateMover,
    progressBetweenSteps,
    type GroundPose,
} from "@/game/core/render/interpolate";
import { ProgressRing } from "@/game/core/render/ProgressRing";
import { getPlayerChoppingTree, getPlayerChopProgress } from "@/game/features/gathering";
import { getPlayerActivity } from "@/game/features/player";
import type { SceneProps } from "@/game/state/game";

/** Round the player's feet: the trunk itself is hidden under its branches from the camera. */
const RING = { inner: 0.62, outer: 0.82 } as const;

/** A ring at the player's feet that fills while they chop a tree; it falls when it is full. */
export function ChopRing({ game, clock }: SceneProps) {
    const group = useRef<Group>(null);
    const pose = useRef<GroundPose>({ x: 0, z: 0, heading: 0 });
    useFrame(() => {
        if (!group.current) return;
        const { x, z } = interpolateMover(game.world.player, clock.alpha, pose.current);
        group.current.position.set(x, 0, z);
    });
    return (
        <group ref={group}>
            <ProgressRing
                x={0}
                z={0}
                {...RING}
                color={MARKER_COLORS.chop}
                progress={() => {
                    // Hidden by a tree the player cannot chop (a full bag).
                    if (getPlayerActivity(game) !== "chopping") return null;
                    if (getPlayerChoppingTree(game) === -1) return null;
                    const progress = getPlayerChopProgress(game);
                    return progressBetweenSteps(progress, BALANCE.forest.chopSeconds, clock.alpha);
                }}
            />
        </group>
    );
}
