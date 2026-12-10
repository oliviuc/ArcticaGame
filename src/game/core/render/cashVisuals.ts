import {
    BoxGeometry,
    BufferAttribute,
    Color,
    MeshStandardMaterial,
    type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * The game's one currency look: a bundle of green paper money with a cream band. Used by the
 * 3D cash piles and flying bills, and (same colours) by the DOM `CashIcon`. Never coins.
 */
export const CASH_COLORS = {
    paper: "#6cc15b",
    /** Printed panel on the top bill. */
    print: "#4f9d47",
    band: "#f6efcf",
    /** Text and outlines on the icon. */
    ink: "#2f6f33",
} as const;

/** Size of one bundle in metres (oversized like every carried item, so it reads from afar). */
export const CASH_BUNDLE = { width: 0.7, height: 0.13, depth: 0.34 } as const;

function coloredBox(
    width: number,
    height: number,
    depth: number,
    y: number,
    color: string,
): BufferGeometry {
    const box = new BoxGeometry(width, height, depth).translate(0, y, 0);
    const { r, g, b } = new Color(color);
    const count = box.getAttribute("position").count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
    box.setAttribute("color", new BufferAttribute(colors, 3));
    return box;
}

function buildBundleGeometry(): BufferGeometry {
    const { width, height, depth } = CASH_BUNDLE;
    const parts = [
        coloredBox(width, height, depth, height / 2, CASH_COLORS.paper),
        coloredBox(width * 0.78, 0.004, depth * 0.66, height + 0.002, CASH_COLORS.print),
        coloredBox(
            width * 0.2,
            height + 0.012,
            depth + 0.012,
            (height + 0.012) / 2,
            CASH_COLORS.band,
        ),
    ];
    const merged = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    if (!merged) throw new Error("cash bundle parts have mismatched attributes");
    return merged;
}

export interface CashBundleMesh {
    readonly geometry: BufferGeometry;
    readonly material: MeshStandardMaterial;
}

let bundle: CashBundleMesh | null = null;

/**
 * Geometry and material for one bundle (origin bottom centre, long side along x). Built once
 * and shared by every cash renderer for the life of the page, like the loaded models.
 */
export function getCashBundle(): CashBundleMesh {
    bundle ??= {
        geometry: buildBundleGeometry(),
        material: new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    };
    return bundle;
}
