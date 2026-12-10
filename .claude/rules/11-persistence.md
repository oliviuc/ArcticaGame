# Persistence

- Save serializable gameplay data only, as `{ schemaVersion, savedAt, data }`.
- Changing the save shape means a new `schemaVersion` plus a tested migration.
- Validate saves after loading. A corrupt save is kept as a backup and reported to the player, never silently deleted or overwritten.
- Use stable ids, never array indexes or ECS entity ids.
- Dev and production saves use separate key prefixes (`arctica:dev:` / `arctica:prod:`).
- Save on meaningful events (debounced), every ~30 s, and when the page is hidden. Never per frame.
