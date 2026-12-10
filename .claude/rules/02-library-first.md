# Library-first

Don't reinvent the wheel: physics, collision, animation, pathfinding, particles, audio, tweening, input, validation, storage and asset loading come from established libraries. Hand-write only glue and game-specific logic.

When a feature needs something we don't have:

1. Check the stack, drei and three examples first.
2. Otherwise pick a maintained, typed, mobile-friendly library and **install it as part of the task**.
3. Tell the user what was added and why, and add it to `01-stack.md`.

Guardrails: nothing installed "just in case"; one library per job; check bundle size and lazy-load heavy ones. Adding a library for a new need is fine; replacing or removing a stack library needs approval.
