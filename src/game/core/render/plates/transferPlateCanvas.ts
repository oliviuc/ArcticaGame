import type { ResourceId } from "@/game/content/resources";
import { cornerBracketsPath, drawIcon, PLATE_STYLE, roundedRectPath } from "./payPlateCanvas";
import { UPGRADE_ARROW_ICON } from "./plateIcons";
import { drawResourceIcon } from "@/game/core/render/stacks/resourceIcons";

/** Which way goods move through a transfer plate: into the building or out of it. */
export type TransferDirection = "in" | "out";

/** Which side of the plate its building stands on. */
export type PlateSide = "north" | "east" | "south" | "west";

/** Turn of the arrow (drawn pointing north, up the canvas) to point at each side. */
const SIDE_ANGLE: Readonly<Record<PlateSide, number>> = {
    north: 0,
    east: Math.PI / 2,
    south: Math.PI,
    west: -Math.PI / 2,
};

/**
 * Draws a transfer plate (goods into or out of a building): the pay plates' see-through slab
 * and corner marks and one big arrow in the pad's colour: towards the building (on
 * `buildingSide`) to put things in, away from it to take them out. Where plates hand out different goods, a badge in the
 * corner shows which (`badge`; `secondBadge` in the other corner for a plate that takes two). No text. Brighter while the player stands on it.
 */
export function drawTransferPlate(
    ctx: CanvasRenderingContext2D,
    direction: TransferDirection,
    buildingSide: PlateSide,
    color: string,
    active: boolean,
    badge: ResourceId | null,
    secondBadge: ResourceId | null = null,
): void {
    const { width: w, height: h } = ctx.canvas;
    const s = h / 230;
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = "round";

    const outer = 4 * s;
    roundedRectPath(ctx, outer, outer, w - 2 * outer, h - 2 * outer, 30 * s);
    ctx.fillStyle = direction === "in" ? "rgba(12, 91, 150, 0.73)" : "rgba(153, 77, 25, 0.68)";
    ctx.fill();
    if (active) {
        ctx.save();
        ctx.clip();
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
    }

    const inset = 15 * s;
    cornerBracketsPath(ctx, inset, inset, w - 2 * inset, h - 2 * inset, 22 * s, 24 * s);
    ctx.strokeStyle = active ? color : PLATE_STYLE.border;
    ctx.lineWidth = 7 * s;
    ctx.stroke();

    ctx.shadowColor = PLATE_STYLE.shadow;
    ctx.shadowOffsetY = 2 * s;
    ctx.shadowBlur = 6 * s;
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(SIDE_ANGLE[buildingSide] + (direction === "in" ? 0 : Math.PI));
    ctx.translate(-w / 2, -h / 2);
    ctx.fillStyle = direction === "in" ? "#8efaff" : "#ffe071";
    drawIcon(ctx, UPGRADE_ARROW_ICON, w / 2, h / 2, 130 * s);
    ctx.restore();

    // A white disc with the good's icon in the top-left corner, and a second good's in the
    // top-right one.
    const radius = 34 * s;
    const by = inset + radius + 6 * s;
    const discs = [
        [badge, inset + radius + 6 * s],
        [secondBadge, w - inset - radius - 6 * s],
    ] as const;
    for (const [resource, bx] of discs) {
        if (!resource) continue;
        ctx.beginPath();
        ctx.arc(bx, by, radius, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.strokeStyle = color;
        ctx.lineWidth = 5 * s;
        ctx.stroke();
        drawResourceIcon(ctx, resource, bx, by, radius * 1.45);
    }
}
