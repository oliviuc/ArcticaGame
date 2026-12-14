import { BufferGeometry, Color, Float32BufferAttribute } from "three";

/** A small four-pointed glint with a white centre. */
export function createGlint(): BufferGeometry {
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
