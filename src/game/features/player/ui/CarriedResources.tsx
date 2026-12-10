"use client";

import { useState } from "react";
import { useStore } from "zustand";
import { RESOURCES, type ResourceId } from "@/game/content/resources";
import { useTranslation } from "@/game/core/i18n/i18n";
import { keysOf } from "@/game/core/records";
import { RESOURCE_VISUALS } from "@/game/core/render/resourceVisuals";
import { getCount, getInventory } from "@/game/features/inventory";
import type { Game } from "@/game/state/game";
import { PLAYER_INVENTORY } from "../player";

const RESOURCE_IDS = keysOf(RESOURCES);

/**
 * One resource the player carries: icon and count/capacity, red with "MAX" when the bag is
 * full. Collapses away at zero (CSS transition) and keeps showing its last count while it does.
 */
function CarriedResource({ game, resource }: { game: Game; resource: ResourceId }) {
    const { t } = useTranslation();
    const count = useStore(game.store, (s) => getCount(s, PLAYER_INVENTORY, resource));
    const capacity = useStore(game.store, (s) => getInventory(s, PLAYER_INVENTORY).capacity);
    const [lastCarried, setLastCarried] = useState(count);
    if (count > 0 && count !== lastCarried) setLastCarried(count);
    const carried = count > 0;
    const shown = carried ? count : lastCarried;
    const full = carried && count >= capacity;
    return (
        <div
            className={`hud-carry-slot${carried ? "" : " is-hidden"}`}
            aria-hidden={!carried}
            data-testid={`carry-${resource}`}
            data-count={count}
        >
            <div className="hud-carry-slot__inner">
                <div className={`hud-chip hud-carry${full ? " is-full" : ""}`}>
                    <span className="hud-chip__icon" aria-hidden>
                        {RESOURCE_VISUALS[resource].icon}
                    </span>
                    <span>
                        {shown}/{capacity}
                    </span>
                    {full && <span className="hud-carry__max">{t("hud.max")}</span>}
                </div>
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
