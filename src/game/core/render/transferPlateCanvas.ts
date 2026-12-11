import { cornerBracketsPath, drawIcon, PLATE_STYLE, roundedRectPath } from "./payPlateCanvas";
import { UPGRADE_ARROW_ICON } from "./plateIcons";

/** Which way fish move through a transfer plate: into the storage or out of it. */
export type TransferDirection = "in" | "out";

/**
 * Draws a transfer plate (fish into or out of the store): the pay plates' see-through slab
 * and corner marks and one big arrow in the pad's colour: towards the storage to put fish
 * in, away from it to take them out. No text. Brighter while the player stands on it.
 */
export function drawTransferPlate(
    ctx: CanvasRenderingContext2D,
    direction: TransferDirection,
    color: string,
    active: boolean,
): void {
    const { width: w, height: h } = ctx.canvas;
    const s = h / 230;
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = "round";

    const outer = 4 * s;
    roundedRectPath(ctx, outer, outer, w - 2 * outer, h - 2 * outer, 30 * s);
    ctx.fillStyle = PLATE_STYLE.background;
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
    // The storage is west of its pads: "in" points at it, "out" points away from it.
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(direction === "in" ? -Math.PI / 2 : Math.PI / 2);
    ctx.translate(-w / 2, -h / 2);
    ctx.fillStyle = color;
    drawIcon(ctx, UPGRADE_ARROW_ICON, w / 2, h / 2, 130 * s);
    ctx.restore();
}
