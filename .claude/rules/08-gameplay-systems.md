# Gameplay systems

- Build shared mechanics once (movement, inventory, production, resource transfer). Buildings with the same mechanics differ only by data.
- Workers are explicit **state machines** (`idle | walking | working | carrying`), not boolean flags.
- Keep **task assignment** (who does what) separate from **task execution**.
- Economy transactions are **atomic**: validate everything, then apply all changes, or apply none and return a typed failure.
- Inventories never go negative or over capacity; all transfers go through one function.
- Gameplay never waits on animations. The simulation decides outcomes; animations only show them.
