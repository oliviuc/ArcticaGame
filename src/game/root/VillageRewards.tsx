import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { BALANCE } from "@/game/content/balance";
import { useTranslation } from "@/game/core/i18n/i18n";
import type { Game } from "@/game/state/game";
import type { GameEvents } from "@/game/state/gameEvents";

export interface RewardFrame {
    update(): void;
}

/** A single feedback row keeps rapid perfect reels legible. The timer shares simulation time,
 * so pausing to look at the map costs no combo time. */
export function VillageRewards({ game, ref }: { game: Game; ref: Ref<RewardFrame> }) {
    const { t } = useTranslation();
    const [hit, setHit] = useState<GameEvents["skillHit"] | null>(null);
    const timer = useRef<HTMLDivElement>(null);
    useEffect(
        () =>
            game.events.on("skillHit", (e) => {
                setHit(e);
                timer.current?.animate([{ scale: "1.19" }, { scale: "1" }], {
                    duration: 235,
                    easing: "ease-out",
                });
            }),
        [game],
    );
    useImperativeHandle(
        ref,
        () => ({
            update() {
                if (!hit) return;
                const time = game.world.skillChain.chainUntil - game.world.time;
                if (time <= 0) setHit(null);
                else if (timer.current)
                    timer.current.style.setProperty(
                        "--time",
                        String(time / BALANCE.skill.chainSeconds),
                    );
            },
        }),
        [game, hit],
    );
    if (!hit) return null;
    return (
        <div className="skill-chain" ref={timer}>
            {t("hud.chain")} <strong>×{hit.chain}</strong>
            {hit.bonus > 0 && <b>+${hit.bonus}</b>}
        </div>
    );
}
