import { useStore } from "zustand";
import { useTranslation } from "@/game/core/i18n/i18n";
import { CashIcon } from "@/game/core/ui/CashIcon";
import { getMoney, getUncollectedCash } from "@/game/features/economy";
import { getRemainingCost } from "@/game/features/purchases";
import { getCount } from "@/game/features/inventory";
import { getFishingBusinessProgress } from "@/game/features/progression";
import { MARKET_INVENTORY } from "@/game/features/marketplace";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import { getMapLevel } from "@/game/features/terrain";
import { PURCHASE_IDS, type PurchaseId } from "@/game/content/purchases";
import type { Game } from "@/game/state/game";
import type { GameState } from "@/game/state/gameState";
import { Fish, Star } from "./HudIcons";

function progress(state: GameState) {
    if (getMapLevel(state) === 1) return getFishingBusinessProgress(state);
    return (
        PURCHASE_IDS.filter((id) => getRemainingCost(state, id) === 0).length / PURCHASE_IDS.length
    );
}

export function LevelMeter({ game }: { game: Game }) {
    const level = useStore(game.store, getMapLevel);
    const share = useStore(game.store, progress);
    const { t } = useTranslation();
    return (
        <div className="level-meter">
            <Star />
            <div>{t("hud.level", { level })}</div>
            <div
                className="level-track"
                role="progressbar"
                aria-label={t("hud.level", { level })}
                aria-valuenow={Math.round(100 * share)}
            >
                <div style={{ width: share * 100 + "%" }} />
            </div>
        </div>
    );
}

/** Match the guide when a player goes back for more stock or cash. */
function objective(state: GameState) {
    const step = state.tutorial.step;
    if (step === "done") {
        if (getRemainingCost(state, "salesperson_1") > 0) return "seller";
        if (getRemainingCost(state, "market_2") > 0) return "expand";
    }
    if (step === "finished" || step === "complete") return null;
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

export function Quest({ game }: { game: Game }) {
    const goal = useStore(game.store, objective);
    const purchase = goal && goalPurchase[goal];
    const price = useStore(game.store, (s) => (purchase ? getRemainingCost(s, purchase) : 0));
    const { t } = useTranslation();
    if (!goal) return null;
    return (
        <div className="quest" key={goal} aria-live="polite">
            <div className="quest-medal">
                {goal === "collect_cash" || goal === "earn" ? (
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
                    {price > 0 && <span> · ${price}</span>}
                </div>
                {t(`hud.${goal}`)}
            </div>
        </div>
    );
}
