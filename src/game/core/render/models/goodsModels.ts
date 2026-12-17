import {
    BoxGeometry,
    CircleGeometry,
    CylinderGeometry,
    ExtrudeGeometry,
    Matrix4,
    MeshStandardMaterial,
    PlaneGeometry,
    Shape,
    ShapeGeometry,
    RingGeometry,
    type BufferGeometry,
} from "three";
import type { PropMesh } from "./models";
import { mergeParts, placePart } from "./paintGeometry";

/**
 * The goods of the hunt, the grill, the mine and the cannery, built in code in the chunky,
 * oversized style of the fish and the log (no pack in use has them), then blown up by `scale`:
 * big, juicy goods are half the fun. Each lies flat with its origin at the bottom centre, its
 * long side along x, so it stacks and rides on a back like the others. They are drawn by the
 * hundred (bags, piles, shelves) and twice (their shadow), so each stays at a few hundred
 * triangles: one bevelled slab or can with flat details laid on it.
 */
export const GOODS_MODELS = {
    scale: 1.3,
    /** A thick slab of meat with a rim of fat: raw it is pink, grilled it is seared brown. */
    slab: { length: 0.78, width: 0.54, thickness: 0.2, bevel: 0.05 },
    meat: { flesh: "#f23945", marbling: "#ffaf95", fat: "#ffe2d2", bone: "#fff7ea" },
    steak: { seared: "#ed6723", crust: "#a23218", marks: "#622019", fat: "#ffb259" },
    /** A bar of smelted metal, narrower on top, like an ingot. */
    ingot: {
        bottom: [0.7, 0.34],
        top: [0.54, 0.22],
        height: 0.2,
        body: "#9fb0c0",
        face: "#e3ecf4",
        shine: "#ffffff",
    },
    /** A tin of fish: a short, fat can with a bright label round it. */
    can: {
        radius: 0.238,
        height: 0.365,
        tin: "#8cb6ca",
        rim: "#f3fcff",
        label: "#008fcb",
        stripe: "#ffd23f",
        fish: "#ff7b1c",
    },
} as const;

/** An asymmetric cut with a round eye and a little tail. */
function slabShape(length: number, width: number, side = 1): Shape {
    const z = width * side;
    return new Shape()
        .moveTo(-0.49 * length, 0.06 * z)
        .bezierCurveTo(
            -0.44 * length,
            -0.2 * z,
            -0.22 * length,
            -0.13 * z,
            -0.09 * length,
            -0.35 * z,
        )
        .bezierCurveTo(0.12 * length, -0.67 * z, 0.51 * length, -0.45 * z, 0.51 * length, -0.08 * z)
        .bezierCurveTo(0.51 * length, 0.32 * z, 0.25 * length, 0.5 * z, -0.09 * length, 0.5 * z)
        .bezierCurveTo(-0.42 * length, 0.5 * z, -0.55 * length, 0.32 * z, -0.49 * length, 0.06 * z)
        .closePath();
}

/** The slab itself, lying flat (bottom at y = 0), painted `color`. */
function slab(color: string): BufferGeometry {
    const { length, width, thickness, bevel } = GOODS_MODELS.slab;
    const geometry = new ExtrudeGeometry(slabShape(length, width), {
        depth: thickness - bevel * 2,
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 1,
        curveSegments: 3,
    });
    // Extruded along +z: stand it up so its faces look up and down.
    geometry.rotateX(Math.PI / 2);
    geometry.translate(0, thickness - bevel, 0);
    return placePart(geometry, color, 0, 0, 0);
}

/** A flat patch of the slab's outline, `shrink` smaller, lying `lift` over its top face. */
function slabTop(color: string, shrink: number, lift: number): BufferGeometry {
    const { length, width, thickness } = GOODS_MODELS.slab;
    const shape = slabShape(length - shrink, width - shrink, -1);
    return placePart(new ShapeGeometry(shape, 3), color, 0, thickness + lift, 0, -Math.PI / 2);
}

/** A flat round fleck on the slab's top face. */
function fleck(color: string, x: number, z: number, radius: number, lift: number) {
    const { thickness } = GOODS_MODELS.slab;
    return placePart(new CircleGeometry(radius, 6), color, x, thickness + lift, z, -Math.PI / 2);
}

/** Raw: pink flesh inside a rim of fat, flecked with marbling, the round marrow bone in it. */
function createMeatGeometry(): BufferGeometry {
    const { flesh, marbling, fat, bone } = GOODS_MODELS.meat;
    const parts = [slab(marbling), slabTop(fat, 0, 0.002), slabTop(flesh, 0.07, 0.005)];
    for (const [x, z, r] of [
        [-0.13, -0.037, 0.042],
        [0.06, 0.1, 0.04],
        [0.2, -0.06, 0.035],
        [0.085, -0.12, 0.035],
    ] as const) {
        parts.push(fleck(marbling, x, z, r, 0.008));
    }
    parts.push(fleck(bone, -0.2, 0.09, 0.075, 0.01), fleck(flesh, -0.2, 0.09, 0.035, 0.012));
    return mergeParts(parts);
}

/** Caramelised edge, dark sear, herb butter and two tiny chive leaves. */
function createSteakGeometry(): BufferGeometry {
    const { seared, crust, marks, fat } = GOODS_MODELS.steak;
    const parts = [slab(crust), slabTop(fat, 0, 0.003), slabTop(seared, 0.066, 0.007)];
    const y = GOODS_MODELS.slab.thickness;
    for (const [x, z, len] of [
        [-0.22, 0.077, 0.19],
        [-0.073, 0.043, 0.305],
        [0.08, -0.01, 0.33],
        [0.216, -0.045, 0.255],
    ] as const) {
        const mark = new PlaneGeometry(0.051, len).rotateX(-Math.PI / 2).rotateY(-0.54);
        parts.push(placePart(mark, marks, x, y + 0.012, z));
    }
    parts.push(
        placePart(
            new BoxGeometry(0.154, 0.031, 0.136),
            "#fff095",
            0.123,
            y + 0.028,
            -0.055,
            0,
            0.48,
        ),
        placePart(
            new CircleGeometry(0.05, 5).scale(1.65, 0.72, 1),
            "#3a951b",
            0.19,
            y + 0.047,
            0.041,
            -Math.PI / 2,
            0,
            0.65,
        ),
        placePart(
            new CircleGeometry(0.049, 5).scale(1.47, 0.69, 1),
            "#9add2d",
            0.102,
            y + 0.049,
            0.045,
            -Math.PI / 2,
            0,
            -0.43,
        ),
    );
    return mergeParts(parts);
}

function createIngotGeometry(): BufferGeometry {
    const { bottom, top, height, body, face, shine } = GOODS_MODELS.ingot;
    // A box whose top face is pulled in: the ingot's trapezoid.
    const bar = new BoxGeometry(bottom[0], height, bottom[1]);
    const positions = bar.getAttribute("position");
    for (let i = 0; i < positions.count; i++) {
        if (positions.getY(i) <= 0) continue;
        positions.setX(i, Math.sign(positions.getX(i)) * (top[0] / 2));
        positions.setZ(i, Math.sign(positions.getZ(i)) * (top[1] / 2));
    }
    bar.computeVertexNormals();
    const parts = [placePart(bar, body, 0, height / 2, 0)];
    parts.push(
        placePart(new BoxGeometry(top[0] * 0.92, 0.008, top[1] * 0.85), face, 0, height + 0.002, 0),
        placePart(new BoxGeometry(top[0] * 0.6, 0.006, 0.035), shine, -0.03, height + 0.008, -0.04),
    );
    return mergeParts(parts);
}

/** Upright enamel tins. A salmon badge on both lid and front keeps the product
 * readable from the high follow camera even when stacked several rows deep. */
function createCanGeometry(): BufferGeometry {
    const { radius: r, height: h, tin, rim, label, stripe, fish } = GOODS_MODELS.can;
    const sides = 12;
    const band = (color: string, y: number, height: number, radius: number = r) =>
        placePart(new CylinderGeometry(radius, radius, height, sides, 1, true), color, 0, y, 0);
    const parts = [
        band(label, h / 2, h),
        band(rim, 0.02, 0.04, r * 1.045),
        band(rim, h - 0.02, 0.04, r * 1.045),
        band(stripe, 0.063, 0.04, r * 1.01),
        band("#62ebff", h - 0.058, 0.032, r * 1.01),
        placePart(new RingGeometry(0.198, r * 1.045, sides), rim, 0, h, 0, -Math.PI / 2),
        placePart(new CircleGeometry(0.204, sides), tin, 0, h - 0.005, 0, -Math.PI / 2),
        placePart(new CircleGeometry(0.178, sides), label, 0, h, 0, -Math.PI / 2),
        placePart(new CircleGeometry(r, sides), tin, 0, 0, 0, Math.PI / 2),
    ];
    const salmon = new Shape()
        .moveTo(-0.132, 0.068)
        .lineTo(-0.065, 0.025)
        .quadraticCurveTo(0.043, 0.125, 0.147, 0)
        .quadraticCurveTo(0.043, -0.122, -0.065, -0.025)
        .lineTo(-0.132, -0.068)
        .closePath();
    for (const top of [true, false]) {
        const logo = new ShapeGeometry(salmon, 4);
        if (!top) {
            const pos = logo.getAttribute("position");
            for (let i = 0; i < pos.count; i++) pos.setZ(i, -(pos.getX(i) ** 2) * 1.65);
        }
        parts.push(
            placePart(
                logo,
                top ? fish : stripe,
                0,
                top ? h + 0.006 : h * 0.54,
                top ? 0 : r + 0.012,
                top ? -Math.PI / 2 : 0,
            ),
            placePart(
                new CircleGeometry(0.017, 5),
                "#112f53",
                0.081,
                top ? h + 0.01 : h * 0.54 + 0.013,
                top ? -0.013 : r + 0.008,
                top ? -Math.PI / 2 : 0,
            ),
        );
    }
    return mergeParts(parts);
}

function built(create: () => BufferGeometry, roughness: number, metalness = 0): () => PropMesh {
    let mesh: PropMesh | null = null;
    return () => {
        mesh ??= {
            geometry: create().scale(GOODS_MODELS.scale, GOODS_MODELS.scale, GOODS_MODELS.scale),
            material: new MeshStandardMaterial({ vertexColors: true, roughness, metalness }),
            matrix: new Matrix4(),
        };
        return mesh;
    };
}

/** Geometry and material of one unit of each good, built once on first use. */
export const getMeatMesh = built(createMeatGeometry, 0.62);
export const getSteakMesh = built(createSteakGeometry, 0.7);
export const getIngotMesh = built(createIngotGeometry, 0.35, 0.18);
export const getCanMesh = built(createCanGeometry, 0.44, 0.05);
