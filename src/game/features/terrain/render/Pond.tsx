"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
    BufferAttribute,
    BufferGeometry,
    Color,
    CylinderGeometry,
    Matrix4,
    Object3D,
    PlaneGeometry,
    type InstancedMesh,
} from "three";
import { MAP } from "@/game/content/map";
import { createConvexPolygon, signedDistance } from "@/game/core/math/convexPolygon";
import { getPropMesh, useProps } from "@/game/core/render/models";
import {
    POND_COLORS,
    POND_FISH,
    POND_FLOES,
    POND_SHORE,
    POND_WALL_BOTTOM_Y,
    type ShorePoint,
} from "./pondVisuals";

/** Index buffer for a closed strip of quads between ring A (0..n-1) and ring B (n..2n-1). */
function stripIndices(n: number, flip: boolean): number[] {
    const indices: number[] = [];
    for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const quad = [i, n + i, j, n + i, n + j, j];
        if (flip) quad.reverse();
        indices.push(...quad);
    }
    return indices;
}

/** True when the shore is listed clockwise as seen from above (x right, z down the screen). */
function isClockwiseOnScreen(shore: readonly ShorePoint[]): boolean {
    let area = 0;
    shore.forEach((a, i) => {
        const b = shore[(i + 1) % shore.length] ?? a;
        area += a.x * b.z - b.x * a.z;
    });
    return area > 0;
}

/** The ice wall between the snow and the water, facing the water. */
function createWall(shore: readonly ShorePoint[]): BufferGeometry {
    const n = shore.length;
    const positions = new Float32Array(n * 6);
    const colors = new Float32Array(n * 6);
    const top = new Color(POND_COLORS.wallTop);
    const bottom = new Color(POND_COLORS.wallBottom);
    shore.forEach((p, i) => {
        positions.set([p.x, 0.005, p.z], i * 3);
        positions.set([p.x, POND_WALL_BOTTOM_Y, p.z], (n + i) * 3);
        colors.set([top.r, top.g, top.b], i * 3);
        colors.set([bottom.r, bottom.g, bottom.b], (n + i) * 3);
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute("color", new BufferAttribute(colors, 3));
    geometry.setIndex(stripIndices(n, !isClockwiseOnScreen(shore)));
    geometry.computeVertexNormals();
    return geometry;
}

/**
 * A flat band following the shore, between `from` and `to` metres from the water's edge
 * (positive is away from the water), at height `y`.
 */
function createBand(shore: readonly ShorePoint[], from: number, to: number, y: number) {
    const n = shore.length;
    const positions = new Float32Array(n * 6);
    const normals = new Float32Array(n * 6);
    shore.forEach((p, i) => {
        positions.set([p.x + p.nx * from, y, p.z + p.nz * from], i * 3);
        positions.set([p.x + p.nx * to, y, p.z + p.nz * to], (n + i) * 3);
        normals.set([0, 1, 0], i * 3);
        normals.set([0, 1, 0], (n + i) * 3);
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new BufferAttribute(normals, 3));
    geometry.setIndex(stripIndices(n, isClockwiseOnScreen(shore)));
    return geometry;
}

/**
 * One plane under the snow, seen only through the pond's hole in the ground. Vertex colours
 * fade from shallow at the shore to deep in the middle.
 */
function createWater(): BufferGeometry {
    const polygon = createConvexPolygon(MAP.pond.shore);
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of MAP.pond.shore) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minZ = Math.min(minZ, p.z);
        maxZ = Math.max(maxZ, p.z);
    }
    const width = maxX - minX + 2;
    const depth = maxZ - minZ + 2;
    const geometry = new PlaneGeometry(width, depth, Math.ceil(width * 2), Math.ceil(depth * 2));
    geometry.rotateX(-Math.PI / 2);
    geometry.translate((minX + maxX) / 2, MAP.pond.waterY, (minZ + maxZ) / 2);
    const position = geometry.getAttribute("position");
    const colors = new Float32Array(position.count * 3);
    const shallow = new Color(POND_COLORS.shallow);
    const deep = new Color(POND_COLORS.deep);
    const color = new Color();
    for (let i = 0; i < position.count; i++) {
        const inside = -signedDistance(polygon, position.getX(i), position.getZ(i));
        const t = Math.min(Math.max(inside / POND_COLORS.shallowWidth, 0), 1);
        color.lerpColors(shallow, deep, t * t * (3 - 2 * t));
        colors.set([color.r, color.g, color.b], i * 3);
    }
    geometry.setAttribute("color", new BufferAttribute(colors, 3));
    return geometry;
}

function Floes() {
    const mesh = useRef<InstancedMesh>(null);
    const geometry = useMemo(() => new CylinderGeometry(1, 0.85, 0.32, 6), []);
    useEffect(() => () => geometry.dispose(), [geometry]);
    useLayoutEffect(() => {
        const m = mesh.current;
        if (!m) return;
        const dummy = new Object3D();
        POND_FLOES.forEach((floe, i) => {
            dummy.position.set(floe.x, MAP.pond.waterY + 0.08, floe.z);
            dummy.rotation.set(0, floe.rotation, 0);
            dummy.scale.set(floe.radius, 1, floe.radius * 0.8);
            dummy.updateMatrix();
            m.setMatrixAt(i, dummy.matrix);
        });
        m.instanceMatrix.needsUpdate = true;
        m.computeBoundingSphere();
    }, []);
    return (
        <instancedMesh
            ref={mesh}
            args={[geometry, undefined, POND_FLOES.length]}
            castShadow
            receiveShadow
        >
            <meshStandardMaterial color={POND_COLORS.floe} roughness={0.5} flatShading />
        </instancedMesh>
    );
}

const fishScratch = {
    dummy: new Object3D(),
    matrix: new Matrix4(),
    /** Lays the fish model on its side and flattens it into a shadow. */
    flatten: new Matrix4()
        .makeScale(1.3, 0.05, 1.3)
        .multiply(new Matrix4().makeRotationX(-Math.PI / 2)),
};

/** Dark fish shapes circling just under the surface (cosmetic, render clock only). */
function SwimmingFish() {
    const { nodes } = useProps();
    const fish = getPropMesh(nodes, "fish");
    const mesh = useRef<InstancedMesh>(null);

    useFrame(({ clock }) => {
        const m = mesh.current;
        if (!m) return;
        const t = clock.elapsedTime;
        const { dummy, matrix, flatten } = fishScratch;
        for (let i = 0; i < POND_FISH.length; i++) {
            const loop = POND_FISH[i];
            if (!loop) continue;
            const angle = loop.phase + t * loop.speed;
            const vx = -Math.sin(angle) * loop.radiusX * loop.speed;
            const vz = Math.cos(angle) * loop.radiusZ * loop.speed;
            dummy.position.set(
                loop.x + Math.cos(angle) * loop.radiusX,
                MAP.pond.waterY + 0.02,
                loop.z + Math.sin(angle) * loop.radiusZ,
            );
            // The model's head points along -x; wiggle the tail a little.
            dummy.rotation.set(0, Math.atan2(vz, -vx) + Math.sin(t * 7 + i) * 0.12, 0);
            dummy.scale.setScalar(1);
            dummy.updateMatrix();
            matrix.multiplyMatrices(dummy.matrix, flatten).multiply(fish.matrix);
            m.setMatrixAt(i, matrix);
        }
        m.instanceMatrix.needsUpdate = true;
    });

    return (
        <instancedMesh
            ref={mesh}
            args={[fish.geometry, undefined, POND_FISH.length]}
            frustumCulled={false}
        >
            <meshBasicMaterial
                color={POND_COLORS.fishShadow}
                transparent
                opacity={0.45}
                depthWrite={false}
            />
        </instancedMesh>
    );
}

/**
 * The fishing pond: water sunk below the snow inside a jagged wall of ice, floes and fish.
 * The snow's hole for it is cut by the ground (Terrain).
 */
export function Pond() {
    const geometries = useMemo(
        () => ({
            water: createWater(),
            wall: createWall(POND_SHORE),
            lip: createBand(POND_SHORE, 0, POND_COLORS.lipWidth, 0.014),
            shoreIce: createBand(POND_SHORE, -POND_COLORS.shoreIceWidth, 0, MAP.pond.waterY + 0.01),
        }),
        [],
    );
    useEffect(
        () => () => {
            for (const geometry of Object.values(geometries)) geometry.dispose();
        },
        [geometries],
    );
    return (
        <group>
            <mesh geometry={geometries.water} receiveShadow>
                <meshStandardMaterial vertexColors roughness={0.2} metalness={0.05} />
            </mesh>
            <mesh geometry={geometries.wall} receiveShadow>
                <meshStandardMaterial vertexColors roughness={0.6} flatShading />
            </mesh>
            <mesh geometry={geometries.lip} receiveShadow>
                <meshStandardMaterial color={POND_COLORS.lip} roughness={0.7} />
            </mesh>
            <mesh geometry={geometries.shoreIce} receiveShadow>
                <meshStandardMaterial color={POND_COLORS.shoreIce} roughness={0.5} />
            </mesh>
            <Floes />
            <SwimmingFish />
        </group>
    );
}
