import { BALANCE } from "@/game/content/balance";
import type { CharacterPose } from "@/game/core/render/characters/AnimatedCharacter";

/**
 * How a new fisherman drops in at the hire stop, by the seconds since they were hired: out of
 * the beam high up, spinning and stretched as they fall, flattened as they hit the snow
 * (`BALANCE.hiring.landSeconds`), then a hop and a cheer towards the camera.
 */
export const DROP = {
    /** When they appear at the top of the beam. */
    appear: 0.14,
    height: 7,
    turns: 2,
    stretch: 0.45,
} as const;

/** The landing: how flat they go and how the wobble back dies away. */
const LAND = { squash: 0.5, damping: 9, wobbles: 2.4 } as const;
/** The victory hop, timed from the touchdown. */
const HOP = { from: 0.42, seconds: 0.36, height: 0.75, stretch: 0.14 } as const;
const CHEER_AFTER = 0.2;

export function poseArrival(t: number, out: CharacterPose): void {
    const land = BALANCE.hiring.landSeconds;
    out.snapY = true;
    out.y = 0;
    out.heading = 0;
    out.animation = "idle";
    if (t < DROP.appear) {
        out.visible = false;
        return;
    }
    if (t < land) {
        const p = (t - DROP.appear) / (land - DROP.appear);
        out.y = DROP.height * (1 - p * p);
        out.heading = DROP.turns * Math.PI * 2 * (1 - p) ** 2;
        out.size = Math.min(1, p * 4);
        out.stretch = 1 + DROP.stretch * p;
        return;
    }
    const since = t - land;
    const wobble = Math.cos(Math.PI * 2 * LAND.wobbles * since);
    out.stretch = 1 - LAND.squash * Math.exp(-LAND.damping * since) * wobble;
    const hop = (since - HOP.from) / HOP.seconds;
    if (hop > 0 && hop < 1) {
        out.y = HOP.height * Math.sin(Math.PI * hop);
        out.stretch *= 1 + HOP.stretch * Math.sin(Math.PI * 2 * hop);
    }
    if (since > CHEER_AFTER) out.animation = "emote-yes";
}
