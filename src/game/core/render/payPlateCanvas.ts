import { CASH_COLORS } from "./cashVisuals";
import { plateIconPath, UPGRADE_ARROW_ICON, type PlateIcon } from "./plateIcons";

/** Everything a pay plate shows. Filled in by its owner every frame (no allocation). */
export interface PayPlateView {
    visible: boolean;
    /** Money still to pay. */
    price: number;
    /** 0..1: how far the stand-still wait before paying has loaded. */
    hold: number;
    /** 0..1 of the full price already paid. */
    paid: number;
    /** The wallet covers the price: the price shows in green. */
    affordable: boolean;
}

/** Canvas pixels per metre of plate. Sharp at the game's zoom on a 3x phone screen. */
export const PLATE_PIXELS_PER_METRE = 128;

export const CANVAS_FONT =
    'ui-rounded, "SF Pro Rounded", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Look of every pay plate: see-through dark slab (soft on the snow), white corner marks, white icon, price. */
const PLATE_STYLE = {
    background: "rgba(40, 48, 60, 0.34)",
    paidFill: "rgba(108, 193, 91, 0.38)",
    border: "rgba(255, 255, 255, 0.7)",
    hold: "rgba(255, 255, 255, 0.95)",
    text: "rgba(255, 255, 255, 0.95)",
    priceAffordable: "#a8f597",
    priceShort: "rgba(255, 255, 255, 0.75)",
    shadow: "rgba(16, 40, 60, 0.6)",
    badge: "#3fb85a",
} as const;

/**
 * Rounded rectangle starting at the middle of the top edge and running clockwise, so a dash
 * of length `perimeter * hold` traces the loading border from 12 o'clock.
 */
function roundedRectPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
): number {
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
    return 2 * (w + h) - 8 * r + 2 * Math.PI * r;
}

/** The currency icon (as in `CashIcon`): two bills with a band, `w` wide. */
function drawCashIcon(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void {
    const u = w / 32;
    ctx.fillStyle = CASH_COLORS.print;
    ctx.beginPath();
    ctx.roundRect(x + 4 * u, y + u, 27 * u, 16 * u, 3 * u);
    ctx.fill();
    ctx.fillStyle = CASH_COLORS.paper;
    ctx.strokeStyle = CASH_COLORS.ink;
    ctx.lineWidth = 1.4 * u;
    ctx.beginPath();
    ctx.roundRect(x + u, y + 5 * u, 27 * u, 16 * u, 3 * u);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = CASH_COLORS.print;
    ctx.fillRect(x + 4.5 * u, y + 8.5 * u, 20 * u, 9 * u);
    ctx.fillStyle = CASH_COLORS.band;
    ctx.fillRect(x + 10.5 * u, y + 4.3 * u, 8 * u, 17.4 * u);
}

/** Rounded corner marks of the inset frame, `arm` long past each corner's curve. */
function cornerBracketsPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    arm: number,
): void {
    const right = x + w;
    const bottom = y + h;
    ctx.beginPath();
    ctx.moveTo(x, y + r + arm);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.lineTo(x + r + arm, y);
    ctx.moveTo(right - r - arm, y);
    ctx.lineTo(right - r, y);
    ctx.arcTo(right, y, right, y + r, r);
    ctx.lineTo(right, y + r + arm);
    ctx.moveTo(right, bottom - r - arm);
    ctx.lineTo(right, bottom - r);
    ctx.arcTo(right, bottom, right - r, bottom, r);
    ctx.lineTo(right - r - arm, bottom);
    ctx.moveTo(x + r + arm, bottom);
    ctx.lineTo(x + r, bottom);
    ctx.arcTo(x, bottom, x, bottom - r, r);
    ctx.lineTo(x, bottom - r - arm);
}

/** Fills `icon` in the current fill style, `size` px square, centred on (cx, cy). */
function drawIcon(
    ctx: CanvasRenderingContext2D,
    icon: PlateIcon,
    cx: number,
    cy: number,
    size: number,
): void {
    ctx.save();
    ctx.translate(cx - size / 2, cy - size / 2);
    ctx.scale(size / icon.size, size / icon.size);
    ctx.fill(plateIconPath(icon));
    ctx.restore();
}

/** For upgrade plates: the level now, out of how many there are. */
export interface PlateLevel {
    readonly current: number;
    readonly max: number;
}

/**
 * Draws a whole plate into its canvas: slab, paid share rising from the bottom, corner marks
 * with the loading trace around the frame, the icon (with an upgrade badge and level pips for
 * upgrades), then the price.
 */
export function drawPayPlate(
    ctx: CanvasRenderingContext2D,
    icon: PlateIcon,
    level: PlateLevel | null,
    price: string,
    view: Readonly<PayPlateView>,
): void {
    const { width: w, height: h } = ctx.canvas;
    const s = h / 230; // layout units: a 230 px tall plate
    ctx.clearRect(0, 0, w, h);
    ctx.setLineDash([]);
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.lineCap = "round";

    const outer = 4 * s;
    roundedRectPath(ctx, outer, outer, w - 2 * outer, h - 2 * outer, 30 * s);
    ctx.fillStyle = PLATE_STYLE.background;
    ctx.fill();
    if (view.paid > 0) {
        ctx.save();
        ctx.clip();
        ctx.fillStyle = PLATE_STYLE.paidFill;
        const top = h * (1 - Math.min(view.paid, 1));
        ctx.fillRect(0, top, w, h - top);
        ctx.restore();
    }

    const inset = 15 * s;
    const frame = { x: inset, y: inset, w: w - 2 * inset, h: h - 2 * inset, r: 22 * s };
    cornerBracketsPath(ctx, frame.x, frame.y, frame.w, frame.h, frame.r, 24 * s);
    ctx.strokeStyle = PLATE_STYLE.border;
    ctx.lineWidth = 7 * s;
    ctx.stroke();
    if (view.hold > 0) {
        const perimeter = roundedRectPath(ctx, frame.x, frame.y, frame.w, frame.h, frame.r);
        ctx.strokeStyle = PLATE_STYLE.hold;
        ctx.lineWidth = 9 * s;
        ctx.setLineDash([perimeter * Math.min(view.hold, 1), perimeter]);
        ctx.stroke();
        ctx.setLineDash([]);
    }

    // A soft dark halo keeps white shapes readable on the see-through slab over bright snow.
    ctx.shadowColor = PLATE_STYLE.shadow;
    ctx.shadowOffsetY = 2 * s;
    ctx.shadowBlur = 6 * s;
    ctx.fillStyle = PLATE_STYLE.text;
    const iconSize = (level ? 104 : 120) * s;
    const iconX = w / 2;
    const iconY = h * (level ? 0.36 : 0.4);
    drawIcon(ctx, icon, iconX, iconY, iconSize);

    if (level) {
        // Badge: a green disc with an up arrow on the icon's top right.
        const bx = iconX + iconSize * 0.48;
        const by = iconY - iconSize * 0.36;
        const radius = 27 * s;
        ctx.beginPath();
        ctx.arc(bx, by, radius, 0, Math.PI * 2);
        ctx.fillStyle = PLATE_STYLE.badge;
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.strokeStyle = PLATE_STYLE.text;
        ctx.lineWidth = 3 * s;
        ctx.stroke();
        ctx.fillStyle = PLATE_STYLE.text;
        drawIcon(ctx, UPGRADE_ARROW_ICON, bx, by, radius * 1.5);
        // Pips: one per level, filled up to the current one.
        const spacing = 26 * s;
        const py = h * 0.645;
        const first = w / 2 - ((level.max - 1) * spacing) / 2;
        ctx.shadowColor = PLATE_STYLE.shadow;
        ctx.lineWidth = 3 * s;
        for (let i = 0; i < level.max; i++) {
            ctx.beginPath();
            ctx.arc(first + i * spacing, py, 8 * s, 0, Math.PI * 2);
            if (i < level.current) ctx.fill();
            else ctx.stroke();
        }
    }

    // Price row: cash icon, then the amount, centred together.
    const maxWidth = w - 2 * inset - 24 * s;
    const cashWidth = 56 * s;
    const gap = 8 * s;
    ctx.font = `800 ${54 * s}px ${CANVAS_FONT}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const textWidth = Math.min(ctx.measureText(price).width, maxWidth - cashWidth - gap);
    const left = (w - cashWidth - gap - textWidth) / 2;
    const rowY = h * 0.81;
    ctx.shadowColor = "transparent";
    drawCashIcon(ctx, left, rowY - cashWidth * 0.35, cashWidth);
    ctx.shadowColor = PLATE_STYLE.shadow;
    ctx.fillStyle = view.affordable ? PLATE_STYLE.priceAffordable : PLATE_STYLE.priceShort;
    ctx.fillText(price, left + cashWidth + gap, rowY, maxWidth - cashWidth - gap);
}
