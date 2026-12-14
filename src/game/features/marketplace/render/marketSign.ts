import {
    BoxGeometry,
    CanvasTexture,
    MeshStandardMaterial,
    PlaneGeometry,
    SRGBColorSpace,
    type BufferGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";
import { CANVAS_FONT } from "@/game/core/render/plates/payPlateCanvas";
import type { SeeThroughPart } from "@/game/core/render/seeThrough/seeThrough";
import { HALL_COLORS } from "./marketHallStyle";

/** Canvas pixels per metre of sign. */
const PIXELS_PER_METRE = 300;

/** The board's thickness. */
const DEPTH = 0.12;

const SIGN_STYLE = {
    woodTop: "#93592f",
    woodBottom: "#6f3f1c",
    trim: "#d9a066",
    gold: "#ffcf40",
    goldEdge: "#a8700a",
    text: "#ffffff",
    textEdge: "#4a2812",
    star: "#ffd23f",
    starEdge: "#9a5b00",
} as const;

/** A five-pointed star centred on (x, y), `radius` to its points. */
function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? radius : radius * 0.45;
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
    }
    ctx.closePath();
}

/**
 * The sign's painted face: wood, a trim (gold on the grandest hall), the market's name, and a
 * row of stars along the top, one per level of the market.
 */
function drawSign(canvas: HTMLCanvasElement, label: string, stars: number, gold: boolean): void {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { width: w, height: h } = canvas;
    const wood = ctx.createLinearGradient(0, 0, 0, h);
    wood.addColorStop(0, SIGN_STYLE.woodTop);
    wood.addColorStop(1, SIGN_STYLE.woodBottom);
    ctx.fillStyle = wood;
    ctx.fillRect(0, 0, w, h);
    const inset = h * 0.07;
    ctx.strokeStyle = gold ? SIGN_STYLE.gold : SIGN_STYLE.trim;
    ctx.lineWidth = h * (gold ? 0.05 : 0.03);
    ctx.beginPath();
    ctx.roundRect(inset, inset, w - inset * 2, h - inset * 2, h * 0.08);
    ctx.stroke();

    const starRadius = h * 0.12;
    const starY = h * 0.25;
    const gap = starRadius * 2.5;
    for (let i = 0; i < stars; i++) {
        const x = w / 2 + (i - (stars - 1) / 2) * gap;
        starPath(ctx, x, starY, starRadius);
        ctx.fillStyle = SIGN_STYLE.star;
        ctx.fill();
        ctx.lineWidth = starRadius * 0.22;
        ctx.strokeStyle = SIGN_STYLE.starEdge;
        ctx.stroke();
    }

    let size = h * 0.4;
    ctx.font = `900 ${size}px ${CANVAS_FONT}`;
    const fit = (w - inset * 4) / ctx.measureText(label).width;
    if (fit < 1) {
        size *= fit;
        ctx.font = `900 ${size}px ${CANVAS_FONT}`;
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = size * 0.18;
    ctx.strokeStyle = gold ? SIGN_STYLE.goldEdge : SIGN_STYLE.textEdge;
    ctx.strokeText(label, w / 2, h * 0.65);
    ctx.fillStyle = gold ? SIGN_STYLE.gold : SIGN_STYLE.text;
    ctx.fillText(label, w / 2, h * 0.65);
}

/** The board behind the face, a cap of snow and, on the grandest hall, gold bolts. */
function createBoard(width: number, height: number, gold: boolean): BufferGeometry {
    const cap = new RoundedBoxGeometry(width + 0.12, 0.16, DEPTH + 0.16, 2, 0.06);
    const parts = [
        placePart(new BoxGeometry(width, height, DEPTH), HALL_COLORS.trim, 0, 0, 0),
        placePart(cap, HALL_COLORS.snow, 0, height / 2 + 0.05, 0),
    ];
    if (gold) {
        for (const side of [-1, 1]) {
            const knob = new BoxGeometry(0.16, height + 0.1, DEPTH + 0.06);
            parts.push(placePart(knob, HALL_COLORS.gold, side * (width / 2 + 0.04), 0, 0));
        }
    }
    return mergeParts(parts);
}

/** A sign's meshes (see-through, like the hall), and how to let them go. */
export interface MarketSign {
    readonly parts: readonly SeeThroughPart[];
    dispose(): void;
}

/** The market's sign, `width` by `height`, about its centre, facing +z. */
export function createMarketSign(
    width: number,
    height: number,
    label: string,
    stars: number,
    gold: boolean,
): MarketSign {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * PIXELS_PER_METRE);
    canvas.height = Math.round(height * PIXELS_PER_METRE);
    drawSign(canvas, label, stars, gold);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    const face = new PlaneGeometry(width - 0.08, height - 0.08).translate(0, 0, DEPTH / 2 + 0.005);
    const board = createBoard(width, height, gold);
    const wood = new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.85,
        flatShading: true,
    });
    const paint = new MeshStandardMaterial({ map: texture, roughness: 0.7 });
    return {
        parts: [
            { geometry: board, material: wood },
            { geometry: face, material: paint },
        ],
        dispose() {
            texture.dispose();
            face.dispose();
            board.dispose();
            wood.dispose();
            paint.dispose();
        },
    };
}
