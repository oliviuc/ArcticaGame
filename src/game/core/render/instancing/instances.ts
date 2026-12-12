import type { InstancedMesh, Material } from "three";

/**
 * Finishes a frame's writes to an instanced mesh whose count varies (pools, stacks): the first
 * `count` instances are drawn. With none the mesh is hidden, so an idle pool costs no draw
 * call, no shadow pass and no buffer upload. For meshes nothing else shows or hides.
 */
export function showInstances(mesh: InstancedMesh, count: number): void {
    mesh.count = count;
    mesh.visible = count > 0;
    if (count > 0) mesh.instanceMatrix.needsUpdate = true;
}

/**
 * Lets three cull an instanced mesh (from the view and from the shadow map) once its instances
 * are placed: measures a sphere round the first `count` of them, `margin` times as big to
 * leave room for small movement (a unit popping in, floes rocking). Call again whenever
 * instances are added or moved further. Without it such meshes are drawn wherever the
 * camera is: a full log crib was 19 000 triangles a pass from anywhere on the map.
 */
export function boundInstances(mesh: InstancedMesh, margin = 1): void {
    mesh.computeBoundingSphere();
    if (mesh.boundingSphere) mesh.boundingSphere.radius *= margin;
    mesh.frustumCulled = true;
}

const instancedCopies = new WeakMap<Material, Material>();

/**
 * The copy of a shared material that instanced meshes use (one per source; it looks the same).
 * three compiles a material for the kind of mesh it draws, so one shared by plain and
 * instanced meshes is resolved again every time the renderer goes from one kind to the other:
 * measured at 0.9 ms a frame on a 4x throttled CPU with the props' palette materials.
 */
export function instancedMaterial(source: Material): Material {
    let copy = instancedCopies.get(source);
    if (!copy) {
        copy = source.clone();
        instancedCopies.set(source, copy);
    }
    return copy;
}
