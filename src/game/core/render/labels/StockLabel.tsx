"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { ResourceId } from "@/game/content/resources";
import { i18n } from "@/game/core/i18n/i18n";
import { ResourceIcon } from "@/game/core/ui/ResourceIcon";
import { WorldLabel } from "./WorldLabel";

interface StockLabelProps {
    /** One chip per resource, in this order. */
    readonly resources: readonly ResourceId[];
    /** Polled every frame: units held of a resource. */
    readonly count: (resource: ResourceId) => number;
    /** Polled every frame: most of a resource held; a chip whose resource has no room hides. */
    readonly capacity: (resource: ResourceId) => number;
    /** Height above the parent's origin, in metres. */
    readonly y: number;
    /** A chip turns red when its stock is empty (a booth) or full (storage). */
    readonly warnWhen: "empty" | "full";
    readonly isVisible?: () => boolean;
}

interface Shown {
    count: number;
    capacity: number;
    language: string;
}

/**
 * "🐟 12/20" above a building's stock, one chip per resource it keeps. Text is written to the
 * DOM only when a count, a capacity or the language changes.
 */
export function StockLabel({
    resources,
    count,
    capacity,
    y,
    warnWhen,
    isVisible,
}: StockLabelProps) {
    const chips = useRef<(HTMLDivElement | null)[]>([]);
    const texts = useRef<(HTMLSpanElement | null)[]>([]);
    const shown = useRef<Shown[]>(resources.map(() => ({ count: -1, capacity: -1, language: "" })));
    useFrame(() => {
        for (let i = 0; i < resources.length; i++) {
            const resource = resources[i];
            const chip = chips.current[i];
            const text = texts.current[i];
            const last = shown.current[i];
            if (!resource || !chip || !text || !last) continue;
            const value = count(resource);
            const max = capacity(resource);
            if (value === last.count && max === last.capacity && i18n.language === last.language)
                continue;
            last.count = value;
            last.capacity = max;
            last.language = i18n.language;
            text.textContent = `${value}/${max}`;
            chip.hidden = max <= 0;
            chip.classList.toggle("is-warning", warnWhen === "empty" ? value === 0 : value >= max);
        }
    });
    return (
        <WorldLabel y={y} isVisible={isVisible}>
            <div className="label-chips">
                {resources.map((resource, i) => (
                    <div
                        key={resource}
                        className="label-chip"
                        ref={(chip) => {
                            chips.current[i] = chip;
                        }}
                    >
                        <ResourceIcon resource={resource} />
                        <span
                            ref={(text) => {
                                texts.current[i] = text;
                            }}
                        />
                    </div>
                ))}
            </div>
        </WorldLabel>
    );
}
