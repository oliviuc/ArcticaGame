import { BufferGeometry, Color, Float32BufferAttribute, RingGeometry } from "three";

/** Warm pool of light fading into the snow, with a thin bright rim. */
export function createLogHalo(): BufferGeometry {
    const sides = 32;
    const colors = [
        ["#ffb535", 0.52],
        ["#ff9c22", 0.35],
        ["#fff5a0", 0.95],
        ["#ffad21", 0.85],
        ["#ffb732", 0.18],
        ["#ffbd3a", 0],
    ] as const;
    const radii = [0, 0.63, 0.68, 0.74, 0.8, 1];
    const ring = new RingGeometry(0, 1, sides, colors.length - 1);
    const position = ring.getAttribute("position");
    const tint: number[] = [];
    colors.forEach(([hex, alpha], row) => {
        const color = new Color(hex);
        for (let i = 0; i <= sides; i++) {
            const r = radii[row] ?? 1;
            const angle = (i * Math.PI * 2) / sides;
            position.setXY(row * (sides + 1) + i, r * Math.cos(angle), r * Math.sin(angle));
            tint.push(color.r, color.g, color.b, alpha);
        }
    });
    ring.setAttribute("color", new Float32BufferAttribute(tint, 4));
    return ring.rotateX(-Math.PI / 2);
}
