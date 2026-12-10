@AGENTS.md

# Arctic Typhoon

A mobile-first, 3D, top-down-ish arctic typhoon game. Next.js + Three.js (via React Three Fiber).

Project rules live in `.claude/rules/`, one file per rule, loaded automatically:

- `01-stack.md`: core engine table and approved libraries
- `02-library-first.md`: add libraries as needs arise, never reinvent the wheel
- `03-mobile-first.md`: 600px column, touch controls
- `04-performance.md`: 60fps budget
- `05-architecture.md`: folder layout and state rules
- `06-code-conventions.md`: TypeScript and asset conventions
- `07-workflow.md`: verification steps
- `08-engine-systems.md`: what bitECS, Rapier, Recast and three-mesh-bvh each own
- `09-rendering.md`: WebGL2 now, WebGPU migration policy

Add a new rule as a new numbered file in that folder and list it here.
