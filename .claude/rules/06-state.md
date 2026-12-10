# State

Each piece of gameplay data has **one owner**:

| Data                                                     | Lives in                                                                                             |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Discrete gameplay state (resources, buildings, upgrades) | One `zustand/vanilla` **game store**, one slice per feature, written only by that feature's commands |
| Per-frame data (positions, progress, timers)             | Mutable data owned by the simulation                                                                 |
| UI-only state (open panel, tab)                          | UI store                                                                                             |
| Three.js objects                                         | Rendering components and refs                                                                        |

- The UI never writes gameplay state directly; it calls commands.
- Gameplay state is JSON-serializable: no Three.js objects, classes or functions.
- Derive values (totals, "can afford") with selectors instead of storing them.
- Subscribe to narrow selectors only. Never set state inside `useFrame`; per-frame visuals use refs.
