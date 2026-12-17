import { CupTracker } from "@/game/features/freight/ui/PolarCup";
import { nextProject, toggleProject } from "@/game/features/tutorial";
import { ResourceIcon } from "@/game/core/ui/ResourceIcon";
import { useStore } from "zustand";
import { useTranslation } from "@/game/core/i18n/i18n";
import { CashIcon } from "@/game/core/ui/CashIcon";
import { getMoney, getUncollectedCash } from "@/game/features/economy";
import { getRemainingCost, getRemainingMaterials } from "@/game/features/purchases";
import { getCount, getLimit } from "@/game/features/inventory";
import { getFishingBusinessProgress } from "@/game/features/progression";
import { MARKET_INVENTORY } from "@/game/features/marketplace";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import { getMapLevel } from "@/game/features/terrain";
import { PURCHASE_IDS, PURCHASES } from "@/game/content/purchases";
import type { Game } from "@/game/state/game";
import type { GameState } from "@/game/state/gameState";
import { Fish, Star } from "./HudIcons";

function progress(state: GameState) {
    if (getMapLevel(state) === 1) return getFishingBusinessProgress(state);
    return (
        PURCHASE_IDS.filter(
            (id) => getRemainingCost(state, id) === 0 && getRemainingMaterials(state, id) === 0,
        ).length / PURCHASE_IDS.length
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

/**
 * What the quest chip asks for: the tutorial's step, or what leads to it when the player has to
 * go back for more stock or cash. Nothing between the tutorial's two parts or after it.
 */
function objective(state: GameState) {
    const step = state.tutorial.step;
    if (step === "done" || step === "finished") return null;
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

const YARD = "lumber_yard";
const YARD_LOGS = PURCHASES[YARD].materials?.amount ?? 0;

/** The tutorial's quest chip: the first fisherman, then at map level 2 the lumber yard. */
export function Quest({ game }: { game: Game }) {
    const goal = useStore(game.store, objective);
    const building = goal === "chop_logs" || goal === "deliver_logs" || goal === "build_yard";
    const purchase = building ? YARD : goal === "hire_fisherman" ? "fisherman_1" : null;
    const price = useStore(game.store, (s) => (purchase ? getRemainingCost(s, purchase) : 0));
    const missing = useStore(game.store, (s) => (building ? getRemainingMaterials(s, YARD) : 0));
    const carried = useStore(game.store, (s) => getCount(s, "player", "log"));
    const bag = useStore(game.store, (s) => getLimit(s, "player", "log"));
    const ready = useStore(
        game.store,
        (s) => !!purchase && getMoney(s) < price && getMoney(s) + getUncollectedCash(s) >= price,
    );
    const { t } = useTranslation();
    const racing = useStore(game.store, (s) => s.cup.seconds !== null);
    if (racing) return <CupTracker game={game} />;
    if (!goal) return <Project game={game} />;
    const delivered = YARD_LOGS - missing;
    const gathered = Math.min(YARD_LOGS, delivered + carried);
    const drop = carried >= Math.min(missing, bag) || (goal === "deliver_logs" && carried > 0);
    const action = missing ? (drop ? "deliver_logs" : "chop_logs") : ready ? "collect_cash" : goal;
    return (
        <div className="quest" key={action} aria-live="polite">
            <div className="quest-medal">
                {missing ? (
                    <ResourceIcon resource="log" />
                ) : action === "collect_cash" || action === "earn" ? (
                    <CashIcon />
                ) : building ? (
                    <Star />
                ) : (
                    <Fish />
                )}
            </div>
            <div>
                <div className="quest-caption">
                    {t("hud.quest")}
                    {missing > 0 && (
                        <span>
                            {" "}
                            · {gathered}/{YARD_LOGS}
                        </span>
                    )}
                    {price > 0 && <span> · ${price}</span>}
                </div>
                {t(`hud.${action}`)}
                {missing > 0 && (
                    <div className="quest-progress">
                        <i style={{ width: (100 * gathered) / YARD_LOGS + "%" }} />
                        <b style={{ width: (100 * delivered) / YARD_LOGS + "%" }} />
                    </div>
                )}
            </div>
        </div>
    );
}

function Project({ game }: { game: Game }) {
    const project = useStore(game.store, nextProject);
    const id = project?.[0];
    const pinned = useStore(game.store, (s) => s.tutorial.pin === id);
    const cost = useStore(game.store, (s) => (id ? getRemainingCost(s, id) : 0));
    const logs = useStore(game.store, (s) => (id ? getRemainingMaterials(s, id) : 0));
    const { t } = useTranslation();
    if (!project) return null;
    return (
        <button
            type="button"
            className="next-stop"
            aria-pressed={pinned}
            onClick={() => toggleProject(game)}
        >
            <svg viewBox="0 0 32 32" aria-hidden>
                <path d="M16 30Q3 16 5 11A11 11 0 0 1 27 11Q29 16 16 30Z" fill="currentColor" />
                <circle cx="16" cy="11" r="5" fill="#173d6b" />
            </svg>
            <span>
                <small>{t(pinned ? "hud.tracking" : "hud.locate")}</small>
                {t(`hud.${project[1]}`)}
            </span>
            {logs > 0 && (
                <b>
                    <ResourceIcon resource="log" />
                    {logs}
                </b>
            )}
            {cost > 0 && <b>${cost}</b>}
        </button>
    );
}
