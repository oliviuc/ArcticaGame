import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { useStore } from "zustand";
import { BALANCE } from "@/game/content/balance";
import { useTranslation } from "@/game/core/i18n/i18n";
import { ResourceIcon } from "@/game/core/ui/ResourceIcon";
import { byBoard, orderOffer, fillOrder } from "@/game/features/aurora";
import { getCount } from "@/game/features/inventory";
import type { Game } from "@/game/state/game";
import type { GameEvents } from "@/game/state/gameEvents";

function useOrder(game: Game) {
    const [offer, setOffer] = useState(() => orderOffer(game));
    useEffect(() => game.events.on("orderFilled", () => setOffer(orderOffer(game))), [game]);
    const count = useStore(game.store, (s) => getCount(s, "player", offer.order.resource));
    return { ...offer, count };
}

export function OrderDetails({ game }: { game: Game }) {
    return <OrderGoods {...useOrder(game)} />;
}

function OrderGoods({ order, count, feast, price }: ReturnType<typeof useOrder>) {
    return (
        <span className={count >= order.amount ? "order-goods ready" : "order-goods"}>
            <ResourceIcon resource={order.resource} />
            {Math.min(count, order.amount)}/{order.amount}
            <b>
                {feast ? "✦ " : ""}+${price}
            </b>
        </span>
    );
}

function OrderPrompt({ game, paused }: { game: Game; paused: boolean }) {
    const { t } = useTranslation();
    const offer = useOrder(game);
    useEffect(() => {
        const press = (e: KeyboardEvent) => {
            if (e.code !== "KeyE" || paused || e.repeat || e.ctrlKey || e.altKey || e.metaKey)
                return;
            e.preventDefault();
            fillOrder(game);
        };
        window.addEventListener("keydown", press);
        return () => {
            window.removeEventListener("keydown", press);
        };
    }, [game, paused]);
    const progress = offer.deliveries % BALANCE.orders.deliveriesPerFeast;
    return (
        <div className="order-prompt">
            <div>
                <small>
                    {t("hud.orders")} · {progress}/{BALANCE.orders.deliveriesPerFeast}
                </small>
                <OrderGoods {...offer} />
            </div>
            <button
                type="button"
                onClick={() => fillOrder(game)}
                disabled={paused || offer.count < offer.order.amount}
                aria-keyshortcuts="E"
            >
                {t("hud.deliver")} <kbd>E</kbd>
            </button>
        </div>
    );
}

export interface RewardFrame {
    update(): void;
}

/** A single feedback row keeps rapid hits legible. The timer shares simulation time,
 * so pausing to look at the map costs no combo time. */
export function VillageRewards({
    game,
    paused,
    ref,
}: {
    game: Game;
    paused: boolean;
    ref: Ref<RewardFrame>;
}) {
    const { t } = useTranslation();
    const [near, setNear] = useState(false);
    const [hit, setHit] = useState<GameEvents["skillHit"] | null>(null);
    const [sale, setSale] = useState<GameEvents["orderFilled"] | null>(null);
    const timer = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const skill = game.events.on("skillHit", (e) => {
            setHit(e);
            timer.current?.animate([{ scale: "1.19" }, { scale: "1" }], {
                duration: 235,
                easing: "ease-out",
            });
        });
        const order = game.events.on("orderFilled", setSale);
        return () => {
            skill();
            order();
        };
    }, [game]);
    useImperativeHandle(
        ref,
        () => ({
            update() {
                const atBoard = byBoard(game);
                if (atBoard !== near) setNear(atBoard);
                if (!hit) return;
                const time = game.world.aurora.chainUntil - game.world.time;
                if (time <= 0) setHit(null);
                else if (timer.current)
                    timer.current.style.setProperty(
                        "--time",
                        String(time / BALANCE.skill.chainSeconds),
                    );
            },
        }),
        [game, near, hit],
    );
    const name = hit?.kind === "bullseye" ? "bullseye" : hit?.kind === "reel" ? "chain" : "impact";
    return (
        <>
            {hit && !near && (
                <div className="skill-chain" ref={timer}>
                    {t(`hud.${name}`)} <strong>×{hit.chain}</strong>
                    {hit.bonus > 0 && <b>+${hit.bonus}</b>}
                </div>
            )}
            {near && <OrderPrompt game={game} paused={paused} />}
            {sale && (
                <div
                    className="order-prize"
                    role="status"
                    key={sale.deliveries}
                    onAnimationEnd={() => setSale(null)}
                >
                    {t(sale.feast ? "hud.feast" : "hud.delivered")} <b>+${sale.price}</b>
                </div>
            )}
        </>
    );
}
