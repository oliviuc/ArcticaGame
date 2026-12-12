import { MeshBasicMaterial, type IUniform } from "three";

/** Per-instance 0..1 fill of each ring. */
export const RING_PROGRESS_ATTRIBUTE = "ringProgress";
/** Opacity of a ring's unfilled part (as on the other progress rings, `ProgressRing`). */
const FADED_OPACITY = 0.35;

/** Shader chunks the patch hooks onto (three's MeshBasicMaterial). */
export const RING_ANCHORS = {
    vertexDeclarations: "#include <common>",
    vertexPosition: "#include <begin_vertex>",
    fragmentDeclarations: "#include <common>",
    fragmentColor: "#include <color_fragment>",
} as const;

const VARYING = /* glsl */ `varying vec2 vRingAt;\nvarying float vRingProgress;`;

/**
 * Filled clockwise on screen from the top (north, -z): the angle from north towards east, as a
 * fraction of a turn, against the ring's own progress. Ring geometry lies flat around (0, 0).
 */
const FILL = /* glsl */ `
{
    float ringTurn = fract(atan(vRingAt.x, -vRingAt.y) / 6.28318530718 + 1.0);
    diffuseColor.a *= ringTurn <= vRingProgress ? 1.0 : ${FADED_OPACITY.toFixed(2)};
}
`;

interface ShaderSource {
    readonly uniforms: Record<string, IUniform>;
    vertexShader: string;
    fragmentShader: string;
}

export function patchRingShader(shader: ShaderSource): void {
    shader.vertexShader = shader.vertexShader
        .replace(
            RING_ANCHORS.vertexDeclarations,
            `${RING_ANCHORS.vertexDeclarations}\n${VARYING}\nattribute float ${RING_PROGRESS_ATTRIBUTE};`,
        )
        .replace(
            RING_ANCHORS.vertexPosition,
            `${RING_ANCHORS.vertexPosition}\nvRingAt = position.xz;\nvRingProgress = ${RING_PROGRESS_ATTRIBUTE};`,
        );
    shader.fragmentShader = shader.fragmentShader
        .replace(
            RING_ANCHORS.fragmentDeclarations,
            `${RING_ANCHORS.fragmentDeclarations}\n${VARYING}`,
        )
        .replace(RING_ANCHORS.fragmentColor, `${RING_ANCHORS.fragmentColor}\n${FILL}`);
}

/**
 * Instanced progress rings lying on the ground, each filled to its own `ringProgress` and
 * coloured by its instance colour: many rings in one draw call.
 */
export function createTreeRingMaterial(): MeshBasicMaterial {
    const material = new MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        toneMapped: false,
    });
    material.onBeforeCompile = patchRingShader;
    material.customProgramCacheKey = () => "tree-ring";
    return material;
}
