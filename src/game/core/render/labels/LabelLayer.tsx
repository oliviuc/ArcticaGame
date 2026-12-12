"use client";

import { bindLabelElement, useLabelEntries, type LabelEntry } from "./labelRegistry";

function LabelSlot({ entry }: { entry: LabelEntry }) {
    const { id } = entry;
    return (
        <div
            className="label-anchor"
            ref={(element) => {
                bindLabelElement(id, element);
                return () => bindLabelElement(id, null);
            }}
        >
            <div className="world-label">{entry.content}</div>
        </div>
    );
}

/**
 * The DOM side of every `WorldLabel`: mounted once by the game root, over the canvas and the
 * same size. Renders the labels' content; `LabelProjector` moves them.
 */
export function LabelLayer() {
    const entries = useLabelEntries((state) => state.entries);
    return (
        <div className="label-layer">
            {entries.map((entry) => (
                <LabelSlot key={entry.id} entry={entry} />
            ))}
        </div>
    );
}
