---
name: persistence
description: Save/load rules for Arctic Typhoon. Covers the versioned save format, zod validation, migrations, restoring saves against current content, storage failures and when to save. Use when changing the game store's shape (adding, renaming or removing any slice field), the save format or migrations, save/load or autosave code, or anything written to localStorage.
---

# Persistence

Save/load lives in `src/game/features/persistence/` (format, validation, restore) and `src/game/root/storage/saveStorage.ts` (localStorage).

- **Save only discrete gameplay state** (the zustand store). Never save `GameWorld` (positions, timers, queues); it is rebuilt from the saved state on load.
- **Versioned format.** Every save has `version`. Changing the shape means a new schema, a bumped `SAVE_VERSION` and a migration from the previous version. Never edit an existing migration or schema.
- **Validate before use.** Raw JSON goes through `parseSave` (zod). A missing, corrupt or newer save starts a new game with a console warning; it never crashes the game.
- **Content wins over the save.** `restoreState` drops unknown ids, clamps counts to content capacities and payments to content costs, and re-applies the effect of every completed purchase. Balance changes therefore apply to old saves.
- **Storage failures are results, not exceptions.** Quota errors or private mode just skip the save.
- **When to save:** every few simulation seconds (`BALANCE.autosaveInterval`), when the page is hidden, and on unmount. Nothing else writes to storage, except device settings (sound, language) under their own keys.
- Add a `persistence.test.ts` case for every new field and migration.
