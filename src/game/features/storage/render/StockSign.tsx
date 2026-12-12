"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    CanvasTexture,
    PlaneGeometry,
    SRGBColorSpace,
    MeshStandardMaterial,
    type Group,
} from "three";
import { CANVAS_FONT } from "@/game/core/render/plates/payPlateCanvas";
import { drawResourceIcon } from "@/game/core/render/stacks/resourceIcons";
import type { ResourceId } from "@/game/content/resources";
import {
    createStockSignBoardGeometry,
    STOCK_SIGN_COLORS,
    type StockSignShape,
} from "./stockSignGeometry";

/** Canvas pixels per metre of sign. */
const SIGN_PIXELS_PER_METRE = 240;
/** How far the face floats off the board, in metres. */
const FACE_GAP = 0.004;
/** The board swells by `growth` when the count changes and settles over `seconds`. */
const BUMP = { growth: 0.1, seconds: 0.22 } as const;

const SIGN_STYLE = {
    rim: "#7c4a26",
    paperTop: "#fdf3d8",
    paperBottom: "#f1dfb4",
    ink: "#4a2c17",
    inkFull: "#c2331f",
    leaf: "#8fae5a",
    wave: "#58b4e6",
    waveLight: "#a9defa",
} as const;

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
    ctx.fillStyle = SIGN_STYLE.leaf;
    ctx.strokeStyle = SIGN_STYLE.leaf;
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
        [SIGN_STYLE.wave, 0, 0.085],
        [SIGN_STYLE.waveLight, -0.04, 0.035],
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

/**
 * The sign's painted face: a cream panel on the board with sprigs, the resource and "12/100",
 * and a wave under the fish.
 */
function drawSign(
    canvas: HTMLCanvasElement,
    resource: ResourceId,
    count: number,
    capacity: number,
): void {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { width: w, height: h } = canvas;
    ctx.fillStyle = STOCK_SIGN_COLORS.wood;
    ctx.fillRect(0, 0, w, h);

    const inset = h * 0.09;
    const paper = ctx.createLinearGradient(0, inset, 0, h - inset);
    paper.addColorStop(0, SIGN_STYLE.paperTop);
    paper.addColorStop(1, SIGN_STYLE.paperBottom);
    ctx.beginPath();
    ctx.roundRect(inset, inset, w - inset * 2, h - inset * 2, h * 0.2);
    ctx.fillStyle = paper;
    ctx.fill();
    ctx.lineWidth = h * 0.05;
    ctx.strokeStyle = SIGN_STYLE.rim;
    ctx.stroke();

    const middle = h * 0.46;
    drawSprig(ctx, w * 0.075, h * 0.68, h * 0.34, -1);
    drawSprig(ctx, w * 0.925, h * 0.68, h * 0.34, 1);
    if (resource === "fish") drawWave(ctx, w / 2, h * 0.83, w * 0.16);

    // The icon and the count, centred together.
    const text = `${count}/${capacity}`;
    const icon = h * 0.5;
    const gap = h * 0.06;
    let size = h * 0.5;
    ctx.font = `900 ${size}px ${CANVAS_FONT}`;
    const room = w * 0.8 - icon - gap;
    const fit = room / ctx.measureText(text).width;
    if (fit < 1) {
        size *= fit;
        ctx.font = `900 ${size}px ${CANVAS_FONT}`;
    }
    const textWidth = ctx.measureText(text).width;
    const left = (w - icon - gap - textWidth) / 2;
    drawResourceIcon(ctx, resource, left + icon / 2, middle, icon);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = count >= capacity ? SIGN_STYLE.inkFull : SIGN_STYLE.ink;
    ctx.fillText(text, left + icon + gap, middle + size * 0.04);
}

interface StockSignProps {
    readonly resource: ResourceId;
    /** Polled every frame: units in the store. */
    readonly count: () => number;
    /** Most units the store keeps. */
    readonly capacity: number;
    readonly shape: StockSignShape;
}

/**
 * A store's wooden stock sign, centred on its parent group's origin and facing +z: the board
 * and its painted face with the resource and "12/100", in red once the store is full. Repainted
 * only when the count or the limit changes; every change of the count bumps the board.
 */
export function StockSign({ resource, count, capacity, shape }: StockSignProps) {
    const { width, height, depth } = shape;
    const sign = useMemo(() => {
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(width * SIGN_PIXELS_PER_METRE);
        canvas.height = Math.round(height * SIGN_PIXELS_PER_METRE);
        const texture = new CanvasTexture(canvas);
        texture.colorSpace = SRGBColorSpace;
        texture.anisotropy = 4;
        return {
            canvas,
            texture,
            // A little smaller than the board, so its rounded corners stay bare wood.
            face: new PlaneGeometry(width - 0.06, height - 0.06),
            board: createStockSignBoardGeometry(shape),
            wood: new MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.9,
                flatShading: true,
            }),
        };
    }, [shape, width, height]);
    useEffect(
        () => () => {
            sign.texture.dispose();
            sign.face.dispose();
            sign.board.dispose();
            sign.wood.dispose();
        },
        [sign],
    );
    const group = useRef<Group>(null);
    const face = useRef<MeshStandardMaterial>(null);
    const shown = useRef({ count: -1, capacity: -1, bump: 0 });
    useFrame((_, delta) => {
        const value = count();
        const last = shown.current;
        const map = face.current?.map;
        if (map && (value !== last.count || capacity !== last.capacity)) {
            // Not on the first paint, only when the count moves.
            if (last.count >= 0 && value !== last.count) last.bump = 1;
            last.count = value;
            last.capacity = capacity;
            drawSign(sign.canvas, resource, value, capacity);
            map.needsUpdate = true;
        }
        if (last.bump > 0 && group.current) {
            last.bump = Math.max(0, last.bump - delta / BUMP.seconds);
            group.current.scale.setScalar(1 + BUMP.growth * last.bump);
        }
    });
    return (
        <group ref={group}>
            <mesh geometry={sign.board} material={sign.wood} castShadow receiveShadow />
            <mesh geometry={sign.face} position-z={depth / 2 + FACE_GAP} receiveShadow>
                <meshStandardMaterial ref={face} map={sign.texture} roughness={0.8} />
            </mesh>
        </group>
    );
}
