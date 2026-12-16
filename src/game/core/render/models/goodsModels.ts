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
    SphereGeometry,
    TorusGeometry,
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
    slab: { length: 0.78, width: 0.54, thickness: 0.2, corner: 0.2, bevel: 0.05 },
    meat: { flesh: "#e24d4a", marbling: "#ff9a8c", fat: "#ffe2d2", bone: "#fff7ea" },
    steak: { seared: "#7c331a", crust: "#a8472a", marks: "#2e1208", fat: "#c8692f" },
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
        radius: 0.21,
        height: 0.34,
        tin: "#cfd6dd",
        rim: "#eef2f5",
        label: "#2a7fd8",
        stripe: "#ffd23f",
        fish: "#ff7a2a",
    },
} as const;

/**
 * The slab's outline: a rounded oblong with one corner rounder, as cut. `side` -1 mirrors it,
 * for a flat patch laid face up (turned the other way about x than the extruded slab).
 */
function slabShape(length: number, width: number, corner: number, side = 1): Shape {
    const x = length / 2;
    const z = (width / 2) * side;
    const c = corner * side;
    const shape = new Shape();
    shape.moveTo(-x + corner, -z);
    shape.lineTo(x - corner, -z);
    shape.quadraticCurveTo(x, -z, x, -z + c);
    shape.lineTo(x, z - c);
    shape.quadraticCurveTo(x, z, x - corner * 1.6, z);
    shape.lineTo(-x + corner, z);
    shape.quadraticCurveTo(-x, z, -x, z - c);
    shape.lineTo(-x, -z + c);
    shape.quadraticCurveTo(-x, -z, -x + corner, -z);
    return shape;
}

/** The slab itself, lying flat (bottom at y = 0), painted `color`. */
function slab(color: string): BufferGeometry {
    const { length, width, thickness, corner, bevel } = GOODS_MODELS.slab;
    const geometry = new ExtrudeGeometry(slabShape(length, width, corner), {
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
    const { length, width, thickness, corner } = GOODS_MODELS.slab;
    const shape = slabShape(length - shrink, width - shrink, corner - shrink / 2, -1);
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
    const parts = [slab(fat), slabTop(flesh, 0.09, 0.004)];
    for (const [x, z, r] of [
        [-0.18, -0.08, 0.05],
        [0.06, 0.1, 0.04],
        [0.2, -0.06, 0.035],
        [-0.05, -0.12, 0.03],
    ] as const) {
        parts.push(fleck(marbling, x, z, r, 0.008));
    }
    parts.push(fleck(bone, -0.2, 0.09, 0.075, 0.01), fleck(flesh, -0.2, 0.09, 0.035, 0.012));
    return mergeParts(parts);
}

/** Grilled: a seared crust inside the browned fat, dark grill marks across it on the slant. */
function createSteakGeometry(): BufferGeometry {
    const { seared, crust, marks, fat } = GOODS_MODELS.steak;
    const parts = [slab(fat), slabTop(crust, 0.07, 0.004), slabTop(seared, 0.17, 0.008)];
    const { thickness } = GOODS_MODELS.slab;
    for (const offset of [-0.2, -0.07, 0.06, 0.19]) {
        const mark = new PlaneGeometry(0.05, 0.46).rotateX(-Math.PI / 2).rotateY(0.55);
        parts.push(placePart(mark, marks, offset, thickness + 0.012, 0));
    }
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

function createCanGeometry(): BufferGeometry {
    const { radius, height, tin, rim, label, stripe, fish } = GOODS_MODELS.can;
    const sides = 12;
    /** An open band round the can, `grow` times its radius. */
    const band = (grow: number, tall: number) =>
        new CylinderGeometry(radius * grow, radius * grow, tall, sides, 1, true);
    const parts = [
        placePart(new CylinderGeometry(radius, radius, height, sides), tin, 0, height / 2, 0),
        // The label round the middle, a stripe round it, and a little orange fish on the front.
        placePart(band(1.02, height * 0.66), label, 0, height / 2, 0),
        placePart(band(1.03, height * 0.1), stripe, 0, height * 0.36, 0),
        placePart(new SphereGeometry(0.07, 6, 4), fish, 0, height * 0.56, radius * 0.97),
        // The rolled rims, the lid and its ring pull.
        placePart(band(1.04, 0.04), rim, 0, height - 0.02, 0),
        placePart(band(1.04, 0.04), rim, 0, 0.02, 0),
        placePart(
            new CircleGeometry(radius * 0.94, sides),
            rim,
            0,
            height + 0.004,
            0,
            -Math.PI / 2,
        ),
        placePart(new TorusGeometry(0.06, 0.016, 3, 8), tin, 0.06, height + 0.016, 0, Math.PI / 2),
    ];
    // Lie the can on its side, like the fish and the log, so cans stack in rows.
    const geometry = mergeParts(parts);
    geometry.translate(0, -height / 2, 0);
    geometry.rotateZ(Math.PI / 2);
    geometry.translate(0, radius, 0);
    return geometry;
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
export const getIngotMesh = built(createIngotGeometry, 0.35, 0.55);
export const getCanMesh = built(createCanGeometry, 0.38, 0.35);
