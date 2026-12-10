"use client";

import { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import type { Game } from "@/game/state/game";
import { getMoney } from "../economy";

/** Share of the remaining difference shown per frame while counting. */
const COUNT_RATE = 0.18;

const format = (value: number) => Math.round(value).toLocaleString("en-US");

/** Money in the HUD. Counts towards the new value and pulses when it goes up. */
export function MoneyCounter({ game }: { game: Game }) {
    const money = useStore(game.store, getMoney);
    const [initial] = useState(money);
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
            if (text.current) text.current.textContent = format(shown.current);
            if (shown.current !== money) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [money]);

    return (
        <div ref={chip} className="hud-chip hud-money" data-testid="money" data-value={money}>
            <span className="hud-money__coin" aria-hidden>
                $
            </span>
            <span ref={text}>{format(initial)}</span>
        </div>
    );
}
