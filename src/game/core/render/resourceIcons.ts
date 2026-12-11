import type { ResourceId } from "@/game/content/resources";
import { RESOURCE_VISUALS } from "./resourceVisuals";

/** Pictures are drawn in a 32 x 32 box, with one outline width. */
export const PICTURE_SIZE = 32;
export const PICTURE_OUTLINE_WIDTH = 1.3;

const paths = new Map<string, Path2D>();

function pathOf(d: string): Path2D {
    let path = paths.get(d);
    if (!path) {
        path = new Path2D(d);
        paths.set(d, path);
    }
    return path;
}

/** Draws the resource's icon (emoji or picture) centred on (x, y), `size` pixels across. */
export function drawResourceIcon(
    ctx: CanvasRenderingContext2D,
    resource: ResourceId,
    x: number,
    y: number,
    size: number,
): void {
    const { icon, picture } = RESOURCE_VISUALS[resource];
    ctx.save();
    if (picture) {
        const scale = size / PICTURE_SIZE;
        ctx.translate(x - size / 2, y - size / 2);
        ctx.scale(scale, scale);
        ctx.lineWidth = PICTURE_OUTLINE_WIDTH;
        ctx.lineJoin = "round";
        ctx.strokeStyle = picture.outline;
        for (const shape of picture.shapes) {
            const path = pathOf(shape.d);
            ctx.fillStyle = shape.fill;
            ctx.fill(path);
            ctx.stroke(path);
        }
    } else {
        ctx.font = `${Math.round(size * 0.85)}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(icon, x, y + size * 0.05);
    }
    ctx.restore();
}
