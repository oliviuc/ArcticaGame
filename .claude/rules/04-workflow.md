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
- `npx tsc --noEmit`, `npm run lint`, tests and `npm run format` were **actually run** and pass (`npm run build` for config or dependency changes).
- Gameplay changes were checked in the running app, or I say they weren't.
- Docs are updated in the same change (`docs/FEATURES.md` for any public API change) and obsolete code is removed.
- The report lists changed files, decisions, what was verified and known limitations.

## Docs

`docs/ARCHITECTURE.md` (structure and decisions), `docs/FEATURES.md` (features and public APIs), `docs/GAME_DESIGN.md` (gameplay spec), `docs/PERFORMANCE.md` (budgets and measurements). Document contracts and the reasons behind decisions, not code. Delete outdated text.

## Git and approvals

- Commit only when asked, with focused, descriptive commits. Branch first for substantial changes. Never commit secrets.
- **Ask first** before major architectural migrations, replacing a stack technology, or switching to WebGPU.
