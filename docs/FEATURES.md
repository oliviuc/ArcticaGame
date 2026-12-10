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

Responsibility: money. Spending is all-or-nothing.

- Commands: `earnMoney(game, amount)`, `spendMoney(game, amount) → Result<"invalid_amount" | "insufficient_funds">`
- Queries: `getMoney(state)`
- Render/UI: `MoneyPopups` (+$ over booths), `ui/MoneyCounter`

Depends on: core

### terrain (`src/game/features/terrain/`)

Responsibility: walkable area. Buildings are axis-aligned obstacle boxes; movers are pushed out of them and kept inside the map bounds.

- Commands: `addObstacle(game, box)`
- Queries: `boxAround(x, z, halfWidth, halfDepth)`, `constrainToTerrain(game, mover, radius)`
- Render: `Terrain` (ground, lake, roads, forest, decor), `BaseCabin`

Depends on: core, content

### player (`src/game/features/player/`)

Responsibility: the player character's movement and activity (`idle | walking | fishing | working`).

- Commands: `setMoveIntent(game, x, z)` (unit circle, from joystick or keys)
- Queries: `isPlayerWithin(game, point, radius)`, `PLAYER_INVENTORY`
- Helpers for interaction systems: `markPlayerBusy(game, activity)`, `facePlayerTowards(game, point)`
- System: `playerMovementSystem`
- Render/UI: `PlayerCharacter`, `CameraRig` (+ `CAMERA_FOV`), `ui/Joystick`, `ui/useKeyboardMovement`, `ui/CarryCounter`

Depends on: terrain

### gathering (`src/game/features/gathering/`)

Responsibility: the shared gathering mechanic (one unit per interval into an inventory, sources never run out) and the player's automatic fishing.

- Commands: `stepGathering(game, spot, inventory, progress, dt, interval)` (used by the player and fishermen)
- Queries: `getPlayerCatchProgress(game)`, `SOURCE_OFFSET_Z`
- System: `playerGatheringSystem`
- Events: `resourceGathered { spot, inventory, resource }`, `inventoryFull { inventory }` (once per stay)
- Render: `FishingSpots`

Depends on: inventory, player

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

Responsibility: a fixed pool of 20 customers who walk in, queue (max 5 per booth), buy 1–3 fish over 1 s per transaction when the booth is operated, and leave. Partial sales happen when stock runs short; customers never get angry. Spawn rate rises with built booths.

- Queries: `chooseBooth(game)`, `isBoothServing(game, booth)`, `getServeProgress(game, booth)`, `countActiveCustomers(game)`
- System: `customersSystem`
- Events: `saleCompleted { booth, customerSlot, quantity, money }`
- Render: `Customers`

Depends on: marketplace, inventory, economy

### staff (`src/game/features/staff/`)

Responsibility: hired employees as explicit state machines.

- Fisherman: `walkingToSpot → gathering → walkingToStorage → depositing → (waitingForSpace)`. Permanent; waits when storage is full.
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

Responsibility: in-world guidance: catch fish → sell → hire a fisherman → hire a salesperson. The step is saved.

- Queries: `getTutorialHint(state)`, `getTutorialTarget(state)` (where the guide arrow points)
- System: `tutorialSystem`
- Render/UI: `GuideArrow`, `ui/TutorialHint`

Depends on: inventory, marketplace, player, purchases, staff, storage

### persistence (`src/game/features/persistence/`)

Responsibility: the versioned save format (rules: `.claude/rules/13-persistence.md`).

- `createSave(state) → CurrentSave`, `parseSave(json) → { ok, save } | { ok: false, reason }`, `restoreState(save, fresh) → GameState`, `SAVE_VERSION`

Depends on: content only

## Game root (`src/game/root/`)

Not a feature; composes them.

- `createGame({ seed, save })`, `stepGame(game, dt)`, `SYSTEMS`, `createNewGameState()`
- `simulate.ts`: `advanceSeconds(game, s)`, `placePlayer(game, point)` (tests and tools)
- `gameRuntime.ts`: fixed-step loop, render clock and autosave (every 3 sim seconds, on page hide, and on unmount)
- `saveStorage.ts`: localStorage access with typed results; `gameSounds.ts`: event → sound
- `debugHandle.ts`: dev-only `window.__arcticGame` (`advance`, `placePlayer`, `move`, `grantMoney`, `reset`) used by Playwright
