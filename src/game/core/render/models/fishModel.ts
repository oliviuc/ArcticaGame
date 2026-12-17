import {
    BufferGeometry,
    CircleGeometry,
    Color,
    Float32BufferAttribute,
    Matrix4,
    MeshStandardMaterial,
    Vector3,
} from "three";
import type { PropMesh } from "./models";
import { mergeParts, placePart } from "./paintGeometry";

/** Tail to nose. The deep shoulders taper to a narrow wrist so the fork reads from above. */
const PROFILE = [
    [-0.38, 0.059, 0.045],
    [-0.22, 0.16, 0.095],
    [-0.03, 0.204, 0.146],
    [0.21, 0.225, 0.16],
    [0.42, 0.195, 0.145],
    [0.57, 0.122, 0.105],
    [0.65, 0.055, 0.047],
] as const;
// Arctic char in breeding colour, dark olive back to copper belly.
const FLANK = [
    "#21404c",
    "#497781",
    "#e18b63",
    "#ffb677",
    "#fff4d9",
    "#ffb677",
    "#e18b63",
    "#497781",
];
export const FISH_THICKNESS = 0.32;

function body() {
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const sides = FLANK.length;
    for (const [x, h, w] of PROFILE) {
        for (const [i, hex] of FLANK.entries()) {
            const angle = (i * Math.PI * 2) / sides;
            const v = positions.length / 3;
            positions.push(x, h * Math.cos(angle), w * Math.sin(angle));
            const color = new Color(hex);
            colors.push(color.r, color.g, color.b);
            if (v < sides) continue;
            const next = i + 1 === sides ? v - i : v + 1;
            indices.push(v - sides, next - sides, v, next - sides, next, v);
        }
    }
    const nose = (PROFILE.length - 1) * sides;
    for (let i = 1; i < sides - 1; i++) indices.push(0, i + 1, i, nose, nose + i, nose + i + 1);
    const mesh = new BufferGeometry();
    mesh.setAttribute("position", new Float32BufferAttribute(positions, 3));
    mesh.setAttribute("color", new Float32BufferAttribute(colors, 3));
    mesh.setIndex(indices);
    mesh.computeVertexNormals();
    return mesh;
}

/** Each triangular fin has a raised central rib and two differently lit faces. */
function fin(points: number[], color: string, x = 0, y = 0, z = 0) {
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(points, 3));
    // Mirrored fins have the opposite winding.
    const index = [0, 1, 2, 0, 2, 3, 0, 3, 1, 1, 3, 2];
    const [a, b, c, d] = [0, 3, 6, 9].map((i) => new Vector3().fromArray(points, i));
    if (a && b && c && d && b.sub(a).cross(c.sub(a)).dot(d.sub(a)) > 0) index.reverse();
    geo.setIndex(index);
    const faces = geo.toNonIndexed();
    faces.computeVertexNormals();
    return placePart(faces, color, x, y, z);
}

function createFishGeometry() {
    const parts: BufferGeometry[] = [body()];
    for (const side of [-1, 1]) {
        // Split tail with pale tips.
        parts.push(
            fin(
                [
                    -0.28,
                    0,
                    0,
                    -0.68,
                    side * 0.255,
                    0,
                    -0.575,
                    0,
                    side * 0.058,
                    -0.575,
                    0,
                    -side * 0.058,
                ],
                "#924f41",
            ),
        );
        parts.push(
            fin(
                [
                    -0.48,
                    side * 0.12,
                    0,
                    -0.68,
                    side * 0.255,
                    0,
                    -0.63,
                    side * 0.127,
                    side * 0.022,
                    -0.63,
                    side * 0.127,
                    -side * 0.022,
                ],
                "#dc9268",
            ),
        );
        const disc = (x: number, y: number, z: number, radius: number, color: string, n = 10) =>
            parts.push(
                placePart(
                    new CircleGeometry(radius, n),
                    color,
                    x,
                    y,
                    z * side,
                    0,
                    side > 0 ? 0 : Math.PI,
                ),
            );
        disc(0.415, 0.053, 0.163, 0.052, "#efc573");
        disc(0.428, 0.056, 0.167, 0.036, "#101c29");
        disc(0.434, 0.068, 0.171, 0.011, "#ffffff", 6);
        disc(-0.104, 0.064, 0.132, 0.019, "#ffcf9b", 6);
        disc(0.014, 0.114, 0.134, 0.016, "#ffcf9b", 5);
        disc(-0.216, 0.007, 0.105, 0.016, "#ffcf9b", 5);
        parts.push(
            fin(
                [0.24, -0.035, 0, 0.014, -0.069, 0, 0.026, -0.194, 0, 0.14, -0.088, side * 0.044],
                "#cf704d",
                0,
                0,
                side * 0.148,
            ),
        );
    }
    parts.push(
        fin([-0.15, 0.17, 0, 0.012, 0.315, 0, 0.185, 0.19, 0.052, 0.185, 0.19, -0.052], "#435967"),
    );
    parts.push(
        fin(
            [-0.04, -0.185, 0, -0.175, -0.29, 0, -0.17, -0.109, 0.04, -0.17, -0.109, -0.04],
            "#cc6643",
        ),
    );
    // Lay the fish on its side. Stacks rotate about world Y, flights tip up to face the camera.
    return mergeParts(parts).rotateX(-Math.PI / 2);
}

let fish: PropMesh | null = null;

export function getFishMesh(): PropMesh {
    fish ??= {
        geometry: createFishGeometry(),
        material: new MeshStandardMaterial({ vertexColors: true, roughness: 0.44 }),
        matrix: new Matrix4(),
    };
    return fish;
}
