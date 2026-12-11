"use client";

import { useState } from "react";
import { useStore } from "zustand";
import { RESOURCE_IDS, type ResourceId } from "@/game/content/resources";
import { useTranslation } from "@/game/core/i18n/i18n";
import { ResourceIcon } from "@/game/core/ui/ResourceIcon";
import { getCount, getInventory, getTotal } from "@/game/features/inventory";
import { PLAYER_INVENTORY } from "@/game/features/player";
import type { Game } from "@/game/state/game";

/**
 * One resource the player carries: icon and count/capacity, red with "MAX" when the bag (shared
 * by every resource) is full. Collapses away at zero (CSS transition) and keeps showing its last
 * count while it does.
 */
function CarriedResource({ game, resource }: { game: Game; resource: ResourceId }) {
    const { t } = useTranslation();
    const count = useStore(game.store, (s) => getCount(s, PLAYER_INVENTORY, resource));
    const capacity = useStore(game.store, (s) => getInventory(s, PLAYER_INVENTORY).capacity);
    const total = useStore(game.store, (s) => getTotal(s, PLAYER_INVENTORY));
    const [lastCarried, setLastCarried] = useState(count);
    if (count > 0 && count !== lastCarried) setLastCarried(count);
    const carried = count > 0;
    const shown = carried ? count : lastCarried;
    const full = carried && total >= capacity;
    return (
        <div
            className={`hud-carry-slot${carried ? "" : " is-hidden"}`}
            aria-hidden={!carried}
            data-testid={`carry-${resource}`}
            data-count={count}
        >
            <div className={`hud-chip hud-carry${full ? " is-full" : ""}`}>
                <span className="hud-chip__icon" aria-hidden>
                    <ResourceIcon resource={resource} />
                </span>
                <span>
                    {shown}/{capacity}
                </span>
                {full && <span className="hud-carry__max">{t("hud.max")}</span>}
            </div>
        </div>
    );
}

/**
 * What the player carries, one row per resource and only while carrying some. Rows for every
 * resource in content are rendered, so new resources appear here without code changes.
 */
export function CarriedResources({ game }: { game: Game }) {
    return (
        <div className="hud-carry-list" data-testid="carry">
            {RESOURCE_IDS.map((resource) => (
                <CarriedResource key={resource} game={game} resource={resource} />
            ))}
        </div>
    );
}
