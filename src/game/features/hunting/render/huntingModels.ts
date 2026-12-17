import {
    BufferGeometry,
    Color,
    Float32BufferAttribute,
    ConeGeometry,
    CylinderGeometry,
    SphereGeometry,
} from "three";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";

export const BEAR_MODEL = { hitY: 1.03, barY: 2.02 } as const;
const FUR = "#fffae7";
const SHADE = "#decfb0";
const SKIN = "#292331";

// Rings run from rump to snout. The long neck and narrow skull keep the polar
// bear silhouette legible from the high camera, even with its head lowered.
type Section = readonly [z: number, middle: number, halfWidth: number, halfHeight: number];
function coat(sections: readonly Section[]) {
    const positions: number[] = [],
        colors: number[] = [],
        triangles: number[] = [];
    const sides = 12;
    const base = new Color(SHADE),
        top = new Color(FUR),
        c = new Color();
    for (const [z, middle, w, h] of sections) {
        for (let j = 0; j < sides; j++) {
            const a = (j * 2 * Math.PI) / sides;
            const v = positions.length / 3;
            positions.push(Math.cos(a) * w, middle + Math.sin(a) * h, z);
            c.lerpColors(base, top, Math.min(1, 0.85 + 0.72 * Math.sin(a)));
            colors.push(c.r, c.g, c.b);
            if (v < sides) continue;
            const next = j === sides - 1 ? v - j : v + 1;
            triangles.push(v - sides, next - sides, v, next - sides, next, v);
        }
    }
    const end = (sections.length - 1) * sides;
    for (let i = 1; i < sides - 1; i++) triangles.push(0, i + 1, i, end, end + i, end + i + 1);
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(positions, 3));
    g.setAttribute("color", new Float32BufferAttribute(colors, 3));
    g.setIndex(triangles);
    g.computeVertexNormals();
    return g;
}

function oval(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color = FUR,
    tilt = 0,
) {
    return placePart(new SphereGeometry(1, 9, 6).scale(w, h, d), color, x, y, z, tilt);
}
export function createBearGeometry() {
    return mergeParts([
        coat([
            [-1.03, 0.94, 0.14, 0.22],
            [-0.95, 0.91, 0.35, 0.4],
            [-0.73, 0.92, 0.49, 0.535],
            [-0.45, 0.91, 0.52, 0.54],
            [-0.12, 0.93, 0.49, 0.49],
            [0.18, 0.97, 0.458, 0.51],
            [0.39, 1, 0.42, 0.48],
            [0.58, 1.02, 0.36, 0.39],
            [0.74, 1.02, 0.25, 0.29],
        ]),
        oval(0, 0.96, -1.01, 0.1, 0.14, 0.12, SHADE),
    ]);
}

/** Articulated from the base of the neck, with small rounded ears set low on the skull. */
export function createBearHead() {
    const parts = [
        coat([
            [-0.2, 0, 0.33, 0.35],
            [0.07, 0.016, 0.35, 0.37],
            [0.26, 0.015, 0.3, 0.32],
            [0.42, 0.012, 0.28, 0.29],
            [0.56, 0.02, 0.29, 0.27],
            [0.68, -0.022, 0.245, 0.22],
            [0.78, -0.09, 0.182, 0.156],
            [0.97, -0.132, 0.137, 0.119],
        ]),
        oval(0, -0.214, 0.86, 0.134, 0.074, 0.19, SHADE),
        oval(0, -0.13, 1.002, 0.127, 0.089, 0.079, SKIN),
    ];
    for (const side of [-1, 1])
        parts.push(
            oval(0.225 * side, 0.201, 0.425, 0.093, 0.106, 0.068),
            oval(0.236 * side, 0.214, 0.467, 0.06, 0.067, 0.03, "#968071"),
            oval(0.201 * side, 0.062, 0.695, 0.036, 0.035, 0.038, SKIN),
            oval(0.18 * side, 0.122, 0.665, 0.064, 0.031, 0.069),
        );
    return mergeParts(parts);
}

/** Pivot at the shoulder or hip. The lower leg tapers into a long plantigrade paw. */
export function createBearLeg() {
    const parts = [
        oval(0, -0.15, 0, 0.22, 0.395, 0.29),
        placePart(new CylinderGeometry(0.173, 0.121, 0.49, 9), FUR, 0, -0.546, -0.045, 0.14),
        oval(0, -0.741, 0.023, 0.156, 0.108, 0.243, SHADE),
        oval(0, -0.708, 0.059, 0.16, 0.105, 0.204),
    ];
    for (const dx of [-0.084, -0.028, 0.028, 0.084])
        parts.push(
            placePart(
                new ConeGeometry(0.019, 0.066, 4),
                SKIN,
                dx,
                -0.795,
                0.245 - Math.abs(dx) * 0.31,
                Math.PI / 2,
            ),
        );
    return mergeParts(parts);
}

/** The club: a stout handle with a big knobbly head at `reach` up it (+y from the grip). */
export const CLUB_MODEL = {
    reach: 0.78,
    colors: {
        handle: "#b9773f",
        grip: "#5b3720",
        head: "#8a5530",
        knob: "#6d4024",
        band: "#ffbc37",
    },
} as const;

export function createClubGeometry(): BufferGeometry {
    const { reach, colors } = CLUB_MODEL;
    const head = new SphereGeometry(0.22, 10, 8);
    head.scale(1, 1.35, 1);
    const parts = [
        placePart(new CylinderGeometry(0.06, 0.075, 0.72, 8), colors.handle, 0, 0.3, 0),
        placePart(new CylinderGeometry(0.08, 0.08, 0.2, 8), colors.grip, 0, 0, 0),
        placePart(new CylinderGeometry(0.1, 0.1, 0.07, 8), colors.band, 0, 0.6, 0),
        placePart(head, colors.head, 0, reach, 0),
    ];
    // Knobs round the head, so it reads as a club and not a ball on a stick.
    for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const y = reach + (i % 2 === 0 ? 0.1 : -0.08);
        parts.push(
            placePart(
                new SphereGeometry(0.065, 6, 4),
                colors.knob,
                Math.cos(angle) * 0.21,
                y,
                Math.sin(angle) * 0.21,
            ),
        );
    }
    return mergeParts(parts);
}
