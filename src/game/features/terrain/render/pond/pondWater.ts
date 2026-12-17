import { MeshStandardMaterial, type IUniform } from "three";
import { POND_SHIMMER } from "./pondVisuals";

/**
 * The pond's water material: lit and vertex-coloured, with thin white wave streaks drifting
 * over it here and there, like wind on open water in a cartoon, white waves rolling in to the
 * shore and froth at its edge; a broad swell keeps the colour alive. All in the fragment shader,
 * from world position and each vertex's distance from the shore.
 */

/** Shared by every water material: one update per frame moves all of them. */
const shared = { waterTime: { value: 0 } };

/** Copies the render clock into the shader. Called once per frame. */
export function syncWaterTime(seconds: number): void {
    shared.waterTime.value = seconds * POND_SHIMMER.speed;
}

/** Shader anchors the patch relies on (checked by pondWater.test.ts against three's source). */
export const WATER_ANCHORS = {
    vertexDeclarations: "#include <common>",
    vertexPosition: "#include <begin_vertex>",
    fragmentDeclarations: "#include <common>",
    fragmentColor: "#include <color_fragment>",
} as const;

const VARYING = /* glsl */ `varying vec2 vWaterAt;\nvarying float vShore;`;

/** Per vertex: metres inside the pond's shore (set by the water geometry). */
export const SHORE_DISTANCE_ATTRIBUTE = "shoreDistance";

// The water mesh is not moved or rotated, so its vertices are already in world space.
const PASS_POSITION = /* glsl */ `vWaterAt = transformed.xz;\nvShore = ${SHORE_DISTANCE_ATTRIBUTE};`;

const SURFACE = /* glsl */ `
float waterHash(vec2 i) {
    return fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
}
float waterNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(waterHash(i), waterHash(i + vec2(1.0, 0.0)), f.x),
        mix(waterHash(i + vec2(0.0, 1.0)), waterHash(i + vec2(1.0, 1.0)), f.x),
        f.y
    );
}
`;

const STREAKS = /* glsl */ `
{
    vec2 p = vWaterAt;
    float t = waterTime;
    // A few streaks: bands across the pond, bent by slow noise and drifting, each broken into
    // the odd short dash of its own.
    float band = p.y * ${POND_SHIMMER.bands.toFixed(3)} + p.x * 0.35
        + (waterNoise(p * 0.42 + vec2(t * 0.07, -t * 0.05)) - 0.5) * 2.2 + t * 0.22;
    float lane = floor(band);
    float across = abs(fract(band) - 0.5) * 2.0;
    float width = ${POND_SHIMMER.lineWidth.toFixed(3)} + fwidth(band) * 1.5;
    float line = 1.0 - smoothstep(0.0, width * 1.6, across);
    float slide = (waterHash(vec2(lane, 3.7)) - 0.5) * 0.8;
    float dash = waterNoise(vec2(p.x * 1.1 + t * slide, lane * 7.31));
    float streak = line * smoothstep(${POND_SHIMMER.dashFrom.toFixed(3)}, ${POND_SHIMMER.dashFrom.toFixed(3)} + 0.1, dash);

    // White waves rolling in to the shore and fading as they arrive, two at a time, not all
    // along the shore at once; and a soft froth at the water's edge.
    float d = vShore;
    float delay = waterNoise(p * 0.5) * 0.9;
    float waves = 0.0;
    for (int k = 0; k < 2; k++) {
        float phase = fract(t * ${POND_SHIMMER.foam.speed.toFixed(3)} + delay + float(k) * 0.5);
        float at = mix(${POND_SHIMMER.foam.far.toFixed(3)}, ${POND_SHIMMER.foam.near.toFixed(3)}, phase);
        float crest = 1.0 - smoothstep(0.0, ${POND_SHIMMER.foam.width.toFixed(3)} + fwidth(d), abs(d - at));
        waves = max(waves, crest * smoothstep(0.0, 0.3, phase) * (1.0 - smoothstep(0.65, 1.0, phase)));
    }
    waves *= smoothstep(0.25, 0.5, waterNoise(p * 1.4 + vec2(t * 0.1, 0.0)));
    float froth = 1.0 - smoothstep(${POND_SHIMMER.foam.near.toFixed(3)}, ${POND_SHIMMER.foam.near.toFixed(3)} + 0.25, d + (waterNoise(p * 2.2 + t * 0.15) - 0.5) * 0.25);

    float swell = sin(p.x * 0.35 + p.y * 0.25 + t * 0.4);
    // Refract a second set of broad waves under the wind streaks.
    float caustic = abs(sin(p.x * 2.5 + swell + t * 0.6) + sin(p.y * 3.3 + delay * 3.0 - t * 0.9));
    diffuseColor.rgb += vec3(0.0, 0.056, 0.065) * (1.0 - smoothstep(0.0, 0.32, caustic));
    diffuseColor.rgb *= 1.0 + swell * 0.07;
    float white = max(streak * ${POND_SHIMMER.streak.toFixed(3)}, max(waves, froth * 0.5) * ${POND_SHIMMER.foam.strength.toFixed(3)});
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), white);
}
`;

/** The parts of three's `onBeforeCompile` parameters the patch touches. */
interface ShaderSource {
    readonly uniforms: Record<string, IUniform>;
    vertexShader: string;
    fragmentShader: string;
}

export function patchWaterShader(shader: ShaderSource): void {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
        .replace(
            WATER_ANCHORS.vertexDeclarations,
            `${WATER_ANCHORS.vertexDeclarations}\n${VARYING}\nattribute float ${SHORE_DISTANCE_ATTRIBUTE};`,
        )
        .replace(WATER_ANCHORS.vertexPosition, `${WATER_ANCHORS.vertexPosition}\n${PASS_POSITION}`);
    shader.fragmentShader = shader.fragmentShader
        .replace(
            WATER_ANCHORS.fragmentDeclarations,
            `${WATER_ANCHORS.fragmentDeclarations}\n${VARYING}\nuniform float waterTime;\n${SURFACE}`,
        )
        .replace(WATER_ANCHORS.fragmentColor, `${WATER_ANCHORS.fragmentColor}\n${STREAKS}`);
}

export function createWaterMaterial(): MeshStandardMaterial {
    const material = new MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.2,
        metalness: 0.05,
    });
    material.onBeforeCompile = patchWaterShader;
    material.customProgramCacheKey = () => "pond-water";
    return material;
}
