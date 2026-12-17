"use client";

import { useEffect, useRef } from "react";
import { BALANCE } from "@/game/content/balance";
import type { Game } from "@/game/state/game";

/** The flash is stronger and lasts longer the less health is left (ms, opacity). */
const FLASH = { minMs: 420, maxMs: 760, minOpacity: 0.6, maxOpacity: 1 } as const;

/**
 * A red vignette flashing round the edge of the screen whenever something hurts the player.
 * Hidden outright between flashes, so it costs nothing while it isn't shown.
 */
export function HurtFlash({ game }: { game: Game }) {
    const overlay = useRef<HTMLDivElement>(null);
    useEffect(() => {
        let flash: Animation | undefined;
        const off = game.events.on("playerHurt", ({ health }) => {
            const el = overlay.current;
            if (!el) return;
            const danger = 1 - health / BALANCE.player.health.max;
            const peak = FLASH.minOpacity + (FLASH.maxOpacity - FLASH.minOpacity) * danger;
            flash?.cancel();
            el.style.visibility = "visible";
            flash = el.animate(
                [
                    { opacity: 0 },
                    { opacity: peak, offset: 0.12 },
                    { opacity: peak * 0.55, offset: 0.4 },
                    { opacity: 0 },
                ],
                {
                    duration: FLASH.minMs + (FLASH.maxMs - FLASH.minMs) * danger,
                    easing: "ease-out",
                },
            );
            flash.onfinish = () => {
                el.style.visibility = "hidden";
            };
        });
        return () => {
            off();
            flash?.cancel();
        };
    }, [game]);
    return <div ref={overlay} className="hurt-flash" data-testid="hurt-flash" aria-hidden />;
}
