"use client";

import { useStore } from "zustand";
import { useTranslation } from "@/game/core/i18n/i18n";
import type { Game } from "@/game/state/game";
import { CUP, startCup } from "../cup";

function time(seconds: number) {
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

function Trophy() {
    return (
        <svg viewBox="0 0 64 64" aria-hidden>
            <g stroke="#853c19" strokeWidth="3" strokeLinejoin="round">
                <path
                    d="M14 13H4Q4 34 23 34H41Q60 34 60 13H50V20H53Q52 27 42 28H22Q12 27 11 20H14Z"
                    fill="#ffa21b"
                />
                <path
                    d="M12 7H52Q51 35 36 39V46L48 52V58H16V52L28 46V39Q13 35 12 7Z"
                    fill="#ffc523"
                />
                <path d="M17 11Q20 31 30 34Q24 25 25 11" fill="#fff49d" stroke="none" />
                <path
                    d="M32 12L36 19L44 21L38 27L39 34L32 30L25 34L26 26L20 21L28 19Z"
                    fill="#fff8cc"
                    stroke="#ef8f11"
                    strokeWidth="2"
                />
            </g>
        </svg>
    );
}

export function CupTracker({ game }: { game: Game }) {
    const { t } = useTranslation();
    const cup = useStore(game.store, (s) => s.cup);
    if (cup.seconds === null) return null;
    return (
        <div className="cup-tracker">
            <div>
                <Trophy />
                {t("cup.title")} · {time(cup.seconds)}
            </div>
            {cup.goals.map(({ id, target, done }) => (
                <span key={id} className={target === done ? "done" : ""}>
                    {t(`cup.${id}`)} <b>{done === target ? "✓" : done + "/" + target}</b>
                </span>
            ))}
        </div>
    );
}

export function PolarCup({ game, close }: { game: Game; close: () => void }) {
    const { t } = useTranslation();
    const { cup, economy } = game.store.getState();
    return (
        <section className="cup">
            <Trophy />
            <h3>{t("cup.round", { n: cup.rounds + 1 })}</h3>
            {cup.best !== null && cup.last !== null && (
                <small>{t("cup.record", { last: time(cup.last), best: time(cup.best) })}</small>
            )}
            <p>{t("cup.help")}</p>
            <div className="cup-goals">
                {cup.goals.map(({ id, target, done }) => (
                    <div key={id}>
                        <span>{t(`cup.${id}Info`)}</span>
                        <b>
                            {done}/{target}
                        </b>
                        <i style={{ width: (100 * done) / target + "%" }} />
                    </div>
                ))}
            </div>
            <div className="cup-medals">
                <span>
                    ≤ {time(CUP.gold)}
                    <b>${CUP.first}</b>
                </span>
                <span>
                    ≤ {time(CUP.silver)}
                    <b>${CUP.second}</b>
                </span>
                <span>
                    {t("cup.finish")}
                    <b>${CUP.finish}</b>
                </span>
            </div>
            <p>{t("cup.prize")}</p>
            {cup.seconds === null ? (
                <button
                    className="cup-go"
                    disabled={economy.money < CUP.entry}
                    onClick={() => {
                        if (startCup(game)) close();
                    }}
                >
                    {t("cup.start")} · ${CUP.entry}
                </button>
            ) : (
                <button className="cup-go" onClick={close}>
                    {t("menu.resume")} · {time(cup.seconds)}
                </button>
            )}
        </section>
    );
}
