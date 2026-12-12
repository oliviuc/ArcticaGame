import type { ResourceId } from "@/game/content/resources";
import { RESOURCE_VISUALS } from "./resourceVisuals";

/** Draws the resource's emoji centred on (x, y), `size` pixels across. */
export function drawResourceIcon(
    ctx: CanvasRenderingContext2D,
    resource: ResourceId,
    x: number,
    y: number,
    size: number,
): void {
    ctx.save();
    ctx.font = `${Math.round(size * 0.85)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(RESOURCE_VISUALS[resource].icon, x, y + size * 0.05);
    ctx.restore();
}
