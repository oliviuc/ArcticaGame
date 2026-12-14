# Workflow

## Before a task

- Read `docs/FEATURES.md`, plus `docs/ARCHITECTURE.md` or `docs/GAME_DESIGN.md` if relevant. Open only the files the task needs, look for code to reuse, and consider effects on other features.
- Load the project skill for each area the task touches. Always load it when:
    - the game store's shape changes (any slice field) → `persistence`: it changes the save format
    - a model, texture, icon or sound is added or replaced → `assets`: the licence check and `public/ASSETS.md` entry are mandatory
    - a dependency is added or an engine library is wired in → `adding-libraries`

## During

Make the smallest coherent change. Reuse what exists, keep public contracts, and don't refactor unrelated code.

## Done means

- It does what was asked and follows the architecture.
- `npx tsc --noEmit`, `npm run lint`, the affected tests and `npm run format` were **actually run** and pass (`npm run build` for config or dependency changes). Lint and format only the changed files where possible (`npx eslint <paths>`, `npx prettier --write <paths>`).
- Gameplay changes were checked in the running app, or I say they weren't.

## Testing scope (fast and isolated)

Test what the change touches, not the whole game: full runs are slow and expensive.

- **Unit tests:** run only the changed feature's tests and the tests of code that imports it (`npx vitest run src/game/features/<feature> src/game/content`). Content or balance changes also run `content.test.ts` and `src/game/root/level1.playthrough.test.ts`.
- **Browser tests:** run only the specs or cases that cover the change (`npx playwright test -g "<case name>"`). Run the whole e2e suite only for changes that cross features (store shape, game loop, root, HUD layout), or when asked.
- **Performance checks:** run `npm run perf` (needs `npm run dev`, about two minutes) when a change touches rendering, materials, lighting, the frame loop or per-frame code. It fails when a budget in `docs/PERFORMANCE.md` is exceeded.
- **Visual checks:** one or two targeted screenshots of the changed thing, set up directly through the dev-only `window.__arcticGame` handle (set the state, place the player beside it) instead of playing up to it. Crop to the area that changed.
- Don't repeat a run whose inputs haven't changed since it last passed. Say which checks were skipped as out of scope.
- Docs are updated in the same change (`docs/FEATURES.md` for any public API change) and obsolete code is removed.
- The report lists changed files, decisions, what was verified and known limitations.

## Docs

`docs/ARCHITECTURE.md` (structure and decisions), `docs/FEATURES.md` (features and public APIs), `docs/GAME_DESIGN.md` (gameplay spec), `docs/PERFORMANCE.md` (budgets and measurements). Document contracts and the reasons behind decisions, not code. Delete outdated text.

## Git and approvals

- **Never switch, create or delete a branch unless asked.** Work and commit on the branch that is checked out, `main` included. If a change seems to deserve its own branch, say so and wait.
- Commit only when asked, with focused, descriptive commits. Never commit secrets.
- **Ask first** before major architectural migrations, replacing a stack technology, or switching to WebGPU.
