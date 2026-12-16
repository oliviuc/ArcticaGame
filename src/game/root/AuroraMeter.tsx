import { useEffect, useRef, useState, type Ref, useImperativeHandle } from "react";
import { BALANCE } from "@/game/content/balance";
import { useTranslation } from "@/game/core/i18n/i18n";
import type { Game } from "@/game/state/game";

export interface RushFrame {
    update(): void;
}

export function AuroraMeter({ game, ref }: { game: Game; ref: Ref<RushFrame> }) {
    const { t } = useTranslation();
    const meter = useRef<HTMLDivElement>(null);
    const label = useRef<HTMLSpanElement>(null);
    const [reward, setReward] = useState<{ burst: boolean; prize: number } | null>(null);
    const { duration, capacity } = BALANCE.aurora;
    useImperativeHandle(
        ref,
        () => ({
            update() {
                const a = game.world.aurora;
                const left = Math.max(0, a.until - game.world.time);
                const value = left ? Math.ceil(left) + "s" : a.charge + "/" + capacity;
                if (!meter.current || !label.current) return;
                if (label.current.textContent !== value) {
                    label.current.textContent = value;
                    meter.current.classList.toggle("lit", left > 0);
                    meter.current.style.setProperty(
                        "--fill",
                        100 * (left ? left / duration : a.charge / capacity) + "%",
                    );
                }
            },
        }),
        [duration, capacity, game],
    );
    useEffect(
        () =>
            game.events.on("auroraCharged", (e) => {
                if (e.prize) setReward(e);
                meter.current?.animate([{ scale: "1.12" }, { scale: "1" }], {
                    duration: 260,
                    easing: "ease-out",
                });
            }),
        [game],
    );
    return (
        <>
            <div className="aurora" ref={meter}>
                <b>✦</b> {t("hud.rush")} <span ref={label} />
                <i />
            </div>
            {reward && (
                <div className="rush-prize" role="status" onAnimationEnd={() => setReward(null)}>
                    {t(reward.burst ? "hud.boost" : "hud.prize")} <strong>+${reward.prize}</strong>
                </div>
            )}
        </>
    );
}
