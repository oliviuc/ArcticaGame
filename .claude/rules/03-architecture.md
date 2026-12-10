# Architecture

Folder map and decision log: `docs/ARCHITECTURE.md`.

## Layers

- **Simulation**: gameplay rules and state in pure TypeScript. Never imports React, Three.js, Next.js or the DOM, so it runs and is tested in Node.
- **Rendering**: R3F components that draw simulation state. They never decide gameplay.
- **Interface**: DOM HUD and menus. Reads through Zustand selectors and acts through feature commands.
- **Persistence**: saves and loads serializable state.
- **App shell** (`src/app/`): Next.js routing and the mount point only.

Dependencies go one way: app → game root → features → core and content. No circular imports.

## Features

- Each gameplay domain gets `src/game/features/<feature>/`.
- `index.ts` is its **public API**. Other code imports only that, never internal files.
- Rendering components go in `render/`, interface components in `ui/`. Only the game root (`src/game/root/`) mounts them.
- A feature never changes another feature's state. It calls that feature's API.
- Talk via **direct typed calls** by default. Use typed **events** only when the sender shouldn't know who reacts, and never chain events; a multi-step flow is one explicit function.
- Mechanics used by several features are built once: generic ones in `src/game/core/`, others in one owning feature.

## Don't

- Create empty folders or stubs for hypothetical features.
- Add abstraction layers without a current second user.
- Add backend services or extra apps without approval.
