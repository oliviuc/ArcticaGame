import { MeshDepthMaterial } from "three";

/**
 * Depth materials for shadow casters that are not plain meshes; set as `customDepthMaterial`.
 * three draws every caster into the shadow map with one shared depth material and resolves
 * its shader again each time it goes from one kind of mesh to another (plain, instanced,
 * skinned), which happens all through a scene of stacks and characters between buildings:
 * measured at 0.5 ms a frame on a 4x throttled CPU. With one material per kind nothing is
 * resolved again, and the shadows are the same (these are three's own default material).
 */
export const SHADOW_MATERIALS = {
    instanced: new MeshDepthMaterial(),
    /** Instanced meshes with per-instance colours. */
    tinted: new MeshDepthMaterial(),
    skinned: new MeshDepthMaterial(),
} as const;
