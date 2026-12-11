import type { ResourceId } from "@/game/content/resources";
import { PICTURE_OUTLINE_WIDTH, PICTURE_SIZE } from "@/game/core/render/resourceIcons";
import { RESOURCE_VISUALS } from "@/game/core/render/resourceVisuals";

interface ResourceIconProps {
    readonly resource: ResourceId;
}

/**
 * A resource's icon on every DOM surface (HUD, world labels, order bubbles): its emoji, or the
 * game's own picture where no emoji fits. Sized by the surrounding text (`.resource-icon`).
 */
export function ResourceIcon({ resource }: ResourceIconProps) {
    const { icon, picture } = RESOURCE_VISUALS[resource];
    if (!picture) {
        return (
            <span className="resource-icon" aria-hidden>
                {icon}
            </span>
        );
    }
    return (
        <svg
            className="resource-icon resource-icon--picture"
            viewBox={`0 0 ${PICTURE_SIZE} ${PICTURE_SIZE}`}
            aria-hidden
            focusable="false"
        >
            <g stroke={picture.outline} strokeWidth={PICTURE_OUTLINE_WIDTH} strokeLinejoin="round">
                {picture.shapes.map((shape) => (
                    <path key={shape.d} d={shape.d} fill={shape.fill} />
                ))}
            </g>
        </svg>
    );
}
