import type { ResourceId } from "@/game/content/resources";
import { RESOURCE_VISUALS } from "@/game/core/render/stacks/resourceVisuals";

interface ResourceIconProps {
    readonly resource: ResourceId;
}

/**
 * A resource's icon on every DOM surface (HUD, world labels, order bubbles): its emoji. Sized by
 * the surrounding text (`.resource-icon`).
 */
export function ResourceIcon({ resource }: ResourceIconProps) {
    return (
        <span className="resource-icon" aria-hidden>
            {RESOURCE_VISUALS[resource].icon}
        </span>
    );
}
