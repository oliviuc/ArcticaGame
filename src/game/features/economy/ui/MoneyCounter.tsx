"use client";

import { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import { formatNumber, useLanguage } from "@/game/core/i18n/i18n";
import { CashIcon } from "@/game/core/ui/CashIcon";
import type { Game } from "@/game/state/game";
import { getMoney } from "@/game/features/economy";

/** Share of the remaining difference shown per frame while counting. */
const COUNT_RATE = 0.18;

/**
 * The wallet in the HUD, always visible. Counts towards the new value and pulses when it goes
 * up. Uncollected cash on piles isn't included: it can't be spent until it is picked up.
 */
export function MoneyCounter({ game }: { game: Game }) {
    const money = useStore(game.store, getMoney);
    const language = useLanguage();
    // Fixed after the first render: from then on the text is written directly (see below).
    const [initialText] = useState(() => formatNumber(money));
    const chip = useRef<HTMLDivElement>(null);
    const text = useRef<HTMLSpanElement>(null);
    const shown = useRef(money);

    useEffect(() => {
        const rising = money > shown.current;
        if (rising) {
            chip.current?.animate([{ transform: "scale(1.12)" }, { transform: "scale(1)" }], {
                duration: 220,
                easing: "ease-out",
            });
        }
        let frame = 0;
        const tick = () => {
            const diff = money - shown.current;
            shown.current =
                Math.abs(diff) <= 1
                    ? money
                    : shown.current + Math.sign(diff) * Math.max(1, Math.abs(diff) * COUNT_RATE);
            if (text.current) text.current.textContent = formatNumber(shown.current);
            if (shown.current !== money) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [money]);

    // Re-group the digits for the new language (1,250 / 1 250).
    useEffect(() => {
        if (text.current) text.current.textContent = formatNumber(shown.current);
    }, [language]);

    return (
        <div ref={chip} className="hud-chip hud-money" data-testid="money" data-value={money}>
            <CashIcon className="hud-money__icon" />
            <span ref={text}>{initialText}</span>
        </div>
    );
}
