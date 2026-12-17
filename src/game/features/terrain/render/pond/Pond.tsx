"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    BufferAttribute,
    BufferGeometry,
    Color,
    ExtrudeGeometry,
    MeshBasicMaterial,
    Object3D,
    PlaneGeometry,
    Shape,
    type InstancedMesh,
} from "three";
import { MAP } from "@/game/content/map";
import { createConvexPolygon, signedDistance } from "@/game/core/math/convexPolygon";
import { getFishMesh } from "@/game/core/render/models/fishModel";
import { boundInstances } from "@/game/core/render/instancing/instances";
import { SHADOW_MATERIALS } from "@/game/core/render/instancing/shadowMaterials";
import {
    POND_COLORS,
    POND_FISH,
    POND_FLOE_BOB,
    POND_FLOES,
    POND_SHORE,
    POND_WALL_BOTTOM_Y,
    type ShorePoint,
} from "./pondVisuals";
import { createWaterMaterial, SHORE_DISTANCE_ATTRIBUTE, syncWaterTime } from "./pondWater";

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
    const shoreDistance = new Float32Array(position.count);
    const shallow = new Color(POND_COLORS.shallow);
    const deep = new Color(POND_COLORS.deep);
    const color = new Color();
    for (let i = 0; i < position.count; i++) {
        const inside = -signedDistance(polygon, position.getX(i), position.getZ(i));
        shoreDistance[i] = inside;
        const t = Math.min(Math.max(inside / POND_COLORS.shallowWidth, 0), 1);
        color.lerpColors(shallow, deep, t * t * (3 - 2 * t));
        colors.set([color.r, color.g, color.b], i * 3);
    }
    geometry.setAttribute("color", new BufferAttribute(colors, 3));
    geometry.setAttribute(SHORE_DISTANCE_ATTRIBUTE, new BufferAttribute(shoreDistance, 1));
    return geometry;
}

/** A chunky hexagonal block of ice of radius 1, its top at about y = 0.3, with rounded edges. */
function createFloeGeometry(): ExtrudeGeometry {
    const shape = new Shape();
    for (let k = 0; k < 6; k++) {
        const angle = (k / 6) * Math.PI * 2;
        const x = Math.cos(angle) * 0.86;
        const y = Math.sin(angle) * 0.86;
        if (k === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
    }
    shape.closePath();
    return new ExtrudeGeometry(shape, {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.1,
        bevelSize: 0.14,
        bevelSegments: 3,
    })
        .rotateX(-Math.PI / 2)
        .translate(0, 0.1, 0);
}

const floeScratch = { dummy: new Object3D() };
const FLOE_BOUNDS_MARGIN = 1.1;

/** Rocks every floe gently on the water (cosmetic, render clock only). */
function placeFloes(mesh: InstancedMesh, time: number): void {
    const { dummy } = floeScratch;
    POND_FLOES.forEach((floe, i) => {
        const phase = time * POND_FLOE_BOB.speed + i * 1.7;
        dummy.position.set(
            floe.x,
            MAP.pond.waterY - 0.06 + Math.sin(phase) * POND_FLOE_BOB.height,
            floe.z,
        );
        dummy.rotation.set(
            Math.sin(phase * 0.8 + 1) * POND_FLOE_BOB.tilt,
            floe.rotation + Math.sin(phase * 0.3) * POND_FLOE_BOB.turn,
            Math.cos(phase * 0.9) * POND_FLOE_BOB.tilt,
        );
        dummy.scale.set(floe.radius, 1, floe.radius * 0.8);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
}

/** Glassy blocks of ice bobbing on the water: white tops, clear blue sides. */
function Floes() {
    const mesh = useRef<InstancedMesh>(null);
    const geometry = useMemo(() => createFloeGeometry(), []);
    useEffect(() => () => geometry.dispose(), [geometry]);
    const bounded = useRef(false);
    useFrame(({ clock }) => {
        const floes = mesh.current;
        if (!floes) return;
        placeFloes(floes, clock.elapsedTime);
        if (bounded.current) return;
        // They only rock in place: bound once, with room for the rocking, so three can cull them.
        boundInstances(floes, FLOE_BOUNDS_MARGIN);
        bounded.current = true;
    });
    return (
        <instancedMesh
            ref={mesh}
            args={[geometry, undefined, POND_FLOES.length]}
            frustumCulled={false}
            castShadow
            customDepthMaterial={SHADOW_MATERIALS.instanced}
            receiveShadow
        >
            <meshStandardMaterial attach="material-0" color={POND_COLORS.floe} roughness={0.3} />
            <meshStandardMaterial
                attach="material-1"
                color={POND_COLORS.floeSide}
                roughness={0.15}
                metalness={0.1}
            />
        </instancedMesh>
    );
}

/** Swim upright. A wave passes down the spine and grows towards the fork of the tail. */
function SwimmingFish() {
    const fish = getFishMesh();
    const dummy = useMemo(() => new Object3D(), []);
    const swim = useMemo(() => {
        const time = { value: 0 };
        const material = new MeshBasicMaterial({
            color: POND_COLORS.fishShadow,
            transparent: true,
            opacity: 0.66,
            depthWrite: false,
        });
        material.onBeforeCompile = (shader) => {
            shader.uniforms.swimTime = time;
            shader.vertexShader =
                "uniform float swimTime;\n" +
                shader.vertexShader.replace(
                    "#include <begin_vertex>",
                    `
                #include <begin_vertex>
                float bend = max(0., .24 - position.x);
                transformed.y += .19 * bend*bend * sin(swimTime*7.2 + position.x*5. + float(gl_InstanceID)*1.7);
            `,
                );
        };
        return {
            material,
            update(t: number) {
                time.value = t;
            },
        };
    }, []);
    useEffect(() => () => swim.material.dispose(), [swim]);
    const mesh = useRef<InstancedMesh>(null);

    useFrame(({ clock }) => {
        const m = mesh.current;
        if (!m) return;
        const t = clock.elapsedTime;
        swim.update(t);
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
            dummy.rotation.set(Math.PI / 2, Math.atan2(-vz, vx), 0, "YXZ");
            const scale = 0.84 + i * 0.092;
            dummy.scale.set(scale, scale, 0.037);
            dummy.updateMatrix();
            m.setMatrixAt(i, dummy.matrix);
        }
        m.instanceMatrix.needsUpdate = true;
    });

    return (
        <instancedMesh
            ref={mesh}
            args={[fish.geometry, swim.material, POND_FISH.length]}
            frustumCulled={false}
        />
    );
}

/**
 * The fishing pond: water sunk below the snow inside a jagged wall of ice, floes and fish,
 * with wave streaks drifting over the surface and white waves rolling in to the shore.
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
    const waterMaterial = useMemo(() => createWaterMaterial(), []);
    useEffect(() => () => waterMaterial.dispose(), [waterMaterial]);
    useFrame(({ clock }) => syncWaterTime(clock.elapsedTime));
    return (
        <group>
            <mesh geometry={geometries.water} material={waterMaterial} receiveShadow />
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
