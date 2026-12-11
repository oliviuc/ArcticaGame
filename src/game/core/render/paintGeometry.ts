import {
    BufferAttribute,
    Color,
    Euler,
    Matrix4,
    Quaternion,
    Vector3,
    type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const scratch = {
    color: new Color(),
    matrix: new Matrix4(),
    position: new Vector3(),
    quaternion: new Quaternion(),
    euler: new Euler(),
    scale: new Vector3(1, 1, 1),
};

/**
 * Gives every vertex of `geometry` one colour, for flat-coloured parts merged into a single mesh
 * drawn with `vertexColors`. Returns the same geometry.
 */
export function paintGeometry<T extends BufferGeometry>(geometry: T, color: string): T {
    const { r, g, b } = scratch.color.set(color);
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

/**
 * Moves a part of a procedural building into place (turned around z, then y, then x: three's
 * XYZ Euler order) and paints it, ready for `mergeParts`.
 */
export function placePart(
    part: BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    rotX = 0,
    rotY = 0,
    rotZ = 0,
): BufferGeometry {
    const { matrix, position, quaternion, euler, scale } = scratch;
    quaternion.setFromEuler(euler.set(rotX, rotY, rotZ));
    part.applyMatrix4(matrix.compose(position.set(x, y, z), quaternion, scale));
    // Merged parts must agree on attributes; flat shading needs no UVs.
    part.deleteAttribute("uv");
    return paintGeometry(part, color);
}

/** Merges placed parts into one geometry (one draw call) and disposes of the parts. */
export function mergeParts(parts: readonly BufferGeometry[]): BufferGeometry {
    const merged = mergeGeometries(parts.map((part) => (part.index ? part.toNonIndexed() : part)));
    for (const part of parts) part.dispose();
    if (!merged) throw new Error("Building parts could not be merged");
    return merged;
}
