import { CanvasTexture, SRGBColorSpace } from "three";
import type { ResourceId } from "@/game/content/resources";
import { CANVAS_FONT } from "@/game/core/render/plates/payPlateCanvas";
import { drawResourceIcon } from "@/game/core/render/stacks/resourceIcons";

/**
 * The painted face of a wooden stock sign (the storage's and the market's): a cream panel per
 * good with sprigs, the good's icon and "12/100", turning red at the limit worth a warning.
 */

/** Canvas pixels per metre of sign. */
const PIXELS_PER_METRE = 240;

const FACE_STYLE = {
    rim: "#7c4a26",
    paperTop: "#fdf3d8",
    paperBottom: "#f1dfb4",
    warnTop: "#ffe1d6",
    warnBottom: "#ffc3b3",
    ink: "#4a2c17",
    inkWarn: "#c2331f",
    leaf: "#8fae5a",
    wave: "#58b4e6",
    waveLight: "#a9defa",
} as const;

export interface StockSource {
    count(resource: ResourceId): number;
    /** Most of a good kept; a good with no room has no panel. */
    capacity(resource: ResourceId): number;
}

interface StockFaceOptions {
    readonly resources: readonly ResourceId[];
    /** The state painted in red: a full storage, or an empty shelf. */
    readonly warnWhen: "full" | "empty";
    /** The wood round the panels. */
    readonly wood: string;
}

export interface StockFace {
    readonly texture: CanvasTexture;
    /**
     * Every frame: repaints only when a count or a limit changes. Returns 1 as stock arrives,
     * -1 as it leaves and 0 otherwise (also on the first paint), for the sign to react to.
     */
    update(source: StockSource): -1 | 0 | 1;
    /** Shows the face's middle this much bigger (1 as painted), without repainting it. */
    zoom(scale: number): void;
    dispose(): void;
}

/** A sprig of leaves growing up from (x, y), leaning towards `lean` (-1 left, 1 right). */
function drawSprig(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    lean: number,
): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(lean * 0.25);
    ctx.fillStyle = FACE_STYLE.leaf;
    ctx.strokeStyle = FACE_STYLE.leaf;
    ctx.lineWidth = size * 0.07;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -size);
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
        for (const side of [-1, 1]) {
            ctx.save();
            ctx.translate(0, -size * (0.2 + i * 0.3));
            ctx.rotate(side * 0.9);
            ctx.beginPath();
            ctx.ellipse(0, -size * 0.17, size * 0.085, size * 0.19, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }
    ctx.restore();
}

/** A curling wave centred on (x, y), `width` across. */
function drawWave(ctx: CanvasRenderingContext2D, x: number, y: number, width: number): void {
    const half = width / 2;
    const rise = width * 0.11;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const [color, lift, line] of [
        [FACE_STYLE.wave, 0, 0.085],
        [FACE_STYLE.waveLight, -0.04, 0.035],
    ] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width * line;
        ctx.beginPath();
        ctx.moveTo(x - half, y + width * lift);
        ctx.quadraticCurveTo(x - half * 0.5, y - rise + width * lift, x, y + width * lift);
        ctx.quadraticCurveTo(x + half * 0.5, y + rise + width * lift, x + half, y + width * lift);
        ctx.stroke();
    }
    ctx.restore();
}

interface Line {
    readonly resource: ResourceId;
    count: number;
    capacity: number;
}

/** One good's panel, filling the canvas from `x` for `w` pixels. */
function drawPanel(
    ctx: CanvasRenderingContext2D,
    line: Line,
    x: number,
    w: number,
    h: number,
    warn: boolean,
    sprigs: { readonly left: boolean; readonly right: boolean },
): void {
    const inset = h * 0.09;
    const paper = ctx.createLinearGradient(0, inset, 0, h - inset);
    paper.addColorStop(0, warn ? FACE_STYLE.warnTop : FACE_STYLE.paperTop);
    paper.addColorStop(1, warn ? FACE_STYLE.warnBottom : FACE_STYLE.paperBottom);
    ctx.beginPath();
    ctx.roundRect(x + inset, inset, w - inset * 2, h - inset * 2, h * 0.2);
    ctx.fillStyle = paper;
    ctx.fill();
    ctx.lineWidth = h * 0.05;
    ctx.strokeStyle = warn ? FACE_STYLE.inkWarn : FACE_STYLE.rim;
    ctx.stroke();

    const middle = h * 0.46;
    const edge = Math.min(w * 0.075, h * 0.32);
    if (sprigs.left) drawSprig(ctx, x + edge, h * 0.68, h * 0.34, -1);
    if (sprigs.right) drawSprig(ctx, x + w - edge, h * 0.68, h * 0.34, 1);
    if (line.resource === "fish") drawWave(ctx, x + w / 2, h * 0.83, Math.min(w * 0.16, h * 0.6));

    // The icon and the count, centred together.
    const text = `${line.count}/${line.capacity}`;
    const icon = h * 0.5;
    const gap = h * 0.06;
    let size = h * 0.5;
    ctx.font = `900 ${size}px ${CANVAS_FONT}`;
    const room = w - edge * 2 - h * 0.2 - icon - gap;
    const fit = room / ctx.measureText(text).width;
    if (fit < 1) {
        size *= fit;
        ctx.font = `900 ${size}px ${CANVAS_FONT}`;
    }
    const textWidth = ctx.measureText(text).width;
    const left = x + (w - icon - gap - textWidth) / 2;
    drawResourceIcon(ctx, line.resource, left + icon / 2, middle, icon);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = warn ? FACE_STYLE.inkWarn : FACE_STYLE.ink;
    ctx.fillText(text, left + icon + gap, middle + size * 0.04);
}

/** A face `width` by `height` metres. */
export function createStockFace(
    width: number,
    height: number,
    { resources, warnWhen, wood }: StockFaceOptions,
): StockFace {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * PIXELS_PER_METRE);
    canvas.height = Math.round(height * PIXELS_PER_METRE);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    const lines: Line[] = resources.map((resource) => ({ resource, count: -1, capacity: -1 }));

    const paint = () => {
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const { width: w, height: h } = canvas;
        ctx.fillStyle = wood;
        ctx.fillRect(0, 0, w, h);
        const shown = lines.filter((line) => line.capacity > 0);
        const cell = w / Math.max(shown.length, 1);
        shown.forEach((line, i) => {
            const warn = warnWhen === "empty" ? line.count === 0 : line.count >= line.capacity;
            const sprigs = { left: i === 0, right: i === shown.length - 1 };
            drawPanel(ctx, line, i * cell, cell, h, warn, sprigs);
        });
        texture.needsUpdate = true;
    };

    return {
        texture,
        update(source) {
            let changed = false;
            let direction: -1 | 0 | 1 = 0;
            for (let i = 0; i < lines.length; i++) {
                const line = lines[i];
                if (!line) continue;
                const count = source.count(line.resource);
                const capacity = source.capacity(line.resource);
                if (count === line.count && capacity === line.capacity) continue;
                if (line.count >= 0 && count !== line.count) {
                    direction = count > line.count ? 1 : -1;
                }
                line.count = count;
                line.capacity = capacity;
                changed = true;
            }
            if (changed) paint();
            return direction;
        },
        zoom(scale) {
            texture.repeat.setScalar(1 / scale);
            texture.offset.setScalar((1 - 1 / scale) / 2);
        },
        dispose: () => texture.dispose(),
    };
}
