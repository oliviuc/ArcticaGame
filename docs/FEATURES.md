# Features

Index of every gameplay feature and its public API. Read this before starting any task, and update it in the same change as the feature.

Conventions used below:

- Commands take the `Game` (`src/game/state/game.ts`) and change state. Queries take `GameState` (store data) or `Game` (when they need per-step world data).
- Systems are `(game, dt) => void`. They run once per fixed step in the order listed in `src/game/root/createGame.ts` (`SYSTEMS`).
- Shared types live in `src/game/state/`: `GameState` (saved store slices), `GameWorld` (mutable per-step data), `GameEvents`.
- `render/` and `ui/` components are mounted only by `src/game/root/` and are not part of `index.ts`.

## Level 1: Fishing Business

### inventory (`src/game/features/inventory/`)

Responsibility: every resource container (player bag, storage, booths, workers). Counts never go negative or over capacity, and all moves go through one transfer function.

Public API:

- Commands: `addResource(game, inv, resource, n) → Result`, `removeResource(...) → Result`, `transferResource(game, from, to, resource, n) → Result` (atomic), `stepTransferStream(game, timer, dt, interval, from, to, resource)` (one unit per interval; returns a reused `{ timer, moved, blocked }`)
- Queries: `getInventory`, `getCount`, `getFreeSpace` (state), `countOf`, `totalOf`, `freeSpaceOf` (inventory), `createInventory`
- Events: `resourceTransferred { from, to, resource, amount }`
- Render: `TransferFx` (pooled flying fish for transfers and catches)

Depends on: core

### economy (`src/game/features/economy/`)

Responsibility: all money. The wallet (the only spendable money) and cash piles, where businesses drop what they earn until the player walks over them. Every move is all-or-nothing, so money is never created, lost or credited twice. Reusable: a new business gets a `CASH_PILES` entry (`content/cashPiles.ts`) and calls `depositCash`.

- Commands: `depositCash(game, pile, amount) → Result<"invalid_amount">` (income: pile and `totalEarned` grow, wallet doesn't), `collectCash(game, pile, amount) → Result<"invalid_amount" | "insufficient_cash">` (pile → wallet in one update), `spendMoney(game, amount) → Result<"invalid_amount" | "insufficient_funds">`, `earnMoney(game, amount)` (straight to the wallet: tools, tests, future rewards)
- Queries: `getMoney(state)` (wallet), `getPileCash(state, pile)`, `getUncollectedCash(state)`
- System: `cashCollectionSystem` (walking within `BALANCE.cash.collectRadius` of a pile collects everything it held at that moment, a steady amount per step over 0.35–1.2 s, finishing even if the player walks on)
- Events: `cashDeposited { pile, amount }`, `cashCollected { pile, amount, remaining }`
- Render/UI: `CashPiles` (bundle stack + amount per pile), `CashFx` (bills dropping onto piles, flying to the player, flying into pads), `MoneyPopups` (+10 over booths, ✓ on pads), `ui/MoneyCounter`. Visual limits and speeds: `render/cashRenderConfig.ts`

Depends on: player

### terrain (`src/game/features/terrain/`)

Responsibility: walkable area. Buildings are axis-aligned obstacle boxes and the pond (`MAP.pond.shore`) is a convex polygon; movers are pushed out of both and kept inside the map bounds.

- Commands: `addObstacle(game, box)`
- Queries: `boxAround(x, z, halfWidth, halfDepth)`, `constrainToTerrain(game, mover, radius)`, `distanceFromPond(x, z)` (negative over the water), `POND_WATER_Y` (render: height of the water surface)
- Render: `Terrain` (snow with the pond cut out, roads, snowy rock cliff walls just outside `MAP.bounds` (built from the bounds in `render/sceneryLayout.ts`; nothing grows beyond them), decor), `Pond` (sunken water, ice wall, floes, swimming fish; shape and colours in `render/pondVisuals.ts`), `BaseCabin` (see-through around the player)

Depends on: core, content

### player (`src/game/features/player/`)

Responsibility: the player character's movement and activity (`idle | walking | fishing | working`).

- Commands: `setMoveIntent(game, x, z)` (unit circle, from joystick or keys)
- Queries: `isPlayerWithin(game, point, radius)`, `PLAYER_INVENTORY`
- Helpers for interaction systems: `markPlayerBusy(game, activity)`, `facePlayerTowards(game, point)`
- System: `playerMovementSystem`
- Render/UI: `PlayerCharacter`, `CameraRig` (+ `CAMERA_FOV`), `ui/Joystick`, `ui/useKeyboardMovement`, `ui/CarriedResources` (one HUD row per resource in content, shown only while carried, icon from `RESOURCE_VISUALS`)

Depends on: terrain

### gathering (`src/game/features/gathering/`)

Responsibility: the shared gathering mechanic (one unit per interval into an inventory, sources never run out) and the player's automatic fishing, which only runs while they stand still. Every spot (`content/gatherSpots.ts`: where the gatherer stands and the `source` they face) belongs to one fisherman; the player fishes at any spot whose fisherman isn't hired yet.

- Commands: `stepGathering(game, spot, inventory, progress, dt, interval)` (used by the player and fishermen)
- Queries: `GATHER_SPOT_IDS` (content order = nearest the market first), `isGatherSpotFree(state, spot)`, `findFreeGatherSpot(state)` (first free spot, or null once all are taken), `getPlayerFishingSpot(game)`, `getPlayerCatchProgress(game)`
- System: `playerGatheringSystem`
- Events: `resourceGathered { spot, inventory, resource }`, `inventoryFull { inventory }` (once per stay)
- Render: `FishingSpots` (docks with rod, barrel and ice ring, line and bobber while someone fishes, a pad on each free dock; the ice ring of whoever fishes there (player or fisherman) refills with their catch progress; dock layout in `render/dockLayout.ts`)

Depends on: inventory, player, terrain (render only). Reads `state.staff.hired` directly to know which spots are taken, because staff depends on gathering.

### storage (`src/game/features/storage/`)

Responsibility: the shared fish store (capacity 100) and its two player pads: drop (player → storage) and take (storage → player), one fish per 0.1 s after a short dwell.

- Queries: `STORAGE_INVENTORY`, `STORAGE_CAPACITY`, `getStorageSlot("gatherer" | "seller", index)`, `getStoragePadPosition(pad)`
- System: `storageSystem`
- Render: `StorageYard`

Depends on: inventory, player

### marketplace (`src/game/features/marketplace/`)

Responsibility: booths (built set, positions, stock) and who operates them. The player restocks and operates a booth by standing behind its counter.

- Commands: `buildBooth(game, booth) → Result<"already_built">`, `setBoothStaffed(game, booth)`, `setSellerPresent(game, booth, present)`, `addBuiltBoothObstacles(game)`
- Queries: `isBoothBuilt(state, booth)`, `isBoothOperated(game, booth)`, `isBoothOpen(game, booth)`, `getBoothPoints(booth)` (counter, operator, front, exitLane), `getQueueSlotZ(booth, index)`, `getBoothRuntime(game, booth)`, `boothInventoryId(booth)`, `BOOTH_CAPACITY`
- System: `marketplaceSystem`
- Render: `Booths`

Depends on: inventory, player, terrain

### customers (`src/game/features/customers/`)

Responsibility: a fixed pool of 20 customers who walk in, queue (max 5 per booth), buy 1–3 fish over 1 s per transaction when the booth is operated, and leave. Payments go to the booth's cash pile (`depositCash`), not the wallet. Partial sales happen when stock runs short; customers never get angry. Spawn rate rises with built booths.

- Queries: `chooseBooth(game)`, `isBoothServing(game, booth)`, `getServeProgress(game, booth)`, `countActiveCustomers(game)`
- System: `customersSystem`
- Events: `saleCompleted { booth, customerSlot, quantity, money }`
- Render: `Customers`

Depends on: marketplace, inventory, economy

### staff (`src/game/features/staff/`)

Responsibility: hired employees as explicit state machines.

- Fisherman: `walkingToSpot → gathering → walkingToStorage → depositing → (waitingForSpace)`. Permanent; waits when storage is full. Four of them, each with its own dock (furthest from the market first) and unloading slot on the storage's west side.
- Salesperson: `walkingToBooth → selling ⇄ restocking`, and when stock is at or below the threshold, finishes the current customer, then `walkingToStorage → collecting / waitingAtStorage`. Waits instead of shuttling when storage is empty.
- Commands: `hireWorker(game, worker) → Result<"already_hired">` (walks in from the cabin door), `restoreWorkers(game)` (after loading)
- Queries: `isWorkerHired(state, worker)`, `getWorkerEntity(game, worker)`, `workerInventoryId(worker)`
- System: `staffSystem`
- Render: `Workers`

Depends on: marketplace, inventory, gathering, storage, customers

### progression (`src/game/features/progression/`)

Responsibility: milestones and level completion (all booths built and all employees hired).

- Queries: `isMilestoneReached(state, milestone)`, `isFishingBusinessComplete(state)`, `getFishingBusinessProgress(state)` (0..1)
- System: `progressionSystem` (sets `levelComplete` once)
- Events: `levelCompleted { level }`
- UI: `ui/LevelBadge`, `ui/LevelCompleteToast`

Depends on: marketplace, staff

### purchases (`src/game/features/purchases/`)

Responsibility: in-world purchase pads. Standing on an available pad pays gradually (a full price drains in ~1.6 s); partial payments are saved; it never deducts more than the remaining cost or more than the player has. Completing a purchase applies its effect (build a booth or hire a worker).

- Commands: `payTowardsPurchase(game, purchase, amount) → Result<"invalid_amount" | "unavailable" | "overpay" | "insufficient_funds">`
- Queries: `PURCHASE_IDS`, `getPaid`, `getRemainingCost`, `isPurchaseComplete`, `isPurchaseAvailable` (state)
- System: `purchasesSystem`
- Events: `purchasePaid { purchase, amount }`, `purchaseCompleted { purchase }`
- Render: `PurchasePads`

Depends on: economy, marketplace, player, progression, staff

### tutorial (`src/game/features/tutorial/`)

Responsibility: in-world guidance: catch fish → sell → collect the cash → hire a fisherman → hire a salesperson. The step is saved. "Fish" always points at the free dock nearest the market.

- Queries: `getTutorialHintStep(state)` (the step whose hint shows, null once done; the UI translates it), `getTutorialTarget(state)` (where the guide arrow points)
- System: `tutorialSystem`
- Render/UI: `GuideArrow`, `ui/TutorialHint`

Depends on: economy, gathering, inventory, marketplace, player, purchases, staff, storage

### persistence (`src/game/features/persistence/`)

Responsibility: the versioned save format (rules: `.claude/skills/persistence/SKILL.md`).

- `createSave(state) → CurrentSave`, `parseSave(json) → { ok, save } | { ok: false, reason }`, `restoreState(save, fresh) → GameState`, `SAVE_VERSION`
- Version 2 adds `economy.cash` (uncollected money per pile); version 1 saves migrate with empty piles

Depends on: content only

## Game root (`src/game/root/`)

Not a feature; composes them.

- `createGame({ seed, save })`, `stepGame(game, dt)`, `SYSTEMS`, `createNewGameState()`
- `simulate.ts`: `advanceSeconds(game, s)`, `placePlayer(game, point)` (tests and tools)
- `gameRuntime.ts`: fixed-step loop, render clock and autosave (every 3 sim seconds, on page hide, and on unmount)
- `saveStorage.ts`: localStorage access with typed results (save, plus the sound and language device settings); `gameSounds.ts`: event → sound, with every sound's file, volume, throttle, voice cap, pitch jitter and streak in one table, and `playUi(id)` for menu feedback (`UI_SOUNDS`)
- `GameMenu.tsx`: top-right menu (sound, language, restart with confirmation). The root pauses the canvas while it is open; restart stops saving, clears the save and reloads behind a fading loading screen
- `debugHandle.ts`: dev-only `window.__arcticGame` (`advance`, `placePlayer`, `move`, `grantMoney`, `reset`) used by Playwright

## Text and languages (`src/game/core/i18n/i18n.ts`)

Not a feature; the i18next setup every UI and world label uses. Catalogs: `src/game/content/locales/en.ts` (reference, defines `Messages`) and `ru.ts` (must match it; a unit test also checks keys and `{{placeholders}}`).

- `useTranslation()` (re-exported from react-i18next; importing it from here guarantees the instance is initialised), `i18n` (for `i18n.t` and `i18n.language` inside `useFrame`)
- `LANGUAGES` / `LANGUAGE_IDS` / `Language`, `isLanguage`, `detectLanguage(navigator.languages)`, `getLanguage()`, `setLanguage(language)` (synchronous), `useLanguage()`
- `formatNumber(value)`: whole number with the current language's grouping. Labels that write text in `useFrame` also compare `i18n.language`, so they rewrite on a language change
- Adding a language: a catalog typed `Messages` plus an entry in `LANGUAGES`

## See-through buildings (`src/game/core/render/seeThrough.ts`)

Not a feature; a rendering helper. When a building hides most of the player, a soft round cut opens in it around them: only its outer surface is drawn there, at 20%, over what is behind the building. Its insides never show.

- `MergedProps` takes `seeThrough` to opt a building in (cabin, storage shelter, booth shelters); it renders `SeeThroughMeshes`, which measures every frame how much of the player the building hides and draws the depth pass only while the cut is open
- `ResourceStack` takes `insideSeeThrough` for stock kept inside such a building (the storage pile), so the cut never shows it; other meshes can use `getSeeThroughContentsMaterial(material)` with render order `SEE_THROUGH_RENDER_ORDER.contents`
- `setSeeThroughTarget(x, z)`: called every frame by `CameraRig` with the interpolated player position
- Lower level: `createSeeThroughBuilding(parts)` (one building's materials, triangle BVHs and how open its cut is), `hiddenShare` (0-1 of the player's body hidden), `updateSeeThrough`, `getSeeThroughDepthMaterial()`
- Look and timing: `SEE_THROUGH` (radius, feather, opacity, body points tested, hidden share where it starts and fully opens, speed)
