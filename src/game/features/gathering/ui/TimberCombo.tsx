"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { BALANCE } from "@/game/content/balance";
import { useTranslation } from "@/game/core/i18n/i18n";
import { CashIcon } from "@/game/core/ui/CashIcon";
import { PLAYER_INVENTORY } from "@/game/features/player";
import type { Game } from "@/game/state/game";

const { timber, golden } = BALANCE.forest;
/** The chain shows from its second tree; a run this long leaves its total behind as it ends. */
const SHOWN_FROM = 2;
const REMEMBERED_FROM = 3;
/** The chip grows with the chain up to this many trees, and changes colour at these. */
const FULL_SIZE_AT = 25;
const TIERS = [5, 10, 20] as const;

/**
 * The player's TIMBER chain, on the right of the screen: the count thumps bigger with every
 * tree felled in time, its bar running down the time left to add another; each milestone throws
 * its bonus cash up, a broken chain leaves its total behind for a moment, and a golden pine
 * stamps its jackpot across the screen.
 */
export function TimberCombo({ game }: { game: Game }) {
    const { t } = useTranslation();
    const [chain, setChain] = useState(0);
    const [bonus, setBonus] = useState<{ chain: number; amount: number } | null>(null);
    const [ended, setEnded] = useState<number | null>(null);
    const [jackpot, setJackpot] = useState(0);
    const chip = useRef<HTMLDivElement>(null);
    const bar = useRef<HTMLElement>(null);

    useEffect(() => {
        const offChain = game.events.on("timberChain", (event) => {
            setChain(event.chain);
            setEnded(null);
            if (event.bonus > 0) setBonus({ chain: event.chain, amount: event.bonus });
        });
        const offEnded = game.events.on("timberChainEnded", (event) => {
            setChain(0);
            if (event.chain >= REMEMBERED_FROM) setEnded(event.chain);
        });
        const offFelled = game.events.on("treeFelled", (event) => {
            if (event.golden && event.inventory === PLAYER_INVENTORY) setJackpot((n) => n + 1);
        });
        return () => {
            offChain();
            offEnded();
            offFelled();
        };
    }, [game]);

    // Every tree thumps the chip and starts its time bar again.
    useEffect(() => {
        if (chain < SHOWN_FROM) return;
        chip.current?.animate(
            [
                { scale: "1.5", rotate: "3deg" },
                { scale: "0.94", rotate: "-7deg", offset: 0.55 },
                { scale: "1", rotate: "-5deg" },
            ],
            { duration: 240, easing: "ease-out" },
        );
        bar.current?.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], {
            duration: timber.window * 1000,
            fill: "forwards",
        });
    }, [chain]);

    const tier = TIERS.filter((from) => chain >= from).length;
    const grow = Math.min(chain, FULL_SIZE_AT) / FULL_SIZE_AT;
    return (
        <>
            {chain >= SHOWN_FROM && (
                <div
                    ref={chip}
                    className={`timber tier-${tier}`}
                    style={{ "--grow": grow } as CSSProperties}
                    data-testid="timber-chain"
                    data-chain={chain}
                >
                    <small>{t("hud.timber")}</small>
                    <strong>×{chain}</strong>
                    <i ref={bar} />
                </div>
            )}
            {ended !== null && (
                <div className="timber timber-ended" onAnimationEnd={() => setEnded(null)}>
                    <small>{t("hud.timber")}</small>
                    <strong>×{ended}</strong>
                </div>
            )}
            {bonus && (
                <div
                    key={bonus.chain}
                    className="timber-bonus"
                    role="status"
                    onAnimationEnd={() => setBonus(null)}
                >
                    <CashIcon /> +{bonus.amount}
                </div>
            )}
            {jackpot > 0 && (
                <div
                    key={jackpot}
                    className="timber-jackpot"
                    role="status"
                    onAnimationEnd={() => setJackpot(0)}
                >
                    <span>★</span> {t("hud.goldenPine")} <b>+${golden.cash}</b>
                </div>
            )}
        </>
    );
}
