import { Vector2, type IUniform, type Material } from "three";
import { POP_SCALE_GLSL } from "@/game/core/render/motion/popIn";
import { MAP_TRANSITION, MAP_TRANSITION_IDLE } from "@/game/features/terrain/mapTransition";
import type { RevealClock } from "./useMapReveal";

/**
 * The map transition (mapTransition.ts) for merged meshes whose vertices are in world space:
 * each vertex of the fence and the bushes squashes into the ground (leaving) or springs up out
 * of it (arriving) when the ripple reaches it, and the paths fade out or in. A small piece's
 * vertices are all about as far from the origin, so each stake or bush moves whole. Same timing
 * as `leavingSize` and `arrivingSize`, in the shader instead of per piece.
 */

/** Shared by every reveal material: one update per frame moves all of them. */
const shared = {
    revealElapsed: { value: MAP_TRANSITION_IDLE },
    revealOrigin: { value: new Vector2() },
    revealLeaveReach: { value: 1 },
    revealArriveReach: { value: 1 },
};

/** Copies the transition's clock into the shaders. Called once per frame while it plays. */
export function syncRevealUniforms(clock: RevealClock): void {
    shared.revealElapsed.value = clock.elapsed;
    shared.revealOrigin.value.set(clock.originX, clock.originZ);
    shared.revealLeaveReach.value = clock.leaveReach;
    shared.revealArriveReach.value = clock.arriveReach;
}

/** Shader anchors the patches rely on (checked by the tests against three's source). */
export const REVEAL_ANCHORS = {
    declarations: "#include <common>",
    grow: "#include <begin_vertex>",
    fade: "#include <color_fragment>",
} as const;

const f = (value: number) => value.toFixed(4);

const DECLARATIONS = /* glsl */ `
uniform float revealElapsed;
uniform vec2 revealOrigin;
uniform float revealLeaveReach;
uniform float revealArriveReach;
uniform float revealLeaving;
${POP_SCALE_GLSL}
float revealLeaveAt(float distanceOut) {
    return ${f(MAP_TRANSITION.clearStart)} + ${f(MAP_TRANSITION.clearSpread)} * min(distanceOut / revealLeaveReach, 1.0);
}
float revealArriveAt(float distanceOut) {
    return ${f(MAP_TRANSITION.placeStart)} + ${f(MAP_TRANSITION.placeSpread)} * min(distanceOut / revealArriveReach, 1.0);
}
`;

const GROW = /* glsl */ `
{
    float revealDistance = distance((modelMatrix * vec4(transformed, 1.0)).xz, revealOrigin);
    float size = revealLeaving > 0.5
        ? leaveScale((revealElapsed - revealLeaveAt(revealDistance)) / ${f(MAP_TRANSITION.leave)})
        : popScale((revealElapsed - revealArriveAt(revealDistance)) / ${f(MAP_TRANSITION.pop)});
    // Flattened pieces go under the snow instead of lying on it.
    transformed.y = size > 0.001 ? transformed.y * size : -1.0;
}
`;

/** Paths fade in a little quicker than a piece pops, so they are down before the market is. */
const PATH_FADE_IN = MAP_TRANSITION.pop * 0.5;

const FADE_VERTEX = /* glsl */ `
vRevealAt = (modelMatrix * vec4(transformed, 1.0)).xz;
`;

const FADE = /* glsl */ `
{
    float revealDistance = distance(vRevealAt, revealOrigin);
    float leaveAt = revealLeaveAt(revealDistance);
    float arriveAt = revealArriveAt(revealDistance);
    diffuseColor.a *= revealLeaving > 0.5
        ? 1.0 - smoothstep(leaveAt, leaveAt + ${f(MAP_TRANSITION.leave)}, revealElapsed)
        : smoothstep(arriveAt, arriveAt + ${f(PATH_FADE_IN)}, revealElapsed);
}
`;

/** The parts of three's `onBeforeCompile` parameters the patches touch. */
interface ShaderSource {
    readonly uniforms: Record<string, IUniform>;
    vertexShader: string;
    fragmentShader: string;
}

function addUniforms(shader: ShaderSource, leaving: boolean): void {
    Object.assign(shader.uniforms, shared, { revealLeaving: { value: leaving ? 1 : 0 } });
}

export function patchRevealShader(shader: ShaderSource, leaving: boolean): void {
    addUniforms(shader, leaving);
    shader.vertexShader = shader.vertexShader
        .replace(REVEAL_ANCHORS.declarations, `${REVEAL_ANCHORS.declarations}\n${DECLARATIONS}`)
        .replace(REVEAL_ANCHORS.grow, `${REVEAL_ANCHORS.grow}\n${GROW}`);
}

export function patchRevealFadeShader(shader: ShaderSource, leaving: boolean): void {
    addUniforms(shader, leaving);
    shader.vertexShader = shader.vertexShader
        .replace(
            REVEAL_ANCHORS.declarations,
            `${REVEAL_ANCHORS.declarations}\nvarying vec2 vRevealAt;`,
        )
        .replace(REVEAL_ANCHORS.grow, `${REVEAL_ANCHORS.grow}\n${FADE_VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
        .replace(
            REVEAL_ANCHORS.declarations,
            `${REVEAL_ANCHORS.declarations}\nvarying vec2 vRevealAt;\n${DECLARATIONS}`,
        )
        .replace(REVEAL_ANCHORS.fade, `${REVEAL_ANCHORS.fade}\n${FADE}`);
}

/** Makes `material` (built-in, lit) squash its vertices away (`leaving`) or spring them up. */
export function applyReveal(material: Material, leaving: boolean): void {
    material.onBeforeCompile = (shader) => patchRevealShader(shader, leaving);
    // Leaving and arriving share one program; only the uniform differs.
    material.customProgramCacheKey = () => "map-reveal";
}

/** Makes `material` (transparent) fade out (`leaving`) or in with the transition's ripple. */
export function applyRevealFade(material: Material, leaving: boolean): void {
    material.onBeforeCompile = (shader) => patchRevealFadeShader(shader, leaving);
    material.customProgramCacheKey = () => "map-reveal-fade";
}
