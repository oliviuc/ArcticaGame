# Engine systems

Each core library has one job. Don't use one to do another's job.

- **bitECS**: source of truth for simulation entities (units, projectiles, pickups, enemies). Components are typed-array SoA data. Systems are plain functions run once per frame in a fixed order from one game loop. Don't put per-entity state in React components or zustand.
- **Rapier**: physics bodies and collision events. Use `@react-three/rapier` for static scenery and the player. For many dynamic entities, create bodies from ECS systems and keep an entity-to-body map instead of one React component per body.
- **Recast Navigation**: build the navmesh once per level (`@recast-navigation/three` generators, in a worker if it is slow), then query paths and crowd agents from AI systems. Initialise the WASM once (`init()` from `@recast-navigation/core`) before use.
- **three-mesh-bvh**: use for raycasts and spatial queries against static meshes (ground picking, line of sight, projectile hits on terrain). Build the BVH once at load (`computeBoundsTree`), never per frame. Use it for navmesh input geometry too.
- **React/R3F** renders what the ECS says. React components read ECS data in `useFrame`; they don't own gameplay state.
- WASM libraries (Rapier, Recast) must be initialised on the client only, inside the `ssr: false` client boundary.
