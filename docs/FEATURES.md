# Features

Index of every gameplay feature and its public API. Read this before starting any task, and update it in the same change as the feature.

_No features yet._

## Entry template

```md
### <feature> (`src/game/features/<feature>/`)

Responsibility: one or two sentences.

Public API (`index.ts`):

- Commands: `doThing(game, args) → Result`
- Queries: `getThing(state, id)`
- Events emitted: `thingHappened { id }`

Depends on: core/loop, features/economy
Saved data: slice `<feature>` in the game store (schema v1)
```
