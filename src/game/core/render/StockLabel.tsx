"use client";

import type { ResourceId } from "@/game/content/resources";
import { RESOURCE_VISUALS } from "./resourceVisuals";
import { useLiveText } from "./useLiveText";
import { WorldLabel } from "./WorldLabel";

interface StockLabelProps {
    readonly resource: ResourceId;
    readonly capacity: number;
    /** Polled every frame. */
    readonly count: () => number;
    /** Height above the parent's origin, in metres. */
    readonly y: number;
    /** The label turns red when the stock is empty (a booth) or full (storage). */
    readonly warnWhen: "empty" | "full";
    readonly isVisible?: () => boolean;
}

/** "🐟 12/20" above a building's stock. */
export function StockLabel({ resource, capacity, count, y, warnWhen, isVisible }: StockLabelProps) {
    const text = useLiveText(
        count,
        (value) => `${value}/${capacity}`,
        (element, value) => {
            const warn = warnWhen === "empty" ? value === 0 : value >= capacity;
            element.parentElement?.classList.toggle("is-warning", warn);
        },
    );
    return (
        <WorldLabel y={y} isVisible={isVisible}>
            <div className="label-chip">
                <span aria-hidden>{RESOURCE_VISUALS[resource].icon}</span>
                <span ref={text} />
            </div>
        </WorldLabel>
    );
}
