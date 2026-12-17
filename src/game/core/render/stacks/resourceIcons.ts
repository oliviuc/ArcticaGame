import type { ResourceId } from "@/game/content/resources";
import { RESOURCE_ART } from "@/game/core/ui/resourceArt";

const paths = new Map<string, Path2D>();

export function drawResourceIcon(
    ctx: CanvasRenderingContext2D,
    resource: ResourceId,
    x: number,
    y: number,
    size: number,
): void {
    ctx.save();
    ctx.translate(x - size / 2, y - size / 2);
    ctx.scale(size / 64, size / 64);
    ctx.lineCap = ctx.lineJoin = "round";
    for (const [d, fill, stroke, width = 3.2] of RESOURCE_ART[resource]) {
        let path = paths.get(d);
        if (!path) {
            path = new Path2D(d);
            paths.set(d, path);
        }
        if (fill !== "none") {
            ctx.fillStyle = fill;
            ctx.fill(path);
        }
        if (stroke) {
            ctx.strokeStyle = stroke;
            ctx.lineWidth = width;
            ctx.stroke(path);
        }
    }
    ctx.restore();
}
