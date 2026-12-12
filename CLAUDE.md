@AGENTS.md

# Arctic Typhoon

Mobile-first 3D top-down game. Next.js 16 + React Three Fiber (Three.js, WebGL 2), played in a max-600px column.

## Before any task

Read `docs/FEATURES.md` and follow `.claude/rules/04-workflow.md`.

## Rules and skills

- `.claude/rules/`: strict rules, always loaded. When rules conflict, `00-priorities.md` decides.
- `.claude/skills/`: project know-how per area (feature architecture, simulation, content, performance, mobile UI, assets, persistence, libraries), loaded when a task touches that area.

## Commands

`npm run dev` · `npm run build` · `npm run lint` · `npx tsc --noEmit` · `npm run format` · `npm run perf` (performance budgets; needs the dev server)
