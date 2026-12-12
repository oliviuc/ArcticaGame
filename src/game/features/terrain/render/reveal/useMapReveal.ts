import { useFrame } from "@react-three/fiber";
import { useEffect, useState } from "react";
import { MAP_LEVELS, type MapLevel } from "@/game/content/mapLevels";
import { playCameraShot } from "@/game/core/render/camera/cameraShot";
import type { Game } from "@/game/state/game";
import {
    advanceReveal,
    createRevealClock,
    revealReach,
    revealSeconds,
    startReveal,
    type RevealClock,
} from "./mapReveal";
import { syncRevealUniforms } from "./revealMaterial";

/** The camera's pull-back over the new map, in seconds (see CameraShot). */
const SHOT = { easeIn: 1.3, hold: 2.9, easeOut: 1.3 } as const;
/** Extra ground kept in view either side of the settlement, in metres. */
const SHOT_MARGIN = 4;

export interface MapReveal {
    readonly clock: RevealClock;
    /** The level the map grew from, while the reveal plays; null otherwise. */
    readonly from: MapLevel | null;
}

/**
 * Plays the reveal whenever the map grows: starts the clock and the camera's pull-back over
 * the bigger settlement, and ends it once everything has settled. A map loaded already big
 * never plays it.
 */
export function useMapReveal(game: Game): MapReveal {
    const [clock] = useState(createRevealClock);
    const [reveal, setReveal] = useState<{ from: MapLevel; seconds: number } | null>(null);

    useEffect(
        () =>
            game.events.on("mapExpanded", ({ from, level }) => {
                startReveal(clock, level);
                syncRevealUniforms(clock);
                setReveal({ from, seconds: revealSeconds(revealReach(level)) });
                const { center, halfWidth } = MAP_LEVELS[level].settlement;
                playCameraShot({
                    x: center.x,
                    z: center.z,
                    width: 2 * (halfWidth + SHOT_MARGIN),
                    ...SHOT,
                });
            }),
        [game, clock],
    );

    useFrame((_, delta) => {
        if (!reveal) return;
        if (!advanceReveal(clock, delta, reveal.seconds)) setReveal(null);
        syncRevealUniforms(clock);
    });

    return { clock, from: reveal?.from ?? null };
}
