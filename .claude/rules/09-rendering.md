# Rendering: WebGL2 now, WebGPU later

- Current renderer is **WebGL2** (`WebGLRenderer`). It is required by `@react-three/postprocessing` and the drei effects we use.
- WebGPU is a goal, not the default. It means `three/webgpu` `WebGPURenderer` (which falls back to WebGL2 itself), TSL node materials, and three's built-in node post-processing in place of `@react-three/postprocessing`.
- **Do not switch the renderer without asking.** The switch is a deliberate migration: custom shaders must be TSL and post effects must be redone.
- Until then, write shaders and materials in a way that stays portable. Prefer built-in materials and drei helpers over raw `ShaderMaterial` GLSL.
