# Features

Index of every gameplay feature and its public API. Read this before starting any task, and update it in the same change as the feature.

Conventions used below:

- Commands take the `Game` (`src/game/state/game.ts`) and change state. Queries take `GameState` (store data) or `Game` (when they need per-step world data).
- Systems are `(game, dt) => void`. They run once per fixed step in the order listed in `src/game/root/createGame.ts` (`SYSTEMS`).
- Shared types live in `src/game/state/`: `GameState` (saved store slices), `GameWorld` (mutable per-step data), `GameEvents`.
- Every content table has an id list in content order (`BOOTH_IDS`, `WORKER_IDS`, `RESOURCE_IDS`, `GATHER_SPOT_IDS`, `CASH_PILE_IDS`, `PURCHASE_IDS`); loop over those instead of `Object.keys`.
- `render/` and `ui/` components are mounted only by `src/game/root/` and are not part of `index.ts`.

## Level 1: Fishing Business

### inventory (`src/game/features/inventory/`)

Responsibility: every resource container (player bag, storage, booths, workers). Counts never go negative or over capacity, and all moves go through one transfer function.

Public API:

- Commands: `addResource(game, inv, resource, n) → Result`, `removeResource(...) → Result`, `transferResource(game, from, to, resource, n) → Result` (atomic), `setCapacity(game, inv, capacity) → Result<"invalid_amount" | "below_contents">` (upgrades), `stepTransferStream(game, timer, dt, interval, from, to, resource)` (one unit per interval; returns a reused `{ timer, moved, blocked }`)
- Queries: `getInventory`, `getCount`, `getFreeSpace` (state), `createInventory`, `boothInventoryId(booth)`, `workerInventoryId(worker)` (the inventory id of a booth or employee)
- Events: `resourceTransferred { from, to, resource, amount }`
- Render: `TransferFx` (pooled flying fish for transfers and catches)

Depends on: core

### economy (`src/game/features/economy/`)

Responsibility: all money. The wallet (the only spendable money) and cash piles, where businesses drop what they earn until the player walks over them. Every move is all-or-nothing, so money is never created, lost or credited twice. Reusable: a new business gets a `CASH_PILES` entry (`content/cashPiles.ts`) and calls `depositCash`.

- Commands: `depositCash(game, pile, amount) → Result<"invalid_amount">` (income: pile and `totalEarned` grow, wallet doesn't), `collectCash(game, pile, amount) → Result<"invalid_amount" | "insufficient_cash">` (pile → wallet in one update), `spendMoney(game, amount) → Result<"invalid_amount" | "insufficient_funds">`, `earnMoney(game, amount)` (straight to the wallet: tools, tests, future rewards)
- Queries: `getMoney(state)` (wallet), `getTotalEarned(state)`, `getPileCash(state, pile)`, `getUncollectedCash(state)`, `getFullestPile(state)` (null when every pile is empty)
- System: `cashCollectionSystem` (walking within `BALANCE.cash.collectRadius` of a pile collects everything it held at that moment, a steady amount per step over 0.35–1.2 s, finishing even if the player walks on)
- Events: `cashDeposited { pile, amount }`, `cashCollected { pile, amount, remaining }`
- Render/UI: `CashPiles` (bundle stack + amount per pile), `CashFx` (a cascade of bills, one per $5 sold, thrown from the counter onto piles, flying to the player, flying into pads), `MoneyPopups` (+10 over booths, ✓ on pads), `ui/MoneyCounter`. Visual limits and speeds: `render/cashPileVisuals.ts`

Depends on: player

### terrain (`src/game/features/terrain/`)

Responsibility: the map level and where people can walk. The map grows by level (`content/mapLevels.ts`: per level the fenced settlement, a superellipse; the world rectangle; the gates; the house box; the forest). Level 1 is the settlement around a small hut, the world being just its bounding box. Upgrading the house (the `house_level_2` purchase) makes it level 2: a bigger settlement (wider and further north; the south edge, market and road never move), gates in the middle of the west, north and east sides too, and a world about 4.5 times as big filled with forest. The level is saved (`state.terrain.level`).

Collision (`terrain.ts`, player only): the house box of the level, obstacle boxes (storage, built booth counters), the pond (`MAP.pond.shore`, convex), tree circles, the fence and the world rectangle. The fence is solid `MAP.fence.offset` either side of its line, so nobody brushes the stakes; whoever touches it is pushed back to their side of it, sliding along the curve. Within `MAP.gate.halfWidth + 2` of a gate the fence is instead two straight wall ends in the gate's frame, with the opening between the gate posts. The south gate is never reachable by the player (the world ends at the settlement's south edge); only customers use it.

`mapShapes.ts` builds each level's shapes once at load (`MAP_SHAPES`: settlement polygon, world, house box, gate frames, trees); `forest.ts` grows the trees from a fixed seed on a jittered grid, keeping free a walk all round the fence, a straight path out of each side gate, and a margin at the world's edge.

- Events: `mapExpanded { from, level }` (the house upgrade). Drives the reveal, which is presentation only (the bigger map is playable at once): the new house springs up squashed-wide, a golden ring and a wave run out from it (`render/mapReveal.ts` timing, `useMapReveal.ts`), the old fence, bushes and cliffs sink and the new ones and the trees spring up with a bounce (`render/RevealProps.tsx` instanced, `render/revealMaterial.ts` vertex shader for the merged fence and bushes), confetti and snow puffs burst from the house and each new gate (`render/RevealEffects.tsx`), the camera pulls back over the whole settlement (`core/render/cameraShot.ts`, read by `CameraRig`; walking cuts it short), and `ui/AreaUnlockedBanner` stamps "New area unlocked!". A map loaded already big skips it. The shared overshoot curve is `core/render/popIn.ts`
- Commands: `addObstacle(game, box)`, `expandMap(game, level) → Result<"not_bigger">` (applied by the house upgrade; never shrinks)
- Queries: `getMapLevel(state)`, `boxAround(x, z, halfWidth, halfDepth)`, `constrainToTerrain(game, mover, radius)`, `distanceFromPond(x, z)` (negative over the water), `distanceFromSettlement(level, x, z)` (negative inside the fence). The water surface height is `MAP.pond.waterY`
- Render: `Terrain({ game })` (redraws on a level change: snow with the pond cut out, narrow pale cobbled paths only where they are needed (a walk behind the market from the docks' shore, with the house door and the storage joining it, the customers' road and lanes, and a stretch up to each counter where its queue forms; `render/pathLayout.ts`), drawn as round-ended strips (`render/ribbonGeometry.ts`) whose vertex alpha fades them into the snow along ragged edges and under drifts, all merged into one transparent mesh, trodden paths out of the side gates, snow-capped berry bushes along the inside of the fence (`render/bushLayout.ts`, one merged mesh per level), snowy rock cliff walls in straight rows around the level's world (`render/sceneryLayout.ts`, merged in 36 m squares, with a gap for the road south of the south gate), decor), `House` (the level-1 hut or the level-2 log cabin, see-through around the player), `Fence` (a palisade of pointed stakes along the settlement's outline, with lantern posts every ≤ 6.5 m and an always-open gate at each of the level's gates; layout in `render/fenceLayout.ts` (`FENCE` sizes, `FENCE_LAYOUTS` per level, `FENCE_OUTER_EDGE`), drawn as two merged meshes by `render/fenceGeometry.ts`), `Forest` (the trees, merged in 16 m squares, each see-through around the player and culled on its own), `Pond` (sunken water, ice wall, glassy bevelled ice floes rocking on the water, swimming fish; a few thin white wave streaks drifting over the water, white waves rolling in to the shore and froth at its edge (from a per-vertex shore distance) from a patched standard material (`render/pondWater.ts`, one shared time uniform); shape, colours and wave settings in `render/pondVisuals.ts`); the snow and cobble surfaces are tiling colour + normal-map pairs painted once on a canvas at load (`render/groundTextures.ts`), with world-metre UVs so they run on unbroken across every ground mesh

Depends on: core, content

### player (`src/game/features/player/`)

Responsibility: the player character's movement and activity (`idle | walking | fishing | working`).

- Commands: `setMoveIntent(game, x, z)` (unit circle, from joystick or keys)
- Events: `playerStepped { foot }` (every `BALANCE.strideLength` metres really walked, alternating feet; drives the footstep sound). Employees and customers emit `personStepped { foot }` the same way (from `staffSystem` and `customersSystem`, using `takeStride` in `core/movement/mover.ts`)
- Queries: `getPlayerActivity(game)`, `isPlayerWalking(game)`, `isPlayerWithin(game, point, radius)`, `PLAYER_INVENTORY`
- Helpers for interaction systems: `markPlayerBusy(game, activity)`, `facePlayerTowards(game, point)`
- System: `playerMovementSystem`
- Render/UI: `PlayerCharacter`, `CameraRig` (+ `CAMERA_FOV`), `ui/Joystick`, `ui/useKeyboardMovement`, `ui/CarriedResources` (one HUD row per resource in content, shown only while carried, icon from `RESOURCE_VISUALS`)

Depends on: terrain

### gathering (`src/game/features/gathering/`)

Responsibility: the shared gathering mechanic (one unit per interval into an inventory, sources never run out) and the player's automatic fishing, which only runs while they stand still. Every spot (`content/gatherSpots.ts`: where the gatherer stands and the `source` they face) belongs to one fisherman; the player fishes at any spot whose fisherman isn't hired yet.

- Commands: `stepGathering(game, spot, inventory, progress, dt, interval, amount)` (`amount` per catch, fewer if only fewer fit; used by the player and fishermen)
- Queries: `getSpotOwner(spot)` (the fisherman it belongs to), `isGatherSpotFree(state, spot)`, `findFreeGatherSpot(state)` (first free spot in `GATHER_SPOT_IDS` order, nearest the market first, or null once all are taken), `getPlayerFishingSpot(game)`, `getPlayerCatchProgress(game)`, `isPlayerBlockedFull(game)` (at a spot but the bag is full)
- System: `playerGatheringSystem`
- Events: `resourceGathered { spot, inventory, resource, amount }`, `inventoryFull { inventory }` (once per stay)
- Render: `FishingSpots` (docks with rod, barrel and ice ring, line and bobber while someone fishes, a pad on each free dock; the ice ring of whoever fishes there (player or fisherman) refills with their catch progress; dock layout in `render/dockLayout.ts`)

Depends on: inventory, player, terrain (render only). Reads `state.staff.hired` directly to know which spots are taken, because staff depends on gathering.

### storage (`src/game/features/storage/`)

Responsibility: the shared fish store (capacity 100) and its two player pads: drop (player → storage) and take (storage → player), one fish per 0.1 s after a short dwell.

- Queries: `STORAGE_INVENTORY`, `STORAGE_CAPACITY`, `getStorageSlot("gatherer" | "seller", index)`
- System: `storageSystem`
- Render: `StorageYard` (the two pads are `TransferPlate`s: no text, one big arrow pointing at the storage to put in (blue) and away from it to take (orange); they light up while the player stands on one)

Depends on: inventory, player

### marketplace (`src/game/features/marketplace/`)

Responsibility: the market's counters ("booths": built set, positions, stock) and who operates them. The market is one stall that starts with one counter (`booth_1`); the `booth_2` purchase extends it by a section (`MARKET_SECTION_WIDTH`) with a second counter. Both counters pay into the market's one cash pile (`BoothDef.cashPile`). The player restocks and operates a counter by standing behind it.

- Commands: `buildBooth(game, booth) → Result<"already_built">`, `setBoothStaffed(game, booth)`, `setSellerPresent(game, booth, present)`, `addBuiltBoothObstacles(game)`
- Queries: `isBoothBuilt(state, booth)`, `countBuiltBooths(state)`, `isBoothOperated(game, booth)`, `isBoothOpen(game, booth)`, `getBoothPoints(booth)` (counter, operator, front, exitLane), `getQueueSlotZ(booth, index)`, `getBoothRuntime(game, booth)`, `BOOTH_CAPACITY`
- System: `marketplaceSystem`
- Render: `Booths` (per counter: crates, the fish on display, the stock label and the sell spot) with `MarketStall`: one procedural stall section per built counter (wooden counter, deck, low side walls, a red and white striped awning with a scalloped edge, glowing bulbs and snow; `render/marketStallGeometry.ts`) and a snowy sign with the localised market name (`world.market`) centred over the built sections. New sections and the wider sign pop up (`render/popWhenBuilt.ts`); the stall is see-through around the player

Depends on: inventory, player, terrain

### customers (`src/game/features/customers/`)

Responsibility: a fixed pool of 40 customers who walk up the road from out of sight and in through the gate in the south fence (`MAP.gate`, `MAP.customerRoad`), queue (max 5 per booth), buy 1–3 fish over 0.5 s per transaction when the booth is operated, and leave back out through the gate. Payments go to the booth's cash pile (`depositCash`), not the wallet. Partial sales happen when stock runs short; customers never get angry. Spawn rate rises with built booths. `render/ServeRings` draws a `core/render/ProgressRing` at each booth operator spot showing sale progress.

- Queries: `isBoothServing(game, booth)`, `getServeProgress(game, booth)`, `countActiveCustomers(game)`
- System: `customersSystem`
- Events: `saleCompleted { booth, customerSlot, quantity, money }`
- Render: `Customers`

Depends on: marketplace, inventory, economy

### staff (`src/game/features/staff/`)

Responsibility: hired employees as explicit state machines.

- Fisherman: `walkingToSpot → gathering → walkingToStorage → depositing → (waitingForSpace)`. Permanent; waits when storage is full. Three of them, each with its own dock (furthest from the market first) and unloading slot on the storage's west side. Levels 1–3 (`WORKER_TYPES.fisherman.levels`: fish per catch and bag size); a level is bought on the fisherman's plate (purchases).
- Salesperson: `walkingToBooth → selling ⇄ restocking`, and when stock is at or below the threshold, finishes the current customer, then `walkingToStorage → collecting / waitingAtStorage`. Waits instead of shuttling when storage is empty.
- Commands: `hireWorker(game, worker) → Result<"already_hired">` (walks out of the house door, `MAP.houseDoor`), `upgradeWorker(game, worker, level) → Result<"not_hired" | "invalid_level" | "below_contents">` (one level higher at a time or more; grows the bag at once), `restoreWorkers(game)` (after loading)
- Queries: `isWorkerHired(state, worker)`, `getWorkerLevel(state, worker)` (1 until upgraded), `getWorkerEntity(game, worker)`, `getWorkerStatus(game, worker)` (`"storageFull" | "noFish"` while stuck waiting, else null), `getGathererCatchProgress(game, worker)` (0..1 while fishing, else null)
- Files: `staff.ts` (hiring, the system, queries), `staffState.ts` (the saved slice), `workerLevels.ts` (upgrades), `workerRoutines.ts` (shared phase steps), `gathererWorker.ts` / `sellerWorker.ts` (one state machine each)
- System: `staffSystem`
- Render: `Workers`

Depends on: marketplace, inventory, gathering, storage, customers

### progression (`src/game/features/progression/`)

Responsibility: milestones (`first_sale`, `level_1_complete`) and level completion (all booths built and all employees hired).

- Queries: `CURRENT_LEVEL`, `isMilestoneReached(state, milestone)`, `getFishingBusinessProgress(state)` (0..1)
- System: `progressionSystem` (sets `levelComplete` once)
- Events: `levelCompleted { level }`
- UI: `ui/LevelCompleteToast`

Depends on: marketplace, staff

### purchases (`src/game/features/purchases/`)

Responsibility: in-world pay plates. Standing still on an available plate with money to spend loads it for `BALANCE.purchases.holdSeconds` (0.5 s), then pays gradually (a full price drains in ~1.6 s). Walking resets the wait, so crossing a plate never pays. Partial payments are saved; it never deducts more than the remaining cost or more than the player has. Completing a purchase applies its effect (build a booth, hire a worker, upgrade one, or upgrade the house, which grows the map: `expandMap`), and nothing more is paid until the player steps off that plate, so the next plate in the same place (an upgrade after a hire) needs a new stay.

- Commands: `payTowardsPurchase(game, purchase, amount) → Result<"invalid_amount" | "unavailable" | "overpay" | "insufficient_funds">`
- Queries: `getPaid`, `getRemainingCost`, `isPurchaseAvailable` (state), `getPurchaseHold(game, purchase)` (0..1 of the wait, for the plate)
- System: `purchasesSystem`
- Events: `purchasePaid { purchase, amount }`, `purchaseCompleted { purchase }`
- Render: `PurchasePads` (a `PayPlate` per purchase, plus the construction site on empty booth plots)

Depends on: economy, marketplace, player, progression, staff, terrain

### tutorial (`src/game/features/tutorial/`)

Responsibility: in-world guidance: catch fish → sell → collect the cash → hire the first fisherman, then it is done (players have the hang of it by then). The step is saved; a save on a retired step (`hire_salesperson`) loads as done. "Fish" always points at the free dock nearest the market.

- Queries: `getTutorialTarget(state)` (where the guide points; null once done)
- System: `tutorialSystem`
- Render: `GuideArrow`, the only guidance (no text): a trail of chunky golden chevrons (one instanced mesh, shadow-casting) flowing on the snow from the player towards the target, with a shine running along it (at most ~7 m, stopping short of it), and a spinning arrow bouncing over the target (squashing as it lands) with two rings pulsing out under it. Shapes in `guideShapes.ts`

Depends on: economy, gathering, inventory, marketplace, player, purchases, staff, storage

### persistence (`src/game/features/persistence/`)

Responsibility: the versioned save format (rules: `.claude/skills/persistence/SKILL.md`).

- `createSave(state) → CurrentSave`, `parseSave(json) → { ok, save } | { ok: false, reason }`, `restoreState(save, fresh) → GameState`, `SAVE_VERSION`
- Version 2 adds `economy.cash` (uncollected money per pile); version 1 saves migrate with empty piles
- Version 3 adds `staff.levels` (upgraded workers); version 2 saves migrate with everyone at level 1. Restoring also takes levels from paid upgrades and sizes upgraded workers' bags before their contents
- Version 4 adds `terrain.level` (the map level); version 3 saves migrate at level 1. An unknown level restores as 1, and a paid house upgrade always restores its level

Depends on: content only

## Game root (`src/game/root/`)

Not a feature; composes them.

- `createGame({ seed, save })`, `stepGame(game, dt)`, `SYSTEMS`, `createNewGameState()`
- `simulate.ts` (tests and tools): `advanceSeconds(game, s)`, `placePlayer(game, point)`, `placeAtBooth(game, booth)`, `fishIn(game, inventory)`, `AWAY` (a point where the player triggers nothing)
- `gameRuntime.ts`: fixed-step loop, render clock and autosave (every 3 sim seconds, on page hide, and on unmount) into a `SaveTarget { write, clear }`; `discardSave()` stops saving for good and deletes the save
- Storage: `browserStorage.ts` (the only `localStorage` access: `readItem`, `writeItem`, `removeItem`, failures are results), `saveStorage.ts` (`loadSave`, `writeSave`, `clearSave`), `deviceSettings.ts` (sound and language, under their own keys)
- `gameSounds.ts`: `connectGameSounds(game, { muted })`. Event → sound, with every sound's file, volume, throttle, voice cap, pitch jitter and streak in one table; `playUi(id)` plays menu feedback (`UI_FEEDBACK`: sound and vibration per id)
- `GameMenu.tsx`: top-right menu (sound, language, restart with confirmation; icons in `menuIcons.tsx`). The root pauses the canvas while it is open; restart discards the save and reloads behind a fading loading screen
- `debugHandle.ts`: dev-only `window.__arcticGame` (`advance`, `placePlayer`, `move`, `grantMoney`, `reset`) used by Playwright

## Text and languages (`src/game/core/i18n/i18n.ts`)

Not a feature; the i18next setup every UI and world label uses. Catalogs: `src/game/content/locales/en.ts` (reference, defines `Messages`) and `ru.ts` (must match it; a unit test also checks keys and `{{placeholders}}`).

- `useTranslation()` (re-exported from react-i18next; importing it from here guarantees the instance is initialised), `i18n` (for `i18n.t` and `i18n.language` inside `useFrame`)
- `LANGUAGES` / `LANGUAGE_IDS` / `Language`, `isLanguage`, `detectLanguage(navigator.languages)`, `getLanguage()`, `setLanguage(language)` (synchronous), `useLanguage()`
- `formatNumber(value)`: whole number with the current language's grouping. Labels that write text in `useFrame` also compare `i18n.language`, so they rewrite on a language change
- Adding a language: a catalog typed `Messages` plus an entry in `LANGUAGES`

## Shared building blocks (`src/game/core/`)

Not features; generic pieces to reuse before writing new ones.

- Movement (`movement/mover.ts`): `createMover`, `createRouteWalker`, `moveTowards`, `walkTo(walker, point)`, `setRoute`, `followRoute`, `isAtTarget`, `isMoving`, `faceTowards(mover, point)`, `takeStride` (footsteps), `NO_ROUTE`
- Shapes (`math/convexPolygon.ts`, `math/superellipse.ts`): `createConvexPolygon`, `signedDistance`, `pushCircleOut` (keep out: the pond, and the fence from outside), `keepCircleInside` (keep in: the fence from inside); `superellipseOutline(shape, count)` (points around a rounded box, densest in its corners)
- Amounts (`math/amount.ts`): `isWholeAmount(n)` (validation for every Result command), `amountPerStep(total, seconds, dt)` (a steady drain that finishes in about `seconds`)
- Noise (`random/hashNoise.ts`): `hashNoise(n, scale, offset)`, stable per-index variation for render layouts (not gameplay; that uses the seeded RNG)
- Interpolation (`render/interpolate.ts`): `interpolateMover(mover, alpha, out)`, `progressBetweenSteps(progress, seconds, alpha)` (smooth rings between steps), `lerp`, `damp`
- Ground markers (`render/groundMarkers.ts`): `GROUND_MARKER` (heights and render orders of pads, plates and rings, so they never fight) and `MARKER_COLORS` (fish, take, sell)
- `ProgressRing` (a filling ring on the ground; `RingFillGeometry` + `setRingFill` for rings drawn by a parent), `GroundPad`, `PayPlate`, `TransferPlate` (the pay plates' slab and corner marks with one arrow, for handing fish over; `transferPlateCanvas.ts`)
- Labels: `WorldLabel` (DOM chip above a point), `StockLabel` (resource icon + count/capacity, warning colour when empty or full), `useLiveText(read, format, decorate?)` (rewrites a label's text only when the value or language changes)
- Stacks: `UnitStack` (any instanced pile, laid out by a `StackLayout`), `ResourceStack` (a resource's units)
- Flying effects (`render/arcFlights.ts`): `createFlightPool`, `launchFlight`, `advanceFlight`, `arcPosition`; a fixed pool of arcs shared by `TransferFx` and `CashFx`
- `createTransformScratch()`: reused position/rotation/scale/matrix objects for writing instance matrices without allocating
- `paintGeometry(geometry, color)` (`render/paintGeometry.ts`): one colour on every vertex, for flat-coloured parts merged into one `vertexColors` mesh (cash bundles, the fence)
- `chunkPieces(pieces, size)` (`render/propChunks.ts`): groups static props by square on the ground, one `MergedProps` per square, so scenery spread over the whole map (rock walls, the forest) is culled per square instead of drawn whole

## Pay plates (`src/game/core/render/PayPlate.tsx`)

Not a feature; the one look for every place the player pays. A see-through dark slab on the ground with white rounded corner marks, a white icon for what it buys, and the price still due (green when affordable). Upgrade plates add a green up-arrow badge to the icon. No text, so plates need no translation. While the player stands still before paying, the frame is traced solid clockwise from the top (the loading); the paid share fills the slab from the bottom.

- `PayPlate({ x, z, width, depth, icon, upgrade?, read })`: `icon` is a `PlateIcon` (`plateIcons.ts`: single-path vector glyph and its viewBox size, drawn with a cached `Path2D`); `upgrade` adds the badge; `read(view)` fills a reused `PayPlateView` every frame (`visible`, `price`, `hold` 0..1, `paid` 0..1, `affordable`)
- Purchase icons (`purchases/render/purchaseVisuals.ts`): fisherman = fish on a hook, salesperson = a person with a banknote, booth = storefront, house upgrade = house (with the upgrade badge); a worker upgrade uses its worker's icon. A new plate kind adds its glyph next to its owner's render config and a credit in `public/ASSETS.md`
- Drawn into a small canvas texture (`payPlateCanvas.ts`: `drawPayPlate`, `PLATE_STYLE`, `PLATE_PIXELS_PER_METRE`), redrawn only when something it shows changes
- The paying rule (stand still, 0.5 s wait, step off after a purchase) lives in purchases; a new kind of payment reuses both

## See-through buildings (`src/game/core/render/seeThrough.ts`)

Not a feature; a rendering helper. When a building hides most of the player, a soft round cut opens in it around them: only its outer surface is drawn there, at 20%, over what is behind the building. Its insides never show.

- `MergedProps` takes `seeThrough` to opt a building in (the house, storage shelter, each square of forest; the market stall uses `SeeThroughMeshes` directly); it renders `SeeThroughMeshes`, which measures every frame how much of the player the building hides and draws the depth pass only while the cut is open
- `ResourceStack` takes `insideSeeThrough` for stock kept inside such a building (the storage pile), so the cut never shows it; other meshes can use `getSeeThroughContentsMaterial(material)` with render order `SEE_THROUGH_RENDER_ORDER.contents`
- `setSeeThroughTarget(x, z)`: called every frame by `CameraRig` with the interpolated player position
- Lower level: `createSeeThroughBuilding(parts)` (one building's materials, triangle BVHs and how open its cut is), `hiddenShare` (0-1 of the player's body hidden), `updateSeeThrough`, `getSeeThroughDepthMaterial()`
- Look and timing: `SEE_THROUGH` (radius, feather, opacity, body points tested, hidden share where it starts and fully opens, speed)
