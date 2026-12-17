"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { Group } from "three";
import { useTranslation } from "@/game/core/i18n/i18n";
import { WorldLabel } from "@/game/core/render/labels/WorldLabel";
import { lerp } from "@/game/core/render/motion/interpolate";
import type { SceneProps } from "@/game/state/game";

const TAG_SECONDS = 0.9;

/** "DODGED!" springing up over the player when a bear's pounce misses them. */
export function DodgeTag({ game, clock }: SceneProps) {
    const { t } = useTranslation();
    const group = useRef<Group>(null);
    const label = useRef<HTMLDivElement>(null);
    const age = useRef(TAG_SECONDS);

    useEffect(
        () =>
            game.events.on("bearMissed", () => {
                age.current = 0;
            }),
        [game],
    );

    useFrame((_, delta) => {
        if (!group.current || !label.current || age.current >= TAG_SECONDS) return;
        const k = age.current / TAG_SECONDS;
        const bounce = 1 - Math.exp(-k * 12) * Math.cos(k * 24);
        const p = game.world.player;
        group.current.position.set(
            lerp(p.prevX, p.x, clock.alpha),
            3.3 + k * 1.3,
            lerp(p.prevZ, p.z, clock.alpha),
        );
        label.current.style.transform = "scale(" + (0.5 + 0.6 * bounce) + ") rotate(-4deg)";
        label.current.style.opacity = String(Math.min(1, (1 - k) * 3.5));
        age.current += delta;
    });

    return (
        <group ref={group}>
            <WorldLabel y={0} zRange={[40, 31]} isVisible={() => age.current < TAG_SECONDS}>
                <div ref={label} className="dodge-tag" data-testid="dodge-tag">
                    {t("world.dodged")}
                </div>
            </WorldLabel>
        </group>
    );
}
