import type { Group } from "three";
import { popScale } from "@/game/core/render/popIn";

/** Seconds a newly built part of the market takes to pop up. */
const BUILD_SECONDS = 0.7;

/** How far into its pop a part is; -1 while it is not shown. */
export interface Pop {
    age: number;
}

export function createPop(): Pop {
    return { age: -1 };
}

/**
 * Shows `group` while `shown`, popping it up when it appears. Parts already there when the
 * game loads (`instant`) appear at full size.
 */
export function animatePop(
    group: Group,
    shown: boolean,
    pop: Pop,
    delta: number,
    instant: boolean,
): void {
    if (!shown) {
        group.visible = false;
        pop.age = -1;
        return;
    }
    group.visible = true;
    if (pop.age < 0) pop.age = instant ? BUILD_SECONDS : 0;
    if (pop.age < BUILD_SECONDS) {
        pop.age += delta;
        group.scale.setScalar(popScale(Math.min(pop.age / BUILD_SECONDS, 1)));
    } else group.scale.setScalar(1);
}
