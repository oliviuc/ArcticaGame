import { useFrame } from "@react-three/fiber";
import { useEffect, useState } from "react";
import { MAP_LEVELS, type MapLevel } from "@/game/content/mapLevels";
import { playCameraShot } from "@/game/core/render/camera/cameraShot";
import {
    getMapGrowth,
    getMapTransitionTime,
    MAP_TRANSITION_IDLE,
    MAP_TRANSITION_SECONDS,
    transitionOrigin,
    transitionReach,
} from "@/game/features/terrain/mapTransition";
import { getMapLevel } from "@/game/features/terrain/terrain";
import type { Game, RenderClock } from "@/game/state/game";
import { REVEAL_EFFECTS_SECONDS } from "./RevealEffects";
import { syncRevealUniforms } from "./revealMaterial";

/**
 * The camera's pull-back over the new map, in seconds (see CameraShot): out while the old map
 * goes, held while the new one springs up, then back to the player between 1.5 and 2 s. It
 * plays to the end whatever the player does.
 */
const SHOT = {
    easeIn: 0.5,
    hold: MAP_TRANSITION_SECONDS - 0.5,
    easeOut: 0.5,
    skippable: false,
} as const;
/**
 * Ground kept in view beyond the settlement, in metres: a few rows of forest to the north,
 * where the map grew, and only a strip of the unchanged south wall. The fence's west and east
 * ends run off a portrait screen.
 */
const SHOT_NORTH_MARGIN = 14;
const SHOT_SOUTH_MARGIN = 4;

/** The transition's time and where its ripples run from, read once per frame by the terrain. */
export interface RevealClock {
    /** Seconds since the map grew (MAP_TRANSITION_IDLE when it has not). */
    elapsed: number;
    originX: number;
    originZ: number;
    /** How far the old map's and the new map's pieces stand from the origin, in metres. */
    leaveReach: number;
    arriveReach: number;
}

export interface MapReveal {
    readonly clock: RevealClock;
    /** The level the map grew from, while the transition (and its effects) play; null otherwise. */
    readonly from: MapLevel | null;
}

function createRevealClock(): RevealClock {
    return { elapsed: MAP_TRANSITION_IDLE, originX: 0, originZ: 0, leaveReach: 1, arriveReach: 1 };
}

/** Reads the transition's time and where its ripples run from, `alpha` into the step. */
function readRevealClock(clock: RevealClock, game: Game, alpha: number): void {
    clock.elapsed = getMapTransitionTime(game, alpha);
    const growth = getMapGrowth(game);
    if (!growth) return;
    const level = getMapLevel(game.store.getState());
    const origin = transitionOrigin(level);
    clock.originX = origin.x;
    clock.originZ = origin.z;
    clock.leaveReach = transitionReach(growth.from, origin);
    clock.arriveReach = transitionReach(level, origin);
}

/**
 * Follows the map transition (mapTransition.ts, timed by the simulation's clock) for the
 * terrain's pieces: the clock and shader uniforms each frame, the camera's pull-back over the
 * bigger settlement when the map grows, and which level it grew from until everything has
 * settled. A map loaded already big never plays it.
 */
export function useMapReveal(game: Game, render: RenderClock): MapReveal {
    const [clock] = useState(createRevealClock);
    const [from, setFrom] = useState<MapLevel | null>(null);

    useEffect(
        () =>
            game.events.on("mapExpanded", ({ from, level }) => {
                setFrom(from);
                const { center, halfDepth } = MAP_LEVELS[level].settlement;
                const north = center.z - halfDepth - SHOT_NORTH_MARGIN;
                const south = center.z + halfDepth + SHOT_SOUTH_MARGIN;
                playCameraShot({
                    x: center.x,
                    z: (north + south) / 2,
                    depth: south - north,
                    ...SHOT,
                });
            }),
        [game],
    );

    useFrame(() => {
        readRevealClock(clock, game, render.alpha);
        syncRevealUniforms(clock);
        if (from !== null && clock.elapsed > REVEAL_EFFECTS_SECONDS) setFrom(null);
    });

    return { clock, from };
}
