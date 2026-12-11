import { BufferAttribute, Color, type BufferGeometry } from "three";

const scratch = new Color();

/**
 * Gives every vertex of `geometry` one colour, for flat-coloured parts merged into a single mesh
 * drawn with `vertexColors`. Returns the same geometry.
 */
export function paintGeometry<T extends BufferGeometry>(geometry: T, color: string): T {
    const { r, g, b } = scratch.set(color);
    const count = geometry.getAttribute("position").count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
        colors[i * 3] = r;
        colors[i * 3 + 1] = g;
        colors[i * 3 + 2] = b;
    }
    geometry.setAttribute("color", new BufferAttribute(colors, 3));
    return geometry;
}
