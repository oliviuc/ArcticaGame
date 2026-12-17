import { COTTAGES } from "@/game/content/neighborhood";
import { useEffect, useRef } from "react";
import { OrderDetails } from "./VillageRewards";
import { BALANCE } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { MAP_LEVELS, atMarket } from "@/game/content/mapLevels";
import { PURCHASES } from "@/game/content/purchases";
import { useTranslation } from "@/game/core/i18n/i18n";
import { ResourceIcon } from "@/game/core/ui/ResourceIcon";
import { currentTrail } from "@/game/features/aurora";
import { getBears, getBearPosition, isBearAbout } from "@/game/features/hunting";
import { getRocks, hasOre } from "@/game/features/mining";
import { isProductionBuilt } from "@/game/features/production";
import { getRemainingCost, getRemainingMaterials } from "@/game/features/purchases";
import { getForestTrees, getGateFrames, isTreeStanding } from "@/game/features/terrain";
import { guideTarget } from "@/game/features/tutorial";
import type { Game } from "@/game/state/game";

const stops = [
    ["fisherman_1", "boat", "fish"],
    ["house_level_2", "cabin", "log"],
    ["lumber_yard", "yard", "log"],
    ["grill", "fire", "steak"],
    ["cannery", "factory", "can"],
] as const;

/** The dialog pauses the world, so a snapshot gives exact positions until it closes. */
function Chart({ game }: { game: Game }) {
    const { t } = useTranslation();
    const state = game.store.getState();
    const level = state.terrain.level;
    const { settlement: s, house } = MAP_LEVELS[level];
    const market = atMarket(level, { x: 1, z: 10 });
    const player = game.world.player;
    const target = guideTarget(game);
    const k = level === 2 ? 1 : 0.55;
    return (
        <svg
            className="chart"
            viewBox={level === 2 ? "-58 -46 104 67" : "-31 -12 49 32"}
            role="img"
            aria-label={t("hud.map")}
        >
            <defs>
                <linearGradient id="paper" x2="0" y2="1">
                    <stop stopColor="#79b5df" />
                    <stop offset="1" stopColor="#c4f6ff" />
                </linearGradient>
                <linearGradient id="lake" x2="0" y2="1">
                    <stop stopColor="#14faff" />
                    <stop offset="1" stopColor="#1486ee" />
                </linearGradient>
                <g id="map-pine">
                    <path d="M-1.3 1L0 -2L1.3 1L0 1.4Z" fill="#19858a" />
                    <path d="M-.8 0L0 -2L.8 0Z" fill="white" />
                </g>
                <g id="map-house" stroke="#704143" strokeWidth=".5" strokeLinejoin="round">
                    <path fill="#ffb13e" d="M-3 -1H3V2.6H-3Z" />
                    <path fill="#6c3832" d="M-.7 2.6V.6H.7V2.6" />
                    <path fill="#ff5046" d="M-4 -.6L0 -3.6L4 -.6Z" />
                    <path fill="none" stroke="white" strokeWidth=".8" d="M-4 -1L0 -4L4 -1" />
                    <rect x="-2.4" y=".4" width="1.1" height="1.1" stroke="none" fill="#fff6bf" />
                    <rect x="1.3" y=".4" width="1.1" height="1.1" stroke="none" fill="#fff6bf" />
                </g>
            </defs>
            <rect x="-60" y="-47" width="110" height="70" fill="url(#paper)" />
            <rect
                x={s.center.x - s.halfWidth}
                y={s.center.z - s.halfDepth}
                width={2 * s.halfWidth}
                height={2 * s.halfDepth}
                rx="11"
                stroke="#597299"
                strokeWidth="1"
                fill="#ecfbff"
            />
            <path
                fill="none"
                stroke="#c5deea"
                strokeWidth={2 * k}
                strokeLinecap="round"
                strokeLinejoin="round"
                d={
                    level === 2
                        ? "M-32 0H-25L-18 -5H-6L-5 -19M-6 -5V0H26M-5 0L-10 3M-5 0L-1 6H17M0 6V18M-14 -6V-14M17 0V-11H-5M-27 -2V-6M-6 16H0"
                        : "M-11 3L-6 2L1 3V10M1 3V-2M1 9L0 18"
                }
            />
            {level === 1 &&
                [
                    [-24, -6],
                    [-20, -5],
                    [-17, -7],
                    [-15, -5],
                    [-10, -8],
                    [-8, -6],
                    [-5, -7],
                    [4, -7],
                    [8, -6],
                    [11, -4],
                    [12, -2],
                    [12, 4],
                    [9, 5],
                    [10, 10],
                    [8, 13],
                    [-6, 13],
                    [-8, 12],
                ].map(([x, z], i) => <use key={i} x={x} y={z} href="#map-pine" />)}
            {level === 2 && (
                <g>
                    <circle cx="0" cy="6" r="4.1" fill="#bbd9eb" stroke="white" strokeWidth=".8" />
                    <path
                        d="M0 8Q-4 8 0 2Q5 8 0 8Z"
                        fill="#ff8531"
                        stroke="#ca402a"
                        strokeWidth=".7"
                    />
                </g>
            )}
            {getGateFrames(level).map((g) => (
                <path
                    key={g.side}
                    d={`M${g.x + 4 * g.outX} ${g.z + 4 * g.outZ}L${g.x - 5 * g.outX} ${g.z - 5 * g.outZ}`}
                    stroke="#ffe3a2"
                    strokeWidth="3.5"
                />
            ))}
            {getForestTrees(game).map(
                (p, i) =>
                    isTreeStanding(game, i) && <use key={i} href="#map-pine" x={p.x} y={p.z} />,
            )}
            <polygon
                points={MAP.pond.shore.map((p) => p.x + "," + p.z).join(" ")}
                fill="url(#lake)"
                stroke="#fff"
                strokeWidth=".8"
            />
            <path fill="#fff" d="M-16 9q-3 -4 -6 -1l-2 -1v4l2 -1q3 3 6 -1" />
            {level === 2 &&
                COTTAGES.map(({ x, z }) => (
                    <use key={x} href="#map-house" transform={`translate(${x},${z}) scale(.54)`} />
                ))}
            <use href="#map-house" x={house.center.x} y={house.center.z} />
            <g transform={`translate(${market.x},${market.z})`}>
                <rect x="-4" y="-2" width="8" height="5" fill="#9d6038" />
                <path d="M-5 0L-4 -3H4L5 0Z" fill="#fa4144" />
                <path d="M-3 0L-2.5 -3M0 0V-3M3 0L2.5 -3" stroke="white" strokeWidth="1.4" />
            </g>
            {level === 2 &&
                (
                    [
                        ["lumber_yard", MAP.woodYard],
                        ["grill", MAP.grill],
                        ["cannery", MAP.cannery],
                    ] as const
                ).map(
                    ([id, p]) =>
                        getRemainingCost(state, id) === 0 &&
                        getRemainingMaterials(state, id) === 0 && (
                            <use key={id} href="#map-house" x={p.center.x} y={p.center.z} />
                        ),
                )}
            {getRocks(game).map(
                (p, i) =>
                    hasOre(game, i) && (
                        <path
                            key={i}
                            transform={`translate(${p.x},${p.z})`}
                            d="M0 -2L1.6 0L0 2L-1.6 0Z"
                            fill="#32f0ff"
                            stroke="#5129ae"
                            strokeWidth=".7"
                        />
                    ),
            )}
            {getBears(game).map((_, i) => {
                const p = getBearPosition(game, i, { x: 0, z: 0 });
                return (
                    isBearAbout(game, i) &&
                    Number.isFinite(p.x) && (
                        <g key={i} transform={`translate(${p.x},${p.z})`}>
                            <path
                                d="M-1 -1L-1.5 -1.6M1 -1L1.5 -1.6"
                                stroke="#754139"
                                strokeWidth="1.6"
                                strokeLinecap="round"
                            />
                            <circle r="1.7" stroke="#754139" strokeWidth=".55" fill="#fff3d1" />
                            <circle r=".6" cy=".3" fill="#5e3231" />
                        </g>
                    )
                );
            })}
            {target && (
                <g transform={`translate(${target.x},${target.z}) scale(${k})`}>
                    <path
                        fill="#ffce19"
                        stroke="#ab521c"
                        strokeWidth=".65"
                        d="M0 -4L1 -1L4 -1L2 1L3 4L0 2L-3 4L-2 1L-4 -1L-1 -1Z"
                    />
                </g>
            )}
            <circle
                cx={player.x}
                cy={player.z}
                r={2.8 * k}
                stroke="white"
                strokeWidth={k}
                fill="#fb3148"
            />
        </svg>
    );
}

export function VillageMap({ game, close }: { game: Game; close: () => void }) {
    const { t } = useTranslation();
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const el = ref.current;
        el?.showModal();
        return () => el?.close();
    }, []);
    const state = game.store.getState();
    const trail = currentTrail(game);
    return (
        <dialog
            className="village-map"
            ref={ref}
            aria-label={t("hud.map")}
            onCancel={close}
            onClick={(e) => {
                if (e.target === e.currentTarget) close();
            }}
        >
            <div>
                <header>
                    {t("hud.map")}
                    <button onClick={close} aria-label={t("menu.resume")}>
                        ×
                    </button>
                </header>
                <section>
                    <div className="chart-wrap">
                        <Chart game={game} />
                        <div className="legend">
                            <span>●</span> {t("hud.you")} <b>★</b> {t("hud.next")}
                        </div>
                        <p>
                            {state.terrain.level === 1 ? (
                                t("hud.fishingTip")
                            ) : (
                                <>
                                    <strong>✦ {t("hud.rush")} </strong>
                                    {t("hud.tips", {
                                        seconds: BALANCE.aurora.duration,
                                        reward: BALANCE.aurora.reward,
                                    })}
                                </>
                            )}
                        </p>
                        {state.terrain.level === 2 && (
                            <div className="map-order">
                                <OrderDetails game={game} />
                                <p>{t("hud.orderTip", { bonus: BALANCE.orders.feastBonus })}</p>
                            </div>
                        )}
                        {isProductionBuilt(state, "cannery") && (
                            <p className="map-trail">
                                <ResourceIcon resource={trail.resource} />
                                <strong>
                                    {t("hud.trail", { n: game.world.aurora.trail + 1 })} · +$
                                    {BALANCE.aurora.trailPrize}
                                </strong>{" "}
                                {t(`hud.trail_${trail.resource}`)} {game.world.aurora.collected}/
                                {trail.goal}
                            </p>
                        )}
                    </div>
                    <ol>
                        {stops.map(([id, key, resource]) => {
                            const price = getRemainingCost(state, id);
                            const count = getRemainingMaterials(state, id);
                            const materials = PURCHASES[id].materials;
                            const done = !price && !count;
                            return (
                                <li key={id} className={done ? "built" : ""}>
                                    <ResourceIcon resource={resource} />
                                    <div>
                                        <strong>{t(`hud.${key}`)} </strong>
                                        <small>{t(`hud.${key}Info`)}</small>
                                    </div>
                                    <b>
                                        {done ? (
                                            "✓"
                                        ) : (
                                            <>
                                                {price > 0 && <>${price}</>}
                                                {materials && count > 0 && (
                                                    <span>
                                                        <ResourceIcon
                                                            resource={materials.resource}
                                                        />
                                                        {count}
                                                    </span>
                                                )}
                                            </>
                                        )}
                                    </b>
                                </li>
                            );
                        })}
                    </ol>
                </section>
            </div>
        </dialog>
    );
}
