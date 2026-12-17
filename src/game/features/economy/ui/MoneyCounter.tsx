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
 * The punch the chip takes when money comes in: it swells by `base`, and by `perHit` more for
 * every rise within `runMs` of the last (a pile being collected), up to `max`, tilting and
 * flashing as it does.
 */
const PUNCH = { base: 0.1, perHit: 0.022, max: 0.42, runMs: 320, ms: 240, tilt: 4 } as const;

/**
 * The wallet in the HUD, always visible. Counts towards the new value and takes a punch when it
 * goes up, harder and harder through a run of rises. Uncollected cash on piles isn't included: it can't be spent until it is picked up.
 */
export function MoneyCounter({ game }: { game: Game }) {
    const money = useStore(game.store, getMoney);
    const language = useLanguage();
    // Fixed after the first render: from then on the text is written directly (see below).
    const [initialText] = useState(() => formatNumber(money));
    const chip = useRef<HTMLDivElement>(null);
    const text = useRef<HTMLSpanElement>(null);
    const shown = useRef(money);
    const run = useRef({ hits: 0, at: -Infinity });

    useEffect(() => {
        const rising = money > shown.current;
        if (rising) {
            // A run of rises (a pile streaming in) punches harder and harder.
            const now = performance.now();
            run.current.hits = now - run.current.at < PUNCH.runMs ? run.current.hits + 1 : 0;
            run.current.at = now;
            const swell = Math.min(PUNCH.base + run.current.hits * PUNCH.perHit, PUNCH.max);
            const tilt = run.current.hits % 2 ? PUNCH.tilt : -PUNCH.tilt;
            chip.current?.animate(
                [
                    {
                        transform: `scale(${1 + swell}) rotate(${tilt * swell}deg)`,
                        filter: `brightness(${1 + swell * 1.6})`,
                    },
                    { transform: "scale(1) rotate(0deg)", filter: "brightness(1)" },
                ],
                { duration: PUNCH.ms, easing: "ease-out" },
            );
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
