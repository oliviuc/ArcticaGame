"use client";

import { useEffect, useRef, useState } from "react";
import { BALANCE } from "@/game/content/balance";
import { formatNumber, useTranslation } from "@/game/core/i18n/i18n";
import { getSalesToRush } from "@/game/features/customers";
import type { Game } from "@/game/state/game";

const { streak: STREAK, rush: RUSH, vip: VIP } = BALANCE.customers;

/** A streak shows from its second sale on: one sale is not a run yet. */
const SHOWN_FROM = 2;

interface StreakView {
    readonly count: number;
    readonly tip: number;
    /** Sales still to make before rush hour rings. */
    readonly toRush: number;
}

/** A line that pops up and floats away (`key` restarts it). */
interface Toast {
    readonly id: number;
    readonly kind: "vipComing" | "vipServed" | "vipLeft" | "streakOver";
    readonly amount: number;
    readonly count: number;
}

/** Drains `bar` from full to empty over `seconds`; the animation is returned to pause or cancel. */
function drain(bar: HTMLElement | null, seconds: number): Animation | null {
    if (!bar) return null;
    return bar.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], {
        duration: seconds * 1000,
        fill: "forwards",
    });
}

/**
 * The market's excitement in the HUD: the player's sale streak while they serve in person (its
 * count, the tip each sale now pays, how many sales until rush hour, and a bar draining through
 * the grace before it is lost), rush hour's banner with its countdown, and a line when a VIP
 * sets off, is served, or a streak ends. Driven by the simulation's events; the bars are plain
 * timed animations, held while the game is paused.
 */
export function SaleBuzz({ game, paused }: { game: Game; paused: boolean }) {
    const { t } = useTranslation();
    const [streak, setStreak] = useState<StreakView | null>(null);
    const [rush, setRush] = useState<{ id: number; seconds: number } | null>(null);
    const [toast, setToast] = useState<Toast | null>(null);
    const chip = useRef<HTMLDivElement>(null);
    const graceBar = useRef<HTMLElement>(null);
    const rushBar = useRef<HTMLElement>(null);
    const timers = useRef<{ grace: Animation | null; rush: Animation | null }>({
        grace: null,
        rush: null,
    });

    useEffect(() => {
        let next = 0;
        const offSale = game.events.on("saleCompleted", ({ streak: count, tip, vip, money }) => {
            if (vip) setToast({ id: next++, kind: "vipServed", amount: money, count: 0 });
            if (count >= SHOWN_FROM) setStreak({ count, tip, toRush: getSalesToRush(game) });
        });
        const offEnd = game.events.on("saleStreakEnded", ({ streak: count, tips }) => {
            setStreak(null);
            if (tips > 0) setToast({ id: next++, kind: "streakOver", amount: tips, count });
        });
        const offVip = game.events.on("vipArrived", ({ seconds }) => {
            setToast({ id: next++, kind: "vipComing", amount: 0, count: seconds });
        });
        const offVipLeft = game.events.on("vipLeft", () => {
            setToast({ id: next++, kind: "vipLeft", amount: 0, count: 0 });
        });
        const offRush = game.events.on("rushStarted", ({ seconds }) => {
            setRush({ id: next++, seconds });
        });
        const offCalm = game.events.on("rushEnded", () => setRush(null));
        return () => {
            offSale();
            offEnd();
            offVip();
            offVipLeft();
            offRush();
            offCalm();
        };
    }, [game]);

    // Every sale of the streak punches the chip and refills its grace bar.
    useEffect(() => {
        if (!streak) return;
        chip.current?.animate([{ scale: "1.22" }, { scale: "1" }], {
            duration: 240,
            easing: "ease-out",
        });
        timers.current.grace?.cancel();
        timers.current.grace = drain(graceBar.current, STREAK.graceSeconds);
    }, [streak]);

    useEffect(() => {
        timers.current.rush?.cancel();
        timers.current.rush = rush ? drain(rushBar.current, rush.seconds) : null;
    }, [rush]);

    // The simulation stands still while paused, so the bars do too.
    useEffect(() => {
        for (const timer of [timers.current.grace, timers.current.rush]) {
            if (paused) timer?.pause();
            else if (timer?.playState === "paused") timer.play();
        }
    }, [paused]);

    return (
        <div className="sale-buzz" aria-live="polite">
            {rush && (
                <div className="rush-banner" key={rush.id} role="status">
                    <strong>🔔 {t("hud.rushHour")}</strong>
                    <span>{t("hud.rushPerk", { factor: RUSH.tipFactor })}</span>
                    <i ref={rushBar} />
                </div>
            )}
            {streak && (
                <div
                    className={streak.tip > 0 ? "sale-streak is-hot" : "sale-streak"}
                    ref={chip}
                    data-testid="sale-streak"
                    data-streak={streak.count}
                >
                    <span className="sale-streak__flame">🔥</span>
                    <div>
                        <small>{t("hud.saleStreak")}</small>
                        <strong>×{streak.count}</strong>
                        {streak.tip > 0 && (
                            <b>
                                +${streak.tip} {t("hud.saleTip")}
                            </b>
                        )}
                    </div>
                    {!rush && <em>🔔 {t("hud.rushIn", { n: streak.toRush })}</em>}
                    <i ref={graceBar} />
                </div>
            )}
            {toast && (
                <div
                    className={`sale-toast is-${toast.kind}`}
                    key={toast.id}
                    role="status"
                    onAnimationEnd={() => setToast(null)}
                >
                    {toast.kind === "streakOver" ? (
                        <>
                            {t("hud.streakOver", { n: toast.count })}{" "}
                            <b>
                                +${formatNumber(toast.amount)} {t("hud.saleTip")}
                            </b>
                        </>
                    ) : (
                        <>
                            {toast.kind === "vipLeft" ? "😤" : "👑"}{" "}
                            {t(`hud.${toast.kind}`, {
                                seconds: toast.count,
                                factor: VIP.payMultiplier,
                            })}
                            {toast.amount > 0 && <b> +${formatNumber(toast.amount)}</b>}
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
