"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { Group } from "three";
import type { ResourceId } from "@/game/content/resources";
import { formatNumber } from "@/game/core/i18n/i18n";
import { lerp } from "@/game/core/render/motion/interpolate";
import { ResourceIcon } from "@/game/core/ui/ResourceIcon";
import type { SceneProps } from "@/game/state/game";
import { WorldLabel } from "./WorldLabel";

const TALLY_SECONDS = 1.1;

interface RewardTallyProps extends SceneProps {
    readonly resource: ResourceId;
    /**
     * Subscribes `reward` to what the player earns (called with each amount); returns the
     * unsubscribe function.
     */
    readonly subscribe: (reward: (amount: number) => void) => () => void;
}

/**
 * A running "+12" of what the player just got, bouncing over their head: rewards in quick
 * succession (logs from a grove, a bear's meat, a rock's metal) add up into one total.
 */
export function RewardTally({ game, clock, resource, subscribe }: RewardTallyProps) {
    const group = useRef<Group>(null);
    const label = useRef<HTMLDivElement>(null);
    const text = useRef<HTMLSpanElement>(null);
    const tally = useRef({ age: TALLY_SECONDS, total: 0, dirty: false });

    useEffect(
        () =>
            subscribe((amount) => {
                if (!amount) return;
                const t = tally.current;
                t.total = amount + (t.age < TALLY_SECONDS ? t.total : 0);
                t.age = 0;
                t.dirty = true;
            }),
        [subscribe],
    );

    useFrame((_, delta) => {
        const t = tally.current;
        if (!group.current || !text.current || !label.current || t.age >= TALLY_SECONDS) return;
        if (t.dirty) {
            text.current.textContent = "+" + formatNumber(t.total);
            t.dirty = false;
        }
        const k = t.age / TALLY_SECONDS;
        const bounce = 1 - Math.exp(-k * 12) * Math.cos(k * 24);
        const p = game.world.player;
        group.current.position.set(
            lerp(p.prevX, p.x, clock.alpha),
            4.8 + k * 1.8,
            lerp(p.prevZ, p.z, clock.alpha) - 1.6,
        );
        label.current.style.transform =
            "scale(" + (0.6 + 0.4 * bounce + Math.min(t.total, 10) * 0.035) + ")";
        label.current.style.opacity = String(Math.min(1, (1 - k) * 4));
        t.age += delta;
    });

    return (
        <group ref={group}>
            <WorldLabel y={0} zRange={[40, 31]} isVisible={() => tally.current.age < TALLY_SECONDS}>
                <div ref={label} className="log-tally" data-testid={`tally-${resource}`}>
                    <ResourceIcon resource={resource} />
                    <span ref={text} />
                </div>
            </WorldLabel>
        </group>
    );
}
