"use client";

import { useStore } from "zustand";
import { getCount, getInventory } from "@/game/features/inventory";
import type { Game } from "@/game/state/game";
import { PLAYER_INVENTORY } from "../player";

/** Fish carried / capacity. Turns red with "MAX" when the player can't carry more. */
export function CarryCounter({ game }: { game: Game }) {
    const count = useStore(game.store, (s) => getCount(s, PLAYER_INVENTORY, "fish"));
    const capacity = useStore(game.store, (s) => getInventory(s, PLAYER_INVENTORY).capacity);
    const full = count >= capacity;
    return (
        <div className={`hud-chip hud-carry${full ? " is-full" : ""}`} data-testid="carry">
            <span className="hud-chip__icon" aria-hidden>
                🐟
            </span>
            <span>
                {count}/{capacity}
            </span>
            {full && <span className="hud-carry__max">MAX</span>}
        </div>
    );
}
