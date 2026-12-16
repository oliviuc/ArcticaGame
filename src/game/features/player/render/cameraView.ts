/** The follow camera's fixed framing, and what of the world it shows. No Three.js: plain maths. */

/** Fixed viewing angle: about 50 degrees down, looking north (-z). */
export const CAMERA_PITCH = (50 * Math.PI) / 180;
/** Vertical field of view, in degrees; the game root creates the camera with it. */
export const CAMERA_FOV = 35;
/** Ground width kept visible around the player, so portrait phones see enough. */
const VISIBLE_WIDTH = 18;
const MIN_DISTANCE = 20;
// Ease out to show both shore and village in landscape. On ultra-wide displays
// cap the width instead so the view stays inside the surrounding cliffs.
const LANDSCAPE_WIDTH = 35;
const MAX_DISTANCE = 70;

const HALF_FOV_TAN = Math.tan((CAMERA_FOV * Math.PI) / 360);

/** Distance at which `visibleWidth` metres fit across a screen of this aspect (width / height). */
export function distanceToFit(aspect: number, visibleWidth: number): number {
    return visibleWidth / 2 / (HALF_FOV_TAN * Math.max(aspect, 1e-6));
}

/**
 * Ground the screen shows south of the point looked at (down to its bottom edge), per metre of
 * camera distance. The north half is longer, but drawn smaller, so it is the south half that
 * decides how far back the camera must be to show something around that point.
 */
const NEAR_GROUND_PER_DISTANCE =
    Math.sin(CAMERA_PITCH) *
    (1 / Math.tan(CAMERA_PITCH) - 1 / Math.tan(CAMERA_PITCH + (CAMERA_FOV * Math.PI) / 360));

/**
 * Distance at which `depth` metres of ground, centred on the point looked at, fit between the
 * screen's top and bottom, whatever its aspect.
 */
export function distanceToFitDepth(depth: number): number {
    return depth / 2 / NEAR_GROUND_PER_DISTANCE;
}

/** How far the camera stays from the point it follows. */
export function followDistance(aspect: number): number {
    const width =
        VISIBLE_WIDTH +
        Math.min(1, Math.max(0, (aspect - 0.85) / 1.03)) * (LANDSCAPE_WIDTH - VISIBLE_WIDTH);
    return Math.min(Math.max(distanceToFit(aspect, width), MIN_DISTANCE), MAX_DISTANCE);
}

/**
 * The corners of everything the follow camera can show between the ground and `height`:
 * eight points as x, y, z triples, relative to the point the camera looks at. The screen's
 * four corner rays are cut at the ground and at `height`.
 */
export function visibleVolume(aspect: number, height: number): number[] {
    const distance = followDistance(aspect);
    const sin = Math.sin(CAMERA_PITCH);
    const cos = Math.cos(CAMERA_PITCH);
    const cameraY = sin * distance;
    const cameraZ = cos * distance;
    const points: number[] = [];
    for (const level of [0, height]) {
        for (const sy of [-1, 1]) {
            for (const sx of [-1, 1]) {
                // Forward (0, -sin, -cos), up (0, cos, -sin), right (1, 0, 0).
                const dx = sx * HALF_FOV_TAN * aspect;
                const dy = -sin + sy * HALF_FOV_TAN * cos;
                const dz = -cos - sy * HALF_FOV_TAN * sin;
                const t = (cameraY - level) / -dy;
                points.push(t * dx, level, cameraZ + t * dz);
            }
        }
    }
    return points;
}
