import { Vector3, type DirectionalLight } from "three";

/**
 * The sun's shadow map: where the sun stands, how big a box of the world its shadow map
 * covers, and how that box follows the camera. The box is laid out with its sides along the
 * screen's (its "up" is north, like the camera's), so it can be fitted closely around what the
 * screen shows: everything inside it is drawn a second time for the shadow map, so every
 * metre it is wider than the view is paid for in triangles and draw calls.
 */

/** From anything lit towards the sun: low in the south-east. */
export const SUN_OFFSET: readonly [number, number, number] = [8, 18, 6];

const TOWARDS_SUN = new Vector3(...SUN_OFFSET).normalize();
const NORTH = new Vector3(0, 0, -1);
/** The shadow map's own axes on the world: across it and up it. */
const ACROSS = new Vector3().crossVectors(NORTH, TOWARDS_SUN).normalize();
const UP = new Vector3().crossVectors(TOWARDS_SUN, ACROSS);

/** Room around the fitted points: soft edges, texel snapping, a character's width. */
const MARGIN = 1.5;
/** No device is asked for a bigger shadow map than this on a side. */
const MAX_MAP_SIDE = 4096;

/** The area a shadow map covers, in metres across and up the map from its focus. */
export interface ShadowBox {
    left: number;
    right: number;
    bottom: number;
    top: number;
}

/**
 * The smallest shadow box around `points` (x, y, z triples relative to the focus), with a
 * margin, rounded out to whole metres so a slightly different screen shape reuses the map.
 */
export function fitShadowBox(points: readonly number[]): ShadowBox {
    const box = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
    for (let i = 0; i + 2 < points.length; i += 3) {
        const x = points[i] ?? 0;
        const y = points[i + 1] ?? 0;
        const z = points[i + 2] ?? 0;
        const across = x * ACROSS.x + y * ACROSS.y + z * ACROSS.z;
        const up = x * UP.x + y * UP.y + z * UP.z;
        box.left = Math.min(box.left, across);
        box.right = Math.max(box.right, across);
        box.bottom = Math.min(box.bottom, up);
        box.top = Math.max(box.top, up);
    }
    box.left = Math.floor(box.left - MARGIN);
    box.right = Math.ceil(box.right + MARGIN);
    box.bottom = Math.floor(box.bottom - MARGIN);
    box.top = Math.ceil(box.top + MARGIN);
    return box;
}

/** Whether a point (relative to the focus) falls inside the box, so shadows reach it. */
export function isInShadowBox(box: ShadowBox, x: number, y: number, z: number): boolean {
    const across = x * ACROSS.x + y * ACROSS.y + z * ACROSS.z;
    const up = x * UP.x + y * UP.y + z * UP.z;
    return across >= box.left && across <= box.right && up >= box.bottom && up <= box.top;
}

/**
 * Makes the light's shadow map cover `box` at `texelsPerMetre`. A new map size only applies
 * after the old map is released.
 */
export function setShadowBox(
    light: DirectionalLight,
    box: ShadowBox,
    texelsPerMetre: number,
): void {
    const { camera, mapSize } = light.shadow;
    camera.up.copy(NORTH);
    camera.left = box.left;
    camera.right = box.right;
    camera.bottom = box.bottom;
    camera.top = box.top;
    camera.updateProjectionMatrix();
    const width = Math.min(Math.ceil((box.right - box.left) * texelsPerMetre), MAX_MAP_SIDE);
    const height = Math.min(Math.ceil((box.top - box.bottom) * texelsPerMetre), MAX_MAP_SIDE);
    if (mapSize.x === width && mapSize.y === height) return;
    mapSize.set(width, height);
    light.shadow.map?.dispose();
    light.shadow.map = null;
}

/**
 * Puts the sun over `focus`, with the shadow box's focus rounded to whole shadow-map texels.
 * A shadow map that slides smoothly with the camera resamples the scene differently every
 * frame, so shadow edges crawl and flicker while walking; moving in whole texels keeps them
 * still.
 */
export function aimSun(light: DirectionalLight, focus: Vector3): void {
    const { camera, mapSize } = light.shadow;
    // The box and the map need not have the same shape, so a texel has two sizes.
    const texelAcross = (camera.right - camera.left) / Math.max(mapSize.x, 1);
    const texelUp = (camera.top - camera.bottom) / Math.max(mapSize.y, 1);
    const across = Math.round(focus.dot(ACROSS) / texelAcross) * texelAcross;
    const up = Math.round(focus.dot(UP) / texelUp) * texelUp;
    // Rebuild the point from its snapped coordinates, keeping its distance along the sun ray.
    light.target.position
        .copy(ACROSS)
        .multiplyScalar(across)
        .addScaledVector(UP, up)
        .addScaledVector(TOWARDS_SUN, focus.dot(TOWARDS_SUN));
    light.position.set(...SUN_OFFSET).add(light.target.position);
    light.target.updateMatrixWorld();
}
