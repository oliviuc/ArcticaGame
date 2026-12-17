"use client";

import { PolarCup } from "./PolarCup";
import { cupOpen, goldBalloon } from "../cup";
import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "zustand";
import { FREIGHT, PORTS, type Port } from "@/game/content/freight";
import { formatNumber, useTranslation } from "@/game/core/i18n/i18n";
import { ResourceIcon } from "@/game/core/ui/ResourceIcon";
import type { Game } from "@/game/state/game";
import {
    activePerk,
    available,
    canShip,
    dispatch,
    freightOpen,
    offers,
    shippingTier,
    tourPrize,
} from "../index";

function Balloon({ gold }: { gold: boolean }) {
    return (
        <svg viewBox="0 0 70 86" aria-hidden>
            <g stroke="#582637" strokeWidth="3" strokeLinejoin="round">
                <path fill="#ffc83b" d="M24 54L29 77H41L46 54M24 68H46L44 81H26Z" />
                <path
                    fill={gold ? "#124ca6" : "#fa4135"}
                    d="M24 61C17 53 4 40 4 29C4-5 66-5 66 29C66 40 53 53 46 61Z"
                />
                <path
                    fill={gold ? "#ffce2e" : "#fff4bf"}
                    stroke="none"
                    d="M27 59Q-1 17 31 6Q14 17 31 59M43 59Q71 17 39 6Q56 17 39 59"
                />
                <path fill="#ffc330" d="M23 55H47L45 63H25Z" />
                <path
                    stroke="#fff"
                    strokeLinecap="round"
                    strokeWidth="4"
                    fill="none"
                    d="M12 26Q13 19 18 16"
                />
            </g>
        </svg>
    );
}

/** Small enamel destination badges double as the six stamps in the passport. */
function Stamp({ port }: { port: Port }) {
    const { id, color } = port;
    return (
        <svg viewBox="0 0 64 64" aria-hidden>
            <circle cx="32" cy="32" r="31" fill={color} />
            <circle
                cx="32"
                cy="32"
                r="27.5"
                fill="none"
                stroke="#ffffff88"
                strokeWidth="2"
                strokeDasharray="3 3"
            />
            <circle cx="43" cy="20" r="7" fill="#ffe681" />
            {id === "summit" ? (
                <path d="M9 44L29 13L39 30L45 24L56 44Z" fill="white" />
            ) : id === "cape" ? (
                <g fill="white">
                    <path d="M21 47L25 21H36L40 47M21 18L30 10L40 18Z" />
                    <path fill="#ff6645" d="M24 26H37L38 32H23ZM22 38H39L40 44H21Z" />
                </g>
            ) : id === "mill" ? (
                <g fill="white">
                    <path d="M23 48L28 24H36L41 48Z" />
                    <path stroke="#ffd751" strokeWidth="6" d="M18 14L46 38M46 14L18 38" />
                </g>
            ) : id === "harbor" ? (
                <path fill="white" d="M10 38H54L46 47H18ZM29 11V35H13ZM33 14L50 35H33Z" />
            ) : id === "orchard" ? (
                <path
                    fill="white"
                    d="M12 42L21 28H16L25 16L34 28H29L37 42H28V48H22V42ZM34 43L43 26L53 43H46V48H41V43Z"
                />
            ) : (
                <path
                    fill="white"
                    d="M16 19H48L54 31Q49 37 44 31Q38 36 33 31Q28 37 22 31Q16 36 10 31ZM16 35H21V43H43V35H48V49H16Z"
                />
            )}
        </svg>
    );
}

function useBoard(game: Game) {
    const freight = useStore(game.store, (s) => s.freight);
    const tier = useStore(game.store, shippingTier);
    const { seed, visited, tours, streak } = freight;
    const flights = useMemo(
        () => offers({ seed, visited, tours, streak }, tier),
        [seed, visited, tours, streak, tier],
    );
    return { freight, flights };
}

export function SkyButton({ game, open }: { game: Game; open: () => void }) {
    const unlocked = useStore(game.store, freightOpen);
    if (!unlocked) return null;
    return (
        <>
            <BoardButton game={game} open={open} />
            <FlightToast game={game} />
        </>
    );
}

function FlightToast({ game }: { game: Game }) {
    const { t } = useTranslation();
    const [result, setResult] = useState<
        import("@/game/state/gameEvents").GameEvents["dispatched"] | null
    >(null);
    useEffect(() => game.events.on("dispatched", setResult), [game]);
    const [win, setWin] = useState<{ seconds: number; money: number } | null>(null);
    useEffect(() => game.events.on("cupWon", setWin), [game]);
    if (win)
        return (
            <div
                key="cup"
                className="sky-toast"
                role="status"
                onAnimationEnd={() => {
                    setWin(null);
                    setResult(null);
                }}
            >
                <strong>
                    ★ {t("cup.title")} +${win.money}
                </strong>
                {t("cup.finish")} · {win.seconds}s
            </div>
        );
    if (!result) return null;
    return (
        <div
            className="sky-toast"
            role="status"
            key={result.streak}
            onAnimationEnd={() => setResult(null)}
        >
            <strong>
                {result.complete
                    ? t("sky.complete")
                    : t("sky.sent", { port: t(`sky.${result.port.id}`) })}{" "}
                +${formatNumber(result.money)}
            </strong>
            {t(`sky.${result.port.perk}Info`)}
        </div>
    );
}

function BoardButton({ game, open }: { game: Game; open: () => void }) {
    const { t } = useTranslation();
    const { flights, freight } = useBoard(game);
    const gold = useStore(game.store, goldBalloon);
    const big = useStore(game.store, (s) => canShip(s, flights[1]));
    const small = useStore(game.store, (s) => canShip(s, flights[0]));
    const good = flights[0].cargo[0]!;
    const have = useStore(game.store, (s) => Math.min(good.amount, available(s, good.resource)));
    const perk = useStore(game.store, activePerk);
    return (
        <button
            type="button"
            className={big || small ? "sky-button ready" : "sky-button"}
            onClick={open}
            aria-label={t("sky.title")}
            aria-haspopup="dialog"
        >
            <Balloon gold={gold} />
            <span>
                {t("sky.title")}
                {freight.seconds > 0 && <> · {freight.seconds}s</>}
            </span>
            <strong>
                {big || small ? (
                    <>
                        {t("sky.send")} +${big ? flights[1].price : flights[0].price}
                    </>
                ) : (
                    <>
                        <ResourceIcon resource={good.resource} />
                        {have}/{good.amount}
                    </>
                )}
            </strong>
            {perk && <small>{t(`sky.${perk}`)}</small>}
        </button>
    );
}

export function SkyRoutes({ game, close }: { game: Game; close: () => void }) {
    const { t } = useTranslation();
    const ref = useRef<HTMLDialogElement>(null);
    const [cup, setCup] = useState(false);
    useEffect(() => {
        const dialog = ref.current;
        dialog?.showModal();
        return () => dialog?.close();
    }, []);
    // The simulation is paused, so both quotes and the displayed stock are frozen.
    const s = game.store.getState();
    const { freight: f } = s;
    const stops = f.visited.length % PORTS.length;
    const flights = offers(f, shippingTier(s));
    const perk = activePerk(s);
    return (
        <dialog
            ref={ref}
            className="sky-board"
            aria-label={t("sky.title")}
            onCancel={close}
            onClick={(e) => {
                if (e.target === e.currentTarget) close();
            }}
        >
            <div>
                <header>
                    <Balloon gold={goldBalloon(s)} />
                    <div>
                        <small>{t("sky.tour", { n: f.tours + 1 })}</small>
                        <h2>{t("sky.title")}</h2>
                    </div>
                    <button aria-label={t("menu.resume")} onClick={close}>
                        ×
                    </button>
                </header>
                {cupOpen(s) && (
                    <div className="sky-tabs">
                        <button aria-pressed={!cup} onClick={() => setCup(false)}>
                            {t("sky.title")}
                        </button>
                        <button aria-pressed={cup} onClick={() => setCup(true)}>
                            ★ {t("cup.title")}
                        </button>
                    </div>
                )}
                {cup ? (
                    <PolarCup game={game} close={close} />
                ) : (
                    <section>
                        <div className="passport">
                            {PORTS.map((port, i) => (
                                <span
                                    key={port.id}
                                    className={stops && f.visited.includes(i) ? "stamped" : ""}
                                    title={t(`sky.${port.id}`)}
                                >
                                    <Stamp port={port} />
                                </span>
                            ))}
                        </div>
                        <p>
                            {t("sky.stamps", {
                                count: stops,
                                prize: formatNumber(tourPrize(f.tours)),
                            })}
                        </p>
                        {!f.tours && <p className="sky-prize">{t("sky.beacon")}</p>}
                        {perk && (
                            <div className="sky-current">
                                {t("sky.active")} <b>{t(`sky.${perk}Info`)}</b>
                            </div>
                        )}
                        <div className="air-cards">
                            {flights.map(({ port, price, cargo }, i) => {
                                const ready = canShip(s, flights[i]!);
                                return (
                                    <article key={i}>
                                        <Stamp port={port} />
                                        <h3>{t(`sky.${port.id}`)}</h3>
                                        <div className="manifest">
                                            {cargo.map(({ resource, amount }) => {
                                                const count = available(s, resource);
                                                return (
                                                    <span
                                                        key={resource}
                                                        className={count >= amount ? "stocked" : ""}
                                                    >
                                                        <ResourceIcon resource={resource} />
                                                        {Math.min(count, amount)}/{amount}
                                                    </span>
                                                );
                                            })}
                                        </div>
                                        <b>{t(`sky.${port.perk}Info`)}</b>
                                        <button
                                            disabled={!ready}
                                            onClick={() => {
                                                if (dispatch(game, i === 0 ? 0 : 1, f.seed))
                                                    close();
                                            }}
                                        >
                                            {ready ? t("sky.send") : t("sky.pays")} $
                                            {formatNumber(price)}
                                        </button>
                                    </article>
                                );
                            })}
                        </div>
                        <p>{t("sky.help")}</p>
                        <footer>
                            {f.seconds
                                ? t("sky.chain", {
                                      seconds: f.seconds,
                                      bonus: Math.round(
                                          100 *
                                              FREIGHT.streakRate *
                                              Math.min(f.streak, FREIGHT.maxStreakBonus),
                                      ),
                                  })
                                : t("sky.express")}
                            {f.best > 0 && <strong>{t("sky.best", { n: f.best })}</strong>}
                        </footer>
                        {f.tours > 0 && !cupOpen(s) && <p>{t("cup.locked")}</p>}
                    </section>
                )}
            </div>
        </dialog>
    );
}
