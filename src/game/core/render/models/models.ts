import { useGLTF } from "@react-three/drei";
import { Matrix4, type Material, type Mesh, type Object3D } from "three";

/** All static props, one mesh node per id (built by scripts/build-assets.mjs). */
const PROPS_URL = "/models/props.glb";

/** Animated characters. All share the same rig and animation names. */
const CHARACTER_MODELS = {
    soldier: "/models/characters/character-soldier.glb",
    fisher: "/models/characters/character-male-b.glb",
    clerk: "/models/characters/character-employee.glb",
    shopperA: "/models/characters/character-female-a.glb",
    shopperB: "/models/characters/character-male-d.glb",
    shopperC: "/models/characters/character-female-c.glb",
    shopperD: "/models/characters/character-male-e.glb",
} as const;

export type CharacterModelId = keyof typeof CHARACTER_MODELS;

export type CharacterAnimation =
    | "idle"
    | "walk"
    | "interact-right"
    | "holding-right"
    | "emote-yes"
    | "pick-up"
    | "attack-melee-right"
    | "sit";

/** Draco is not used; meshopt is decoded in JS without extra downloads. */
const USE_DRACO = false;

export function useProps() {
    return useGLTF(PROPS_URL, USE_DRACO);
}

export function useCharacterGltf(model: CharacterModelId) {
    return useGLTF(CHARACTER_MODELS[model], USE_DRACO);
}

export function preloadModels(): void {
    useGLTF.preload(PROPS_URL, USE_DRACO);
    for (const url of Object.values(CHARACTER_MODELS)) useGLTF.preload(url, USE_DRACO);
}

function isMesh(object: Object3D): object is Mesh {
    return (object as Partial<Mesh>).isMesh === true;
}

export interface PropMesh {
    readonly geometry: Mesh["geometry"];
    readonly material: Material;
    /**
     * The prop's own transform. Meshopt quantization stores vertices in a unit box and puts
     * the real scale and offset here, so instanced copies must multiply it in.
     */
    readonly matrix: Matrix4;
}

const propMeshes = new WeakMap<Object3D, PropMesh>();

/** Geometry, material and transform of a single-mesh prop. Throws on a typo'd id (a bug, not data). */
export function getPropMesh(nodes: Record<string, Object3D>, id: string): PropMesh {
    const node = nodes[id];
    const cached = node && propMeshes.get(node);
    if (cached) return cached;
    const mesh = node && (isMesh(node) ? node : node.children.find(isMesh));
    if (!node || !mesh || Array.isArray(mesh.material)) {
        throw new Error(`Prop "${id}" is not a single mesh`);
    }
    const matrix = new Matrix4().compose(node.position, node.quaternion, node.scale);
    if (mesh !== node) {
        matrix.multiply(new Matrix4().compose(mesh.position, mesh.quaternion, mesh.scale));
    }
    const result = { geometry: mesh.geometry, material: mesh.material, matrix };
    propMeshes.set(node, result);
    return result;
}

/** The prop's node (may hold several meshes). */
export function getPropNode(nodes: Record<string, Object3D>, id: string): Object3D {
    const node = nodes[id];
    if (!node) throw new Error(`Unknown prop "${id}"`);
    return node;
}
