import { useEffect, useState } from "react";
import { currentTrail } from "@/game/features/aurora";
import { BALANCE } from "@/game/content/balance";
import { ResourceIcon } from "@/game/core/ui/ResourceIcon";
import { useStore } from "zustand";
import { useTranslation } from "@/game/core/i18n/i18n";
import { CashIcon } from "@/game/core/ui/CashIcon";
import { getMoney, getUncollectedCash } from "@/game/features/economy";
import { getRemainingCost, getRemainingMaterials } from "@/game/features/purchases";
import { getCount, getFreeSpaceFor } from "@/game/features/inventory";
import { getFishingBusinessProgress } from "@/game/features/progression";
import { MARKET_INVENTORY } from "@/game/features/marketplace";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import { getMapLevel } from "@/game/features/terrain";
import { PURCHASE_IDS, PURCHASES, type PurchaseId } from "@/game/content/purchases";
import type { Game } from "@/game/state/game";
import type { GameState } from "@/game/state/gameState";
import { Fish, Star } from "./HudIcons";

function progress(state: GameState) {
    if (getMapLevel(state) === 1) return getFishingBusinessProgress(state);
    return (
        PURCHASE_IDS.filter((id) => getRemainingCost(state, id) === 0).length / PURCHASE_IDS.length
    );
}

export function LevelMeter({ game, open }: { game: Game; open: () => void }) {
    const level = useStore(game.store, getMapLevel);
    const share = useStore(game.store, progress);
    const { t } = useTranslation();
    return (
        <button
            type="button"
            className="level-meter"
            onClick={open}
            aria-haspopup="dialog"
            aria-label={t("hud.map")}
        >
            <Star />
            <svg className="mini-map" viewBox="0 0 24 24" aria-hidden>
                <path d="M2 5L9 2L15 5L22 2V19L15 22L9 19L2 22Z" fill="#72efff" />
                <path d="M9 2V19L15 22V5Z" fill="#26acea" />
                <path d="M5 14L10 10L15 14L19 8" stroke="white" strokeWidth="2" fill="none" />
            </svg>
            <div>{t("hud.level", { level })}</div>
            <div
                className="level-track"
                role="progressbar"
                aria-label={t("hud.level", { level })}
                aria-valuenow={Math.round(100 * share)}
            >
                <div style={{ width: share * 100 + "%" }} />
            </div>
        </button>
    );
}

/** Match the guide when a player goes back for more stock or cash. */
function objective(state: GameState) {
    const step = state.tutorial.step;
    if (step === "done") {
        if (getRemainingCost(state, "salesperson_1") > 0) return "seller";
        if (getRemainingCost(state, "market_2") > 0) return "expand";
    }
    if (step === "finished") return null;
    if (step === "sell_fish" || step === "hire_fisherman") {
        if (step === "hire_fisherman") {
            const cost = getRemainingCost(state, "fisherman_1");
            if (getMoney(state) >= cost) return step;
            if (getMoney(state) + getUncollectedCash(state) >= cost) return "collect_cash";
        }
        if (getCount(state, "player", "fish") || getCount(state, MARKET_INVENTORY, "fish"))
            return "sell_fish";
        if (getCount(state, STORAGE_INVENTORY, "fish")) return "restock";
        return "earn";
    }
    return step;
}

const goalPurchase: Partial<Record<NonNullable<ReturnType<typeof objective>>, PurchaseId>> = {
    hire_fisherman: "fisherman_1",
    done: "house_level_2",
    seller: "salesperson_1",
    expand: "market_2",
};

const buildings = {
    chop_logs: "lumber_yard",
    deliver_logs: "lumber_yard",
    build_yard: "lumber_yard",
    build_grill: "grill",
    build_cannery: "cannery",
} as const;

export function Quest({ game }: { game: Game }) {
    const goal = useStore(game.store, objective);
    const site = goal && goal in buildings ? buildings[goal as keyof typeof buildings] : undefined;
    const purchase = site ?? (goal && goalPurchase[goal]);
    const price = useStore(game.store, (s) => (purchase ? getRemainingCost(s, purchase) : 0));
    const missing = useStore(game.store, (s) => (site ? getRemainingMaterials(s, site) : 0));
    const material = site === "cannery" ? "metal" : "log";
    const carried = useStore(game.store, (s) => getCount(s, "player", material));
    const ready = useStore(
        game.store,
        (s) => !!purchase && getMoney(s) < price && getMoney(s) + getUncollectedCash(s) >= price,
    );
    const { t } = useTranslation();
    if (goal === "complete") return <TrailQuest game={game} />;
    if (!goal) return null;
    const total = site ? (PURCHASES[site].materials?.amount ?? 0) : 0;
    const delivered = total - missing;
    const gathered = Math.min(total, delivered + carried);
    const drop =
        carried >= Math.min(missing, BALANCE.player.carryPerGood) ||
        (site === "lumber_yard" && goal === "deliver_logs" && carried > 0);
    const action = missing
        ? site === "cannery"
            ? drop
                ? "dropOre"
                : "ore"
            : site === "grill"
              ? drop
                  ? "drop"
                  : "wood"
              : drop
                ? "deliver_logs"
                : "chop_logs"
        : ready
          ? "collect_cash"
          : goal;
    const item = missing
        ? material
        : goal === "hunt_meat"
          ? "meat"
          : goal === "cook_meat"
            ? "steak"
            : goal === "build_cannery"
              ? "can"
              : null;
    return (
        <div className="quest" key={action} aria-live="polite">
            <div className="quest-medal">
                {item ? (
                    <ResourceIcon resource={item} />
                ) : action === "collect_cash" || action === "earn" ? (
                    <CashIcon />
                ) : goal === "catch_fish" ||
                  goal === "sell_fish" ||
                  goal === "restock" ||
                  goal === "hire_fisherman" ? (
                    <Fish />
                ) : (
                    <Star />
                )}
            </div>
            <div>
                <div className="quest-caption">
                    {t("hud.quest")}
                    {missing > 0 && (
                        <span>
                            {" "}
                            · {gathered}/{total}
                        </span>
                    )}
                    {price > 0 && <span> · ${price}</span>}
                </div>
                {t(`hud.${action}`)}
                {missing > 0 && (
                    <div className="quest-progress">
                        <i style={{ width: (100 * gathered) / total + "%" }} />
                        <b style={{ width: (100 * delivered) / total + "%" }} />
                    </div>
                )}
            </div>
        </div>
    );
}

function TrailQuest({ game }: { game: Game }) {
    const { t } = useTranslation();
    const [lap, update] = useState(() => ({ ...game.world.aurora }));
    useEffect(
        () => game.events.on("auroraCharged", () => update({ ...game.world.aurora })),
        [game],
    );
    const { resource, goal } = currentTrail(game);
    const full = useStore(game.store, (s) => getFreeSpaceFor(s, "player", resource) === 0);
    return (
        <div key={lap.trail} className="quest" aria-live="polite">
            <div className="quest-medal">
                <ResourceIcon resource={resource} />
            </div>
            <div>
                <div className="quest-caption">
                    {t("hud.trail", { n: lap.trail + 1 })} · +${BALANCE.aurora.trailPrize}
                </div>
                {full ? t("hud.full") : t(`hud.trail_${resource}`)} {lap.collected}/{goal}
            </div>
        </div>
    );
}
