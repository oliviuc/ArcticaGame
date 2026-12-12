import { Vector2, type IUniform, type Material } from "three";
import { POP_SCALE_GLSL } from "@/game/core/render/motion/popIn";
import { REVEAL, REVEAL_IDLE, type RevealClock } from "./mapReveal";

/**
 * The reveal for merged meshes whose vertices are in world space (the fence, the bushes): each
 * vertex grows up from the ground (or sinks into it) when the wave reaches it. A small piece's
 * vertices are all about as far from the origin, so each stake or bush springs up whole. Same
 * timing as `revealScale` (mapReveal.ts), in the vertex shader instead of per piece.
 */

/** Shared by every reveal material: one update per frame moves all of them. */
const shared = {
    revealElapsed: { value: REVEAL_IDLE },
    revealOrigin: { value: new Vector2() },
};

/** Copies the reveal's clock into the shaders. Called once per frame while it plays. */
export function syncRevealUniforms(clock: RevealClock): void {
    shared.revealElapsed.value = clock.elapsed;
    shared.revealOrigin.value.set(clock.originX, clock.originZ);
}

/** Shader anchors the patch relies on (checked by revealMaterial.test.ts against three's source). */
export const REVEAL_ANCHORS = {
    declarations: "#include <common>",
    grow: "#include <begin_vertex>",
} as const;

const DECLARATIONS = /* glsl */ `
uniform float revealElapsed;
uniform vec2 revealOrigin;
uniform float revealSink;
${POP_SCALE_GLSL}
`;

const GROW = /* glsl */ `
{
    vec2 revealAt = (modelMatrix * vec4(transformed, 1.0)).xz;
    float arrival = ${REVEAL.start.toFixed(3)} + distance(revealAt, revealOrigin) / ${REVEAL.speed.toFixed(3)};
    float size;
    if (revealSink > 0.5) {
        float t = clamp((revealElapsed - arrival + ${REVEAL.sinkLead.toFixed(3)}) / ${REVEAL.sink.toFixed(3)}, 0.0, 1.0);
        size = 1.0 - t * t * (3.0 - 2.0 * t);
    } else {
        size = popScale((revealElapsed - arrival) / ${REVEAL.pop.toFixed(3)});
    }
    // Flattened pieces go under the snow instead of lying on it.
    transformed.y = size > 0.001 ? transformed.y * size : -1.0;
}
`;

/** The parts of three's `onBeforeCompile` parameters the patch touches. */
interface ShaderSource {
    readonly uniforms: Record<string, IUniform>;
    vertexShader: string;
}

export function patchRevealShader(shader: ShaderSource, sink: boolean): void {
    Object.assign(shader.uniforms, shared, { revealSink: { value: sink ? 1 : 0 } });
    shader.vertexShader = shader.vertexShader
        .replace(REVEAL_ANCHORS.declarations, `${REVEAL_ANCHORS.declarations}\n${DECLARATIONS}`)
        .replace(REVEAL_ANCHORS.grow, `${REVEAL_ANCHORS.grow}\n${GROW}`);
}

/** Makes `material` (built-in, lit) grow its vertices in with the wave, or sink them away. */
export function applyReveal(material: Material, sink: boolean): void {
    material.onBeforeCompile = (shader) => patchRevealShader(shader, sink);
    // Growing and sinking share one program; only the uniform differs.
    material.customProgramCacheKey = () => "map-reveal";
}
