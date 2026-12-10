# Code quality

## Files

- Descriptive, searchable names: `productionSystem.ts`, `BuildingMarker.tsx`. Components `PascalCase.tsx`, other modules `camelCase.ts`, tests `name.test.ts` beside the file.
- One responsibility per file, ~100–300 lines. Review files over 400 lines, but don't split cohesive code just for the count.
- No grab-bag `utils.ts` / `helpers.ts` / `manager.ts`. No duplicate implementations; search first.
- Named exports (default only where Next.js requires it). Imports use `@/…`, or `./` within the same folder. A feature's `index.ts` is the only barrel file allowed.

## TypeScript and errors

- `strict` + `noUncheckedIndexedAccess`. No `any`, no `@ts-ignore`, no `eslint-disable` to pass a build. Use `as` only right after validating data.
- No empty `catch`. Expected failures (can't afford, invalid placement) are typed results, not exceptions.

## Tests (Vitest)

- Test gameplay calculations and state transitions: economy, inventory, production, upgrades, worker states, save migrations, content integrity.
- Add a regression test for significant bug fixes. Never skip or weaken a test to make it pass.

## Formatting

Prettier, 4-space indent. Run `npm run format` before finishing.
