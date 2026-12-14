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

/** A small four-pointed glint with a white centre. */
export function createLogGlint(): BufferGeometry {
    const positions = [0, 0, 0];
    const tint = [1, 1, 1];
    const indices: number[] = [];
    const gold = new Color("#ffb414");
    for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4;
        const r = i % 2 ? 0.25 : 1;
        positions.push(Math.cos(angle) * r * 0.73, Math.sin(angle) * r, 0);
        tint.push(gold.r, gold.g, gold.b);
        indices.push(0, i + 1, ((i + 1) % 8) + 1);
    }
    const glint = new BufferGeometry();
    glint.setAttribute("position", new Float32BufferAttribute(positions, 3));
    glint.setAttribute("color", new Float32BufferAttribute(tint, 3));
    glint.setIndex(indices);
    return glint;
}
