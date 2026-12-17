import {
    Box3,
    DoubleSide,
    Line3,
    MathUtils,
    Matrix4,
    MeshBasicMaterial,
    Ray,
    Sphere,
    Vector3,
    type BufferGeometry,
    type IUniform,
    type Material,
} from "three";
import { MeshBVH } from "three-mesh-bvh";
import { damp } from "@/game/core/render/motion/interpolate";

/**
 * See-through buildings: when a building hides most of the player, a soft round cut opens in
 * it around them. Inside the cut, only the building's outer surface is drawn, 80% transparent,
 * over whatever is behind the building (the player, the ground, people). Its insides (inner
 * walls, floors, stock) never show, so it looks like the building itself turned to glass.
 *
 * When: every frame, rays from the camera to a grid of points on the player's body are cast
 * against the building's real triangles (a BVH built once). The share of hidden points drives
 * the cut: nothing while the player is still mostly visible (standing in front of a building,
 * however close), then it fades in as they disappear behind it.
 *
 * How: while its cut is open, a see-through building is drawn after the opaque scene, in two
 * passes. A depth-only pass records its front-most surface, then the colour pass draws only
 * that surface (deeper ones fail the depth test) and blends it over the scene. Alpha drops only
 * inside the circle and in front of the player (nearer the camera); everywhere else it is 1 and
 * the building looks exactly as before. Only a building with an open cut gets the depth pass,
 * so it costs one extra draw call per building, only then. While the cut is shut, the building
 * is drawn as an ordinary opaque mesh: blended, depth-sorted drawing of every building cost
 * about a third of the graphics time (docs/PERFORMANCE.md).
 *
 * Things inside a building that must stay hidden (the storage's fish pile) use
 * `getSeeThroughContentsMaterial`: they are drawn after the buildings, so the front-most
 * surface hides them.
 *
 * The fade is a small patch to the built-in material's shader (no custom material). A WebGPU
 * migration would redo this one patch as a TSL node.
 */

/** Look and timing of the cut (lengths in metres at the player's distance from the camera). */
const SEE_THROUGH = {
    /** Circle radius around the player's chest, on screen, once fully open. */
    radius: 2.4,
    /** Outer share of the radius that fades softly back to solid. */
    feather: 0.6,
    /** What is left of the building's surface in the middle of the cut (0.2 = 80% transparent). */
    opacity: 0.2,
    /** The centre of the circle: the player's chest. */
    targetHeight: 0.9,
    /** Points on the player's body checked for being hidden: heights x sideways offsets. */
    body: { heights: [0.3, 0.75, 1.2, 1.6], offsets: [-0.22, 0, 0.22] },
    /** Share of those points hidden where the cut starts to open, and where it is fully open. */
    hidden: { start: 0.45, full: 0.8 },
    /** How fast the cut follows (exponential smoothing rate per second). */
    sharpness: 8,
    /**
     * Seconds between sight tests (12 ray casts each). The cut eases towards the last result
     * every frame, so testing 20 times a second looks the same as every frame, at a third of
     * the cost.
     */
    checkSeconds: 0.05,
} as const;

/**
 * Draw order in three's transparent pass: after everything else there (ground markers),
 * so it all shows through the cut. Depth passes first, then the buildings, then their contents.
 */
export const SEE_THROUGH_RENDER_ORDER = { depth: 10, building: 11, contents: 12 } as const;

/** Shared by every see-through material: one update per frame moves all of them. */
const shared = {
    seeThroughTarget: { value: new Vector3(0, -1e4, 0) },
    seeThroughRadius: { value: SEE_THROUGH.radius },
    seeThroughFeather: { value: SEE_THROUGH.feather },
    seeThroughOpacity: { value: SEE_THROUGH.opacity },
};

const DECLARATIONS = /* glsl */ `
uniform vec3 seeThroughTarget;
uniform float seeThroughRadius;
uniform float seeThroughFeather;
uniform float seeThroughOpacity;
uniform float seeThroughOpen;
`;

/**
 * Runs just before the final colour is written. The circle is measured on screen (in metres at
 * the player's distance), so it stays round; it grows a little and fades in as it opens. View z
 * grows towards the camera, so "nearer" means between the camera and the player. The source
 * materials are opaque, so alpha comes from the cut alone (texture alpha stays ignored).
 */
const FADE = /* glsl */ `
{
    vec3 fragmentView = -vViewPosition;
    vec3 targetView = (viewMatrix * vec4(seeThroughTarget, 1.0)).xyz;
    vec2 onScreen = fragmentView.xy * (targetView.z / fragmentView.z) - targetView.xy;
    float radius = seeThroughRadius * (0.7 + 0.3 * seeThroughOpen);
    float inside = 1.0 - smoothstep(radius * (1.0 - seeThroughFeather), radius, length(onScreen));
    float nearer = smoothstep(-0.15, 0.15, fragmentView.z - targetView.z);
    diffuseColor.a = mix(1.0, seeThroughOpacity, seeThroughOpen * inside * nearer);
}
`;

/** Shader anchors the patch relies on (checked by seeThrough.test.ts against three's source). */
export const SEE_THROUGH_ANCHORS = {
    declarations: "#include <common>",
    fade: "#include <opaque_fragment>",
} as const;

/** The parts of three's `onBeforeCompile` parameters the patch touches. */
interface ShaderSource {
    readonly uniforms: Record<string, IUniform>;
    fragmentShader: string;
}

/** `open` belongs to one building: its cut opens and closes on its own. */
export function patchSeeThroughShader(shader: ShaderSource, open: IUniform<number>): void {
    Object.assign(shader.uniforms, shared, { seeThroughOpen: open });
    shader.fragmentShader = shader.fragmentShader
        .replace(
            SEE_THROUGH_ANCHORS.declarations,
            `${SEE_THROUGH_ANCHORS.declarations}\n${DECLARATIONS}`,
        )
        .replace(SEE_THROUGH_ANCHORS.fade, `${FADE}\n${SEE_THROUGH_ANCHORS.fade}`);
}

/** One mesh of a building (geometry in the building's local space). */
export interface SeeThroughPart {
    readonly geometry: BufferGeometry;
    readonly material: Material;
}

/** One building's cut: how open it is, and its meshes with their see-through materials. */
export interface SeeThroughBuilding {
    /** 0 while closed, 1 when fully open. */
    readonly open: IUniform<number>;
    readonly parts: readonly SeeThroughPart[];
    /** Its triangles, for the hidden-player test. */
    readonly occluders: readonly MeshBVH[];
    /** A sphere around all of it (local space): sight lines that miss it are never cast. */
    readonly bounds: Sphere;
    /** Where the cut is heading (from the last sight test), and seconds since that test. */
    readonly check: { goal: number; age: number };
    /** Whether its materials are drawn blended (only while the cut is open). */
    blended: boolean;
    /** Frames left of its first blended frames, which compile the blended program. */
    warmUp: number;
    dispose(): void;
}

/** Takes a building's (built-in, lit) meshes; the copies of their materials are its own. */
export function createSeeThroughBuilding(parts: readonly SeeThroughPart[]): SeeThroughBuilding {
    const open: IUniform<number> = { value: 0 };
    const seeThroughParts = parts.map(({ geometry, material: source }) => {
        const material = source.clone();
        // Blended for its first frames, then opaque until the cut opens (`setBlended`): both
        // programs are compiled while the scene loads, not when the player first walks behind
        // a building.
        material.transparent = true;
        // Drawn in one pass: three otherwise splits double-sided transparent meshes in two.
        material.forceSinglePass = true;
        material.onBeforeCompile = (shader) => patchSeeThroughShader(shader, open);
        // Every building shares one compiled program; only the uniform values differ.
        material.customProgramCacheKey = () => "see-through";
        return { geometry, material };
    });
    const box = new Box3();
    for (const { geometry } of parts) {
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        if (geometry.boundingBox) box.union(geometry.boundingBox);
    }
    return {
        open,
        parts: seeThroughParts,
        bounds: box.getBoundingSphere(new Sphere()),
        check: { goal: 0, age: Infinity },
        blended: true,
        warmUp: 2,
        // Indirect: the BVH leaves the geometry's index (already on the GPU) untouched.
        occluders: parts.map(({ geometry }) => new MeshBVH(geometry, { indirect: true })),
        dispose() {
            for (const part of seeThroughParts) part.material.dispose();
        },
    };
}

let depthMaterial: Material | null = null;

/**
 * The depth-only first pass. Pushed back a hair (polygon offset) so the colour pass, which
 * runs a different shader, still passes the depth test on the very same surface.
 */
export function getSeeThroughDepthMaterial(): Material {
    depthMaterial ??= new MeshBasicMaterial({
        colorWrite: false,
        transparent: true,
        side: DoubleSide,
        forceSinglePass: true,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
    });
    return depthMaterial;
}

const contentsMaterials = new WeakMap<Material, Material>();

/**
 * For things inside a see-through building that must stay hidden behind its outer surface:
 * drawn after the buildings (render order `contents`), so the cut never shows them. Shared
 * per source material; looks the same as the source.
 */
export function getSeeThroughContentsMaterial(source: Material): Material {
    const cached = contentsMaterials.get(source);
    if (cached) return cached;
    const material = source.clone();
    material.transparent = true;
    material.forceSinglePass = true;
    contentsMaterials.set(source, material);
    return material;
}

/** One sight line, reused by every test (no allocations per frame). */
const sight = {
    ray: new Ray(),
    length: 0,
    origin: new Vector3(),
    toLocal: new Matrix4(),
    centre: new Vector3(),
    chestLine: new Line3(),
    nearest: new Vector3(),
};

/** The furthest a body point is from the chest (`targetHeight`), in metres. */
const BODY_REACH = Math.hypot(
    Math.max(
        ...SEE_THROUGH.body.heights.map((height) => Math.abs(height - SEE_THROUGH.targetHeight)),
    ),
    Math.max(...SEE_THROUGH.body.offsets.map(Math.abs)),
);

/**
 * Whether any sight line to the player's body can touch the building at all. Every such line
 * stays within `BODY_REACH` of the line from the camera to their chest, so a building whose
 * bounding sphere is further than that from the chest line hides nothing. Most buildings (and
 * nearly every square of forest) are ruled out here each frame, without casting a ray.
 */
function mayHidePlayer(building: SeeThroughBuilding, toWorld: Matrix4, camera: Vector3): boolean {
    const { centre, chestLine, nearest } = sight;
    centre.copy(building.bounds.center).applyMatrix4(toWorld);
    const radius = building.bounds.radius * toWorld.getMaxScaleOnAxis() + BODY_REACH;
    chestLine.set(camera, shared.seeThroughTarget.value);
    chestLine.closestPointToPoint(centre, true, nearest);
    return nearest.distanceToSquared(centre) <= radius * radius;
}

/**
 * Share (0-1) of the player's body points the building hides from the camera. `toWorld` is the
 * building's world matrix.
 */
export function hiddenShare(
    building: SeeThroughBuilding,
    toWorld: Matrix4,
    camera: Vector3,
): number {
    if (!mayHidePlayer(building, toWorld, camera)) return 0;
    const { ray, origin } = sight;
    const toLocal = sight.toLocal.copy(toWorld).invert();
    const target = shared.seeThroughTarget.value;
    const { heights, offsets } = SEE_THROUGH.body;
    origin.copy(camera).applyMatrix4(toLocal);
    let hidden = 0;
    for (const height of heights) {
        for (const offset of offsets) {
            ray.origin.copy(origin);
            ray.direction
                .set(target.x + offset, height, target.z)
                .applyMatrix4(toLocal)
                .sub(origin);
            sight.length = ray.direction.length();
            ray.direction.divideScalar(sight.length);
            for (const occluder of building.occluders) {
                // A ray cast allocates only when it hits (`shapecast` allocates every call).
                if (occluder.raycastFirst(ray, DoubleSide, 0, sight.length)) {
                    hidden++;
                    break;
                }
            }
        }
    }
    return hidden / (heights.length * offsets.length);
}

/**
 * Moves a building's cut towards how hidden the player is behind it. Every frame. Returns
 * whether the cut is open at all (its depth pass is needed).
 */
export function updateSeeThrough(
    building: SeeThroughBuilding,
    toWorld: Matrix4,
    camera: Vector3,
    delta: number,
): boolean {
    const { start, full } = SEE_THROUGH.hidden;
    const { check } = building;
    check.age += delta;
    if (check.age >= SEE_THROUGH.checkSeconds) {
        check.age = 0;
        check.goal = MathUtils.smoothstep(hiddenShare(building, toWorld, camera), start, full);
    }
    const goal = check.goal;
    const open = building.open;
    open.value += (goal - open.value) * damp(SEE_THROUGH.sharpness, delta);
    if (goal === 0 && open.value < 0.005) open.value = 0;
    const cut = open.value > 0;
    if (building.warmUp > 0) building.warmUp--;
    else if (cut !== building.blended) setBlended(building, cut);
    return cut;
}

/**
 * Moves a building's materials into the blended pass (cut open) or back to the opaque one. Each
 * is a different compiled program, shared by every building and reused after the first time.
 */
function setBlended(building: SeeThroughBuilding, blended: boolean): void {
    building.blended = blended;
    for (const { material } of building.parts) {
        material.transparent = blended;
        material.needsUpdate = true;
    }
}

/** Moves the cut to the player (world position of their feet). Every frame. */
export function setSeeThroughTarget(x: number, z: number): void {
    shared.seeThroughTarget.value.set(x, SEE_THROUGH.targetHeight, z);
}
