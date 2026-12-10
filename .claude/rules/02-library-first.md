# Library-first: add libraries as we need them

This app is built on libraries. Never reinvent the wheel for physics, collision, animation, pathfinding, particles, audio, tweening, UI, input, water/weather effects, or asset loading.

## When a need appears

1. **Check what we already have** (`01-stack.md`, `package.json`, drei helpers, three examples) and use it if it fits.
2. **If not, find an established library** (actively maintained, TypeScript types, works with three/R3F, reasonable bundle size for mobile) and **install it as part of the task**. Don't wait to be asked, and don't hand-roll a weaker version.
3. **Tell the user** in the same reply: what was added, why, its size/maintenance status, and the alternative considered.
4. **Record it**: add it to `01-stack.md` (or the relevant rule file) with its one-line job, so the stack doc stays accurate.

## Guardrails

- We do **not** pre-install libraries "just in case". Add one when the feature that needs it is being built.
- Hand-write only glue and game-specific logic (rules, balance, tuning, how systems connect).
- Prefer one library per job. Don't add a second physics, animation or state library.
- Check mobile cost first: bundle size (prefer tree-shakeable), WASM weight, per-frame CPU. Lazy-load heavy ones (`dynamic` / dynamic `import`) when they aren't needed at startup.
- Swapping or removing a core engine library (`01-stack.md` table) still needs the user's approval. Adding a new one for a new need does not.

## Typical picks to reach for (examples, verify before using)

- Animation/tweens: drei `useAnimations` for GLTF clips, a tween lib such as `@tweenjs/tween.js` or `motion` for UI/values.
- Particles/VFX: drei `Sparkles`/`Trail`, or `three.quarks` for heavier effects.
- Audio: `howler` or drei `PositionalAudio`.
- Camera: drei `CameraControls`/`CameraShake`.
- Debug: `leva` for tuning, `r3f-perf` for performance, Rapier `<Physics debug>`.
