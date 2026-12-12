# Features

Index of every gameplay feature and its public API. Read this before starting any task, and update it in the same change as the feature.

Conventions used below:

- Commands take the `Game` (`src/game/state/game.ts`) and change state. Queries take `GameState` (store data) or `Game` (when they need per-step world data).
- Systems are `(game, dt) => void`. They run once per fixed step in the order listed in `src/game/root/createGame.ts` (`SYSTEMS`).
- Shared types live in `src/game/state/`: `GameState` (saved store slices), `GameWorld` (mutable per-step data), `GameEvents`.
- Every content table has an id list in content order (`BOOTH_IDS`, `WORKER_IDS`, `RESOURCE_IDS`, `GATHER_SPOT_IDS`, `CASH_PILE_IDS`, `PURCHASE_IDS`); loop over those instead of `Object.keys`.
- `render/` and `ui/` components are mounted only by `src/game/root/` and are not part of `index.ts`. A feature's world renderer is one line in `src/game/root/scene/GameScene.tsx`; its HUD piece is one line in `src/game/root/Hud.tsx`.

## Level 1: Fishing Business

### inventory (`src/game/features/inventory/`)

Responsibility: every resource container (player bag, storage, booths, workers). Counts never go negative or over capacity, and all moves go through one transfer function. A bag holds any mix of goods up to its `capacity`; a building's inventory has per-resource `limits` (it holds only those goods, each up to its limit; `capacity` is their sum).

Public API:

- Commands: `addResource(game, inv, resource, n) → Result`, `removeResource(...) → Result`, `transferResource(game, from, to, resource, n) → Result` (atomic), `setLimits(game, inv, limits) → Result<"invalid_amount" | "below_contents">` (a building keeping more goods), `stepTransferStream(game, timer, dt, interval, from, to, resource)` (one unit per interval; returns a reused `{ timer, moved, blocked }`), `stepTransferAnyStream(..., among?)` (the same for whatever `from` holds that `to` takes, optionally only `among` some goods: drop pads, restocking a counter)
- Queries: `getInventory`, `getCount`, `getTotal`, `getFreeSpace`, `getFreeSpaceFor(state, inv, resource)` (room left for one good, under both its limit and the capacity), `getLimit`, `acceptsResource` (state); `createInventory(capacity, items, limits?)`, `createLimitedInventory(limits, items?)`; `boothInventoryId(booth)`, `workerInventoryId(worker)` (the inventory id of a booth or an employee)
- Events: `resourceTransferred { from, to, resource, amount }`
- Render: `TransferFx` (a pool of flying units per resource, each drawn as its own model: transfers, catches, and the logs jumping from a felled tree to the bag)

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

Responsibility: the map level and where people can walk. The map grows by level (`content/mapLevels.ts`: per level the fenced settlement, a superellipse; the world rectangle; the gates; the house box; the forest). Level 1 is the settlement around a small hut, the world being just its bounding box. Upgrading the house (the `house_level_2` purchase) makes it level 2: a bigger settlement (wider and further north; the south edge and the customers' road never move, while the market moves into the south-east corner by `MapLevelDef.marketShift` and a village square, `MapLevelDef.plaza`, takes the middle in front of the south gate: a fire pit, two benches, a notice board and four planters, all scenery that can be walked through), gates in the middle of the west, north and east sides too, and a world about 4.5 times as big filled with forest. The level is saved (`state.terrain.level`).

Collision (`terrain.ts`, player only): the house box of the level, obstacle boxes (storage, built booth counters), the pond (`MAP.pond.shore`, convex), tree circles, the fence and the world rectangle. The fence is solid `MAP.fence.offset` either side of its line, so nobody brushes the stakes; whoever touches it is pushed back to their side of it, sliding along the curve. Within `MAP.gate.halfWidth + 2` of a gate the fence is instead two straight wall ends in the gate's frame, with the opening between the gate posts. The south gate is never reachable by the player (the world ends at the settlement's south edge); only customers use it.

`mapShapes.ts` builds each level's shapes once at load (`MAP_SHAPES`: settlement polygon, world, house box, gate frames, trees); `forest.ts` grows the trees from a fixed seed on a jittered grid, keeping free a walk all round the fence, a straight path out of each side gate, and a margin at the world's edge.

- Events: `mapExpanded { from, level }` (the house upgrade). Drives the reveal, which is presentation only (the bigger map is playable at once): the new house springs up squashed-wide, a golden ring and a wave run out from it (`render/reveal/mapReveal.ts` timing, `useMapReveal.ts`), the old fence, bushes and cliffs sink and the new ones and the trees spring up with a bounce (`render/reveal/RevealProps.tsx` instanced, `render/reveal/revealMaterial.ts` vertex shader for the merged fence and bushes), confetti and snow puffs burst from the house and each new gate (`render/reveal/RevealEffects.tsx`), the camera pulls back over the whole settlement (`core/render/camera/cameraShot.ts`, read by `CameraRig`; walking cuts it short), and `ui/AreaUnlockedBanner` stamps "New area unlocked!". A map loaded already big skips it. The shared overshoot curve is `core/render/motion/popIn.ts`
- Commands: `addObstacle(game, box)`, `removeObstacle(game, box)` (the same box object; the market's counters move with the map level), `expandMap(game, level) → Result<"not_bigger">` (applied by the house upgrade; never shrinks; grows a fresh forest), `fellTree(game, tree) → Result<"unknown_tree" | "already_felled">`
- Queries: `getMapLevel(state)`, `boxAround(x, z, halfWidth, halfDepth)`, `constrainToTerrain(game, mover, radius)`, `distanceFromPond(x, z)` (negative over the water), `distanceFromSettlement(level, x, z)` (negative inside the fence), `getForestTrees(game)` (the level's trees by index), `isTreeStanding(game, tree)`, `findNearestStandingTree(game, x, z, maxEdgeDistance)` (measured to the trunk's edge; -1 if none), `getGateFrames(level)` (each gate's centre, side and outward direction), `getFelledTrees(game)`, `getTreeRegrowProgress(game, tree)` (0..1 of a stump's wait, -1 when standing), `getForestVersion(game)` (goes up when a tree falls or grows back). The water surface height is `MAP.pond.waterY`
- Forest state (`forestState.ts`): which trees are felled and when each grows back, in `GameWorld` (`terrain.forest`). A felled tree is a stump the player walks through; after `BALANCE.forest.regrowSeconds` it grows back, waiting while the player stands on the spot. Not saved: a reload, like a new map level, starts with every tree standing
- System: `forestSystem` (regrowth)
- Events: `treeFelled { tree, inventory, amount, fromX, fromZ }` (from gathering's chopping; it falls away from the chopper), `treeRegrown { tree }`
- Render: `Terrain({ game })` (redraws on a level change: snow with the pond cut out, narrow pale cobbled paths only where they are needed (a walk from the fish basket's plates to behind the market, with the house door joining it, the customers' road and lanes, a stretch up to each counter where its queue forms, and at level 2 a path in from each side gate: the north one to the fish basket, the east one to the house door, the west one past the lumber camp's cobbled yard (round the campfire and on up to the log crib's plates) on to the north one, and a branch off the north one to the crib's east side, the lumberjacks' way in; `render/pathLayout.ts`), drawn as round-ended strips (`render/ribbonGeometry.ts`) whose vertex alpha fades them into the snow along ragged edges and under drifts, all merged into one transparent mesh, trodden paths out of the side gates, snow-capped berry bushes along the inside of the fence (`render/bushLayout.ts`, one merged mesh per level), snowy rock cliff walls in straight rows around the level's world (`render/sceneryLayout.ts`, merged in 36 m squares, with a gap for the road south of the south gate), decor: `DECOR` for every level plus `DECOR_BY_LEVEL` (lanterns and signposts at the gates, a campfire with benches, a workbench corner, sleds, snowmen, crates; merged, not solid, popping up with the map's growth), `Plaza` (`render/plaza/`: the level's village square, built in code and scaled with its paving's radius: kerb stones, the fire pit with the shared `Campfire`, two benches on the northern diagonals facing the fire, planters of berry bushes across every diagonal, a notice board and two lamp posts with banners and halos; at level 2 the walk from the fish basket goes round its north side to behind the market, and a path joins it to the customers' lanes)), `House` (the level-1 hut or the level-2 log cabin, see-through around the player), `Fence` (a palisade of pointed stakes along the settlement's outline, with lantern posts every ≤ 6.5 m and an always-open gate at each of the level's gates; layout in `render/fence/fenceLayout.ts` (`FENCE` sizes, `FENCE_LAYOUTS` per level, `FENCE_OUTER_EDGE`), drawn as two merged meshes by `render/fence/fenceGeometry.ts`), `Forest` (the trees, merged in 16 m squares, each see-through around the player and culled on its own; a square re-merges without a tree when it falls, grows back or comes loose; loose trees (`render/forest/looseTrees.ts`, `LooseTreeViews`) are drawn on their own for a moment: one being chopped rocks away from the axe and squashes with every hit, leaning a little more each time, and one growing back springs up from its sapling with an overshoot; instanced stumps with a sapling of the tree's own kind growing out of each (`Saplings`, sized by its regrowth); up to three felled trees creaking over, crashing down away from whoever felled them, bouncing once, then sinking into the snow; `ForestFx`: one instanced pool of particles, chips and snow shaken off the branches with each hit (the player's own hits jolt the camera), a snow cloud all along a tree as it lands (with a camera thump nearby), sparkles and a ring of snow as one grows back; model ids, `FOREST_TREES` and the fall timing in `render/forest/forestPieces.ts`), `Pond` (sunken water, ice wall, glassy bevelled ice floes rocking on the water, swimming fish; a few thin white wave streaks drifting over the water, white waves rolling in to the shore and froth at its edge (from a per-vertex shore distance) from a patched standard material (`render/pond/pondWater.ts`, one shared time uniform); shape, colours and wave settings in `render/pond/pondVisuals.ts`); the snow and cobble surfaces are tiling colour + normal-map pairs painted once on a canvas at load (`core/render/ground/groundTextures.ts`), with world-metre UVs so they run on unbroken across every ground mesh

Depends on: core, content

### player (`src/game/features/player/`)

Responsibility: the player character's movement and activity (`idle | walking | fishing | chopping | working`).

- Commands: `setMoveIntent(game, x, z)` (unit circle, from joystick or keys)
- Events: `playerStepped { foot }` (every `BALANCE.strideLength` metres really walked, alternating feet; drives the footstep sound). Employees and customers emit `personStepped { foot }` the same way (from `staffSystem` and `customersSystem`, using `takeStride` in `core/movement/mover.ts`)
- Queries: `getPlayerActivity(game)`, `isPlayerWalking(game)`, `isPlayerWithin(game, point, radius)`, `PLAYER_INVENTORY`
- Helpers for interaction systems: `markPlayerBusy(game, activity)`, `facePlayerTowards(game, point)`, `isPlayerHeldInPlace(game)` (they barely moved this step: standing still or walking into something), `markPlayerWorkingAt(game, activity, point)` (marks the activity even over walking and turns them to the point: chopping a tree they walk into)
- System: `playerMovementSystem`
- Render/UI: `PlayerCharacter` (the axe swing, `attack-melee-right`, loops once per chop hit while chopping; carried goods on the back via `CarriedStack`), `CameraRig` (follows the player, aims the sun's shadow box), `render/cameraView.ts` (the fixed camera angle as numbers: `CAMERA_FOV`, `CAMERA_PITCH`, `followDistance(aspect)`, `distanceToFit(aspect, width)`, `visibleVolume(aspect, height)`: the corners of what the screen shows, for the shadow box), `ui/Joystick`, `ui/useKeyboardMovement`, `ui/CarriedResources` (one HUD row per resource in content, shown only while carried, icon from `ResourceIcon`; "MAX" once the bag as a whole is full)

Depends on: terrain

### gathering (`src/game/features/gathering/`)

Responsibility: the shared gathering mechanic (one unit per interval into an inventory, sources never run out), the player's automatic fishing, which only runs while they stand still, and their automatic chopping (`chopping.ts`). Every spot (`content/gatherSpots.ts`: where the gatherer stands and the `source` they face) belongs to one fisherman; the player fishes at any spot whose fisherman isn't hired yet.

Chopping: staying within `BALANCE.player.radius + BALANCE.forest.chopReach` of a standing tree's trunk (standing still or walking into it) chops it: `chopHits` axe hits over `chopSeconds` (the same 1.5 s as a catch), then it falls and `logsPerTree` (2) logs go in the bag, fewer if fewer fit. Walking on restarts it; a full bag stops it (with one `inventoryFull`).

- Commands: `stepGathering(game, spot, inventory, progress, dt, interval, amount)` (`amount` per catch, fewer if only fewer fit; used by the player and fishermen), `stepChopping(game, tree, inventory, progress, dt, seconds, from) → progress` (one step of chopping a tree, -1 once it falls away from `from`; used by the player and lumberjacks)
- Queries: `getSpotOwner(spot)` (the fisherman it belongs to), `isGatherSpotFree(state, spot)`, `findFreeGatherSpot(state)` (first free spot in `GATHER_SPOT_IDS` order, nearest the market first, or null once all are taken), `getPlayerFishingSpot(game)`, `getPlayerCatchProgress(game)`, `isPlayerBlockedFull(game)` (at a spot or a tree but the bag is full), `getPlayerChoppingTree(game)` (-1 when none), `getTreeChops(game)` + `isTreeChopActive(game, chop)` (every tree being chopped right now, by the player or a lumberjack: tree, 0..1 progress and per-step rate, in a few fixed slots `stepChopping` fills)
- Systems: `playerGatheringSystem`, `playerChoppingSystem`
- Events: `resourceGathered { spot, inventory, resource, amount }`, `inventoryFull { inventory }` (once per stay), `treeChopHit { tree, fromX, fromZ }` (each axe hit, by whoever chops from there), `treeFelled` (terrain's event, emitted here)
- Render: `FishingSpots` (docks with rod and ice ring, line and bobber while someone fishes, a pad on each free dock; the ice ring of whoever fishes there (player or fisherman) refills with their catch progress; dock layout in `render/dockLayout.ts`), `TreeRings` (one instanced draw call, `render/treeRingMaterial.ts` fills each ring by a per-instance attribute: a yellow ring round every tree being chopped, just outside its lowest branches, filling towards its fall and kicking out with each axe hit; a smaller green ring round every stump filling until it grows back)

Depends on: inventory, player, terrain. Reads `state.staff.hired` directly to know which spots are taken, because staff depends on gathering.

### storage (`src/game/features/storage/`)

Responsibility: the shared store and its player pads, one unit per 0.1 s after a short dwell. It keeps the map level's goods, each up to its own limit (`STORAGE.capacity`: 100 fish; from level 2, once the lumber yard is built, also 500 logs). One inventory in two places (`StorageSection`): the fish basket by the pond keeps fish; the log crib in the north-west (`MAP.woodYard`, solid, beside the lumber camp) keeps logs once the lumber yard is built. Whether it stands is not stored apart: it is the storage keeping logs (`hasWoodYard`). Each place has a drop pad that unloads everything the player carries that lies there, and each good has its own take pad.

- Commands: `upgradeStorage(game, level) → Result` (the house upgrade: keeps the new level's goods, the crib's only if it stands), `buildWoodYard(game) → Result` (the lumber yard is built: the storage keeps logs and the crib turns solid), `addWoodYardObstacle(game)` (at load)
- Queries: `STORAGE_INVENTORY`, `createStorageInventory(level, yard?)`, `storesResource(state, resource)`, `hasWoodYard(state)`, `storageSectionOf(resource)`, `getStorageSectionGoods(section)`, `getStorageSectionCenter(section)`, `getTakePad(resource)`, `getStorageSlot("gatherer" | "seller" | "chopper", index, section?)` (salespeople load logs past the crib's front east corner, lumberjacks unload along its east side)
- System: `storageSystem`
- Render: `StorageYard` (the fish basket, built in code by `render/fishBasketGeometry.ts`: woven bands with rods and upright stakes, a rolled rim, rope handles and snow at its foot; behind it a big wooden stock sign on two snow-capped posts, leaning back to face the camera (a `StockSign`, `render/StockSign.tsx`: a board with a cream panel painted on a canvas showing the good and count/limit, red when full, repainted only when they change; the board bumps with every change of the count; shared with the log crib); the catch heaps up inside, five layers of 2 x 3 at most, each fish shown standing for a few once the store holds more than 30; plus its two plates east of it) and `WoodYard` (the log crib, built in code by `render/woodYardGeometry.ts`: an open-fronted log shed, see-through around the player: square posts (the front two on stone footings) with braces, a planked back, round rails along the sides, a board floor raised on sleepers and a snowy gable roof whose gable faces the camera; a `StockSign` for the logs stands on the front of the roof; a glowing lantern hangs on each front post and one stands by a snow-topped barrel at the west corner (unlit glass and additive halos, one mesh each), snow banked against it; the logs lie in it with their sawn ends to the camera, 13 across and 2 deep per layer, six layers (156 shown) when full, up to its beams; its two plates along the front: log drop (west) and log take (east); pops up once the lumber yard is built). The pads are `TransferPlate`s: no text, one big arrow pointing at the store to put in (blue) and away from it to take (orange); they light up while the player stands on one

Depends on: inventory, player, terrain

### marketplace (`src/game/features/marketplace/`)

Responsibility: the market's counters ("booths": built set, positions, stock) and who operates them. The market is one stall that starts with one counter (`booth_1`); the `booth_2` purchase extends it by a section (`MARKET_SECTION_WIDTH`) with a second counter, and at map level 2 (after the house upgrade and `booth_2`) the `booth_3` and then the `booth_4` purchase add a third and a fourth. A counter's `BoothDef.level` is the map level it comes with: level 1's goal covers only the counters of level 1, and a later counter's empty plot shows only once the map has grown. All counters pay into the market's one cash pile (`BoothDef.cashPile`). Each counter stocks the map level's goods (`MapLevelDef.goods`), up to `BOOTH_TYPE.capacity` of each (40 fish, 20 logs). The player restocks (everything they carry that the counter takes) and operates a counter by standing behind it.

- Commands: `buildBooth(game, booth) → Result<"already_built">`, `setBoothStaffed(game, booth)`, `setSellerPresent(game, booth, present)`, `placeMarket(game)` (makes the built counters solid where the market stands at the current map level; called at start and whenever the map grows), `stockMarketGoods(game, level)` (the house upgrade: counters take the new level's goods)
- Queries: `isBoothBuilt(state, booth)`, `countBuiltBooths(state)`, `isBoothOperated(game, booth)`, `isBoothOpen(game, booth)`, `getBoothPoints(level, booth)` (counter, operator, front, exitLane where the market stands at that map level), `getQueueSlotZ(level, booth, index)`; positions of anything that moves with the market come from content, precomputed per level: `boothPosition(level, booth)`, `cashPilePosition(level, pile)`, `purchasePosition(level, purchase)` (plates with `atMarket`), `getBoothRuntime(game, booth)`, `createBoothInventory(level)`, `BOOTH_CAPACITY` (per good)
- System: `marketplaceSystem`
- Render: `Booths` (per counter: crates, the fish on display, at level 2 a log stack at its front corner, a stock label with a chip per good and the sell spot) with `MarketStall`: one procedural stall section per built counter (wooden counter, deck, low side walls, a red and white striped awning with a scalloped edge, glowing bulbs and snow; `render/marketStallGeometry.ts`) and a snowy sign with the localised market name (`world.market`) centred over the built sections. New sections and the wider sign pop up (`core/render/motion/popWhenBuilt.ts`); the stall is see-through around the player

Depends on: inventory, player, terrain

### customers (`src/game/features/customers/`)

Responsibility: a fixed pool of 40 customers who walk up the road from out of sight and in through the gate in the south fence (`MAP.gate`, `MAP.customerRoad`), queue (max 5 per booth), buy 1–3 of one good over 0.5 s per transaction when the booth is operated, and leave back out through the gate. Each picks its good at random, weighted by `BALANCE.customers.orderShares`, among the goods the market trades (the map level's goods: fish, and logs from level 2). Payments go to the booth's cash pile (`depositCash`), not the wallet. Partial sales happen when stock runs short; customers never get angry. A customer who was at the front while someone operated the counter waits there until they get everything, however long restocking takes (`CustomerEntity.promised`); one who reached the front of an unattended counter and was never seen gives up after 5 s. Spawn rate rises with built booths. `render/ServeRings` draws a `core/render/ProgressRing` at each booth operator spot showing sale progress.

- Commands: `moveCustomersWithMarket(game, from)` (the map grew: customers at the market move with it, the rest are sent to its new place)
- Queries: `isBoothServing(game, booth)`, `getServeProgress(game, booth)`, `countActiveCustomers(game)`
- System: `customersSystem`
- Events: `saleCompleted { booth, customerSlot, quantity, money }`
- Render: `Customers` (the order bubble shows the good's icon)

Depends on: marketplace, inventory, economy, terrain

### staff (`src/game/features/staff/`)

Responsibility: hired employees as explicit state machines.

- Fisherman: `walkingToSpot → gathering → walkingToStorage → depositing`, and while the storage has no room for fish `walkingToChair → sitting` (status `"storageFull"`). Permanent. Each sits on the armchair beside their dock (`GatherSpotDef.chair`, facing where they fish; `render/FishermanChairs.tsx` draws every dock's chair; a seated fisherman keeps the catch on their back and is lifted onto the seat by `SIT_LIFT` through `CharacterPose.y`): from the storage when it fills mid-unload, or straight from the dock when it is full as the bag fills; they get up once it has room for everything they carry. Three of them, each with its own dock (furthest from the market first) and unloading slot on the fish basket's west side. One fish per catch every 2 s, carrying up to 10 (`WORKER_TYPES.fisherman`: `catchAmount`, `capacity`).
- Salesperson: `walkingToBooth → selling ⇄ restocking`, and when any good the counter sells is at or below the threshold, finishes the current customer, then `walkingToStorage → collecting / waitingAtStorage`. Fetches the good the counter is shortest of (as a share of its limit for that good), among those the storage has, from wherever it lies (the fish basket for fish, the log crib for logs), plus whatever else the counter needs that lies there. Waits instead of shuttling when storage has none of what the counter needs, moving to the other place when it turns up there.
- Lumberjack (level 2, `ChopperEntity`): `walkingToRest → resting → walkingToTree → chopping → (next tree) → walkingToStorage → depositing → walkingToTree`. Out through the side gate nearest the log crib (the north one), to the nearest standing tree no one else (another lumberjack or the player) is chopping; fells trees (2 logs each) until the bag (10 logs) can't take another tree's logs, then unloads them at its slot on the crib's east side (`MAP.woodYard.chopperSlots`). While the crib has no room for logs it rests on its seat log by the camp fire (`MAP.lumberCamp.restSpots`, with what it carries; status `"storageFull"`) and sets off again once there is room. Every walk to or from a seat goes along fixed waypoints (`ROUTES` for the walk from the house door, then the camp's `exit` and a step behind the seat, `restApproaches`), so no one walks through the fire, a seat or the crib. Three of them, each with its own seat and crib slot
- Every worker has a map `level` (`WorkerDef.level`): only level 1 workers count for the level 1 goal
- Commands: `hireWorker(game, worker) → Result<"already_hired">` (walks out of the level's house door, `MAP_LEVELS[level].house.door`), `restoreWorkers(game)` (after loading), `moveSellersWithMarket(game, from)` (the map grew: salespeople at their counter move with it, the rest head for it). At a level with a village square, salespeople walk round it between the storage and the market (`PlazaDef.passBasket`, `passNorth`)
- Queries: `isWorkerHired(state, worker)`, `getWorkerEntity(game, worker)`, `getWorkerStatus(game, worker)` (`"storageFull" | "noStock"` while stuck waiting, else null), `getGathererCatchProgress(game, worker)` (0..1 while fishing, else null)
- Files: `staff.ts` (hiring, the system, queries), `staffState.ts` (the saved slice), `workerRoutines.ts` (shared phase steps), `gathererWorker.ts` / `sellerWorker.ts` / `lumberjackWorker.ts` (one state machine each)
- System: `staffSystem`
- Render: `Workers` (lumberjacks swing the axe, `attack-melee-right`, while chopping and `sit` on their seat log while resting, lifted onto it by `CAMP_SEAT_LIFT`), `LumberCamp` (map level 2, the lumberjacks' camp south-west of the log crib, built in code by `render/lumberCampGeometry.ts`: a campfire in a ring of stones with crossed firewood and glowing coals, flames flickering on their own beats and sparks drifting up (two instanced meshes moved per frame), a soft halo and a warm pulsing glow on the cobbles; three seat logs round it, two with red plaid blankets (a canvas texture); stumps, a picnic table with a lantern and mugs, a chopping block with the axe stuck in it, wood chips and split wood, a rick of split wood, a basket of kindling, a water barrel, a bucket and lanterns, all west of the fire and off the lumberjacks' ways; scenery only, not solid; pops up with the log crib once the lumber yard is built)

Depends on: marketplace, inventory, gathering, storage, customers, terrain

### progression (`src/game/features/progression/`)

Responsibility: milestones (`first_sale`, `level_1_complete`) and level completion (all level 1 booths built and all level 1 employees hired; the level 2 counters and lumberjacks are extras).

- Queries: `CURRENT_LEVEL`, `isMilestoneReached(state, milestone)`, `getFishingBusinessProgress(state)` (0..1)
- System: `progressionSystem` (sets `levelComplete` once)
- Events: `levelCompleted { level }`
- UI: `ui/LevelCompleteToast`

Depends on: marketplace, staff

### purchases (`src/game/features/purchases/`)

Responsibility: in-world pay plates. Standing still on an available plate with money to spend loads it for `BALANCE.purchases.holdSeconds` (0.5 s), then pays gradually (a full price drains in ~1.6 s). Walking resets the wait, so crossing a plate never pays. Partial payments are saved; it never deducts more than the remaining cost or more than the player has. A construction (`PurchaseDef.materials`, effect `construct`: the `lumber_yard`, 20 logs + $250) is paid in materials too: standing on its plate also drops the logs the player carries onto its plot (`site:<building>` inventory, limited to what it needs), one per transfer interval, even with no money; it completes once both are in. Completing a purchase applies its effect (build a booth, hire a worker, upgrade the house, which grows the map (`expandMap`) and makes the storage and counters keep the new level's goods, or put up the lumber yard, which opens the log crib (`buildWoodYard`) and with it the lumber camp), and nothing more is paid until the player steps off that plate, so the next plate in the same place (the next salesperson or lumberjack after the one before) needs a new stay.

- Commands: `payTowardsPurchase(game, purchase, amount) → Result<"invalid_amount" | "unavailable" | "overpay" | "insufficient_funds">`
- Queries: `getPaid`, `getRemainingCost`, `getMaterialsBrought`, `getRemainingMaterials`, `isPurchaseAvailable` (state), `getPurchaseHold(game, purchase)` (0..1 of the wait, for the plate), `createSiteInventory(building)` (a new game's plot)
- System: `purchasesSystem`
- Events: `purchasePaid { purchase, amount }`, `purchaseCompleted { purchase }`
- Render: `PurchasePads` (a `PayPlate` per purchase, a bigger one for constructions, its hammer over a one-line "logs + money" row with big icons; the construction site on empty booth plots: bare ground, lumber and a sign) and `LumberYardSite` (while the lumber yard can be built: a rounded plot of packed dirt in the snow's soft style (`createDirtTextures` in `core/render/ground/groundTextures.ts`: the same gentle drifts as relief, in browns) round where the crib and the camp will stand, in soft snowbanks, fenced by short snow-capped posts with golden rope sagging between them and wrapped round each, a small entrance, the build plate just inside in front of the sign, striped A-frame barriers, a glowing lantern on the front-right corner post, a big wooden BUILD sign (hammer and the localised `world.build`) in the middle, and the logs brought piling up between stakes; layout and geometry in `render/yardSiteGeometry.ts`, `MAP.lumberYard`; scenery only)

Depends on: economy, inventory, marketplace, player, progression, staff, storage, terrain

### tutorial (`src/game/features/tutorial/`)

Responsibility: in-world guidance: catch fish → sell → collect the cash → hire the first fisherman, then it pauses (`done`; players have the hang of it by then). Once the map reaches level 2 it picks up again to build the lumber yard: `chop_logs` (pointing beside the trunk of the tree nearest the player, or at a drop pad when the bag is too full to chop: the yard's build plate if it holds logs), `deliver_logs` (the build plate while carrying logs, else back to a tree, until its plot has all 20), `build_yard` (pay the $250: the plate when affordable, else the cash or earning, as for the first fisherman), then it is `finished`. The step is saved; a save on a retired step (`hire_salesperson`) loads as done. "Fish" always points at the free dock nearest the market.

- Queries: `getTutorialTarget(game)` (where the guide points; null while done or finished)
- System: `tutorialSystem`
- Render: `GuideArrow`, the only guidance (no text): a trail of chunky golden chevrons (one instanced mesh, shadow-casting) flowing on the snow from the player towards the target, with a shine running along it (at most ~7 m, stopping short of it), and a spinning arrow bouncing over the target (squashing as it lands) with two rings pulsing out under it. Shapes in `guideShapes.ts`

Depends on: economy, gathering, inventory, marketplace, player, purchases, staff, storage, terrain

### persistence (`src/game/features/persistence/`)

Responsibility: the versioned save format (rules: `.claude/skills/persistence/SKILL.md`).

- `createSave(state) → CurrentSave`, `parseSave(json) → { ok, save } | { ok: false, reason }`, `restoreState(save, fresh) → GameState`, `SAVE_VERSION`
- Version 2 adds `economy.cash` (uncollected money per pile); version 1 saves migrate with empty piles
- Version 3 adds `staff.levels` (upgraded workers); version 2 saves migrate with everyone at level 1
- Version 4 adds `terrain.level` (the map level); version 3 saves migrate at level 1. An unknown level restores as 1, and a paid house upgrade always restores its level
- Version 5 adds `sawmill.built` (dropped again in version 7); version 4 saves migrate unbuilt. Inventories keep their content limits (the storage and counters are sized by the map level), and counts are clamped per good
- Version 6 drops `staff.levels` (fisherman upgrades were removed); version 5 saves migrate with the money put towards the old `fisherman_N_level_M` purchases refunded to the wallet, and fishermen's bags clamped to the one bag size
- Version 7 drops `sawmill` (the sawmill and planks were removed); version 6 saves migrate with the sawmill's purchase money, the logs on its plot and in its log pile ($3 each) and every plank anywhere ($4 each) refunded to the wallet, and the `site:sawmill`, `sawmill:logs` and `sawmill:planks` inventories dropped. Lumberjacks hired after the sawmill stay hired
- Version 8 keeps the shape; the lumber yard became a construction (logs and money, `site:lumber_yard`). Version 7 saves that already used it (a lumberjack hired or logs in the crib) get it built for free (paid, its 20 logs on the plot); others resume a finished level 2 tutorial at `chop_logs`. Whether the yard stands is restored from its completed purchase, which sizes the storage

Depends on: content only

## Level 2: Forest and log crib

The house upgrade grows the map (terrain), opens the forest to chopping (gathering, terrain), makes the counters keep logs and lets customers order them (marketplace, customers), and offers the lumber yard's construction (purchases: 20 logs + $250 on its build plate, the tutorial's level-2 steps). Building it opens the log crib (storage, 500 logs) and the lumber camp, where three lumberjacks can be hired (purchases, staff). There is no processed good: logs are chopped, stored and sold.

## Game root (`src/game/root/`)

Not a feature; composes them.

- `createGame({ seed, save })`, `stepGame(game, dt)`, `SYSTEMS`, `createNewGameState()`
- `simulate.ts` (tests and tools): `advanceSeconds(game, s)`, `placePlayer(game, point)`, `placeAtBooth(game, booth)`, `fishIn(game, inventory)`, `reachLevel2(game)` (buys the house upgrade as in play), `AWAY` (a point where the player triggers nothing)
- `scene/`: `GameCanvas.tsx` (the canvas: quality tier, sky and fog, the simulation's `useFrame`, lights, camera, context-loss reporting), `FrameDriver.tsx` (the game's one `requestAnimationFrame` loop: asks the frame governor each refresh, advances the canvas, reports tier changes; stopped while paused), `GameScene.tsx` (every feature's world renderer in draw order; adding one is one line), `SceneLighting.tsx` (lights; fits the sun's shadow box to the screen, `SHADOWED_HEIGHT`), `qualityTiers.ts` (`tierAt(index)`, `TIER_COUNT`, `TOP_TIER_INDEX`: low, reduced, medium, high), `PerfReadout.tsx` (`?perf` in the address shows frame rate, late frames, tier and canvas size in any build)
- `scene/inventoryAnchors.ts`: where each inventory is in the world for flying units (`createAnchorResolver(game, clock)`, by inventory and resource: the storage's fish basket or the log crib, counters, the lumber yard's plot, backs)
- `gameRuntime.ts`: fixed-step loop, render clock and autosave (every 3 sim seconds, on page hide, and on unmount) into a `SaveTarget { write, clear }`; `discardSave()` stops saving for good and deletes the save
- `storage/`: `browserStorage.ts` (the only `localStorage` access: `readItem`, `writeItem`, `removeItem`, failures are results), `saveStorage.ts` (`loadSave`, `writeSave`, `clearSave`), `deviceSettings.ts` (sound, language and the quality tier the device held last, `loadQualityLevel` / `writeQualityLevel`, under their own keys)
- `gameSounds.ts`: `connectGameSounds(game, { muted })`. Event → sound, with every sound's file, volume, throttle, voice cap, pitch jitter and streak in one table (a deep thunk with a crack per chop hit, climbing in pitch towards the fall, and a whoosh and thud when a tree falls, fading out within 30 m of the player so lumberjacks far away stay quiet; a rising bloop and bells when a tree grows back within 22 m; the player's own hits and falls also tap the phone's vibration); `playUi(id)` plays menu feedback (`UI_FEEDBACK`: sound and vibration per id)
- `menu/GameMenu.tsx`: top-right menu (sound, language, restart with confirmation; icons in `menuIcons.tsx`). The root pauses the canvas while it is open; restart discards the save and reloads behind a fading loading screen
- `debugHandle.ts`: dev-only `window.__arcticGame` (`advance`, `placePlayer`, `move`, `grantMoney`, `trees`, `reset`) used by Playwright, and `window.__arcticScene` (`gl`, `scene`, `camera`) for profiling and counting what is drawn

## Text and languages (`src/game/core/i18n/i18n.ts`)

Not a feature; the i18next setup every UI and world label uses. Catalogs: `src/game/content/locales/en.ts` (reference, defines `Messages`) and `ru.ts` (must match it; a unit test also checks keys and `{{placeholders}}`).

- `useTranslation()` (re-exported from react-i18next; importing it from here guarantees the instance is initialised), `i18n` (for `i18n.t` and `i18n.language` inside `useFrame`)
- `LANGUAGES` / `LANGUAGE_IDS` / `Language`, `isLanguage`, `detectLanguage(navigator.languages)`, `getLanguage()`, `setLanguage(language)` (synchronous), `useLanguage()`
- `formatNumber(value)`: whole number with the current language's grouping. Labels that write text in `useFrame` also compare `i18n.language`, so they rewrite on a language change
- Adding a language: a catalog typed `Messages` plus an entry in `LANGUAGES`

## Shared building blocks (`src/game/core/`)

Not features; generic pieces to reuse before writing new ones. `core/render/` is grouped by what a piece is for: `characters/`, `models/` (loading, props, merged and procedural geometry), `stacks/` (piles of goods), `ground/` (pads, rings, ground textures), `plates/` (pay and transfer plates), `labels/`, `seeThrough/`, `camera/`, `lighting/`, `motion/` (interpolation, pops, arc flights) and `instancing/` (instanced-mesh helpers).

- Movement (`movement/mover.ts`): `createMover`, `createRouteWalker`, `moveTowards`, `walkTo(walker, point)`, `setRoute`, `followRoute`, `isAtTarget`, `isMoving`, `faceTowards(mover, point)`, `takeStride` (footsteps), `NO_ROUTE`
- Shapes (`math/convexPolygon.ts`, `math/superellipse.ts`): `createConvexPolygon`, `signedDistance`, `pushCircleOut` (keep out: the pond, and the fence from outside), `keepCircleInside` (keep in: the fence from inside); `superellipseOutline(shape, count)` (points around a rounded box, densest in its corners)
- Amounts (`math/amount.ts`): `isWholeAmount(n)` (validation for every Result command), `amountPerStep(total, seconds, dt)` (a steady drain that finishes in about `seconds`)
- Noise (`random/hashNoise.ts`): `hashNoise(n, scale, offset)`, stable per-index variation for render layouts (not gameplay; that uses the seeded RNG)
- Interpolation (`render/motion/interpolate.ts`): `interpolateMover(mover, alpha, out)`, `progressBetweenSteps(progress, seconds, alpha)` (smooth rings between steps), `lerp`, `damp`
- Ground markers (`render/ground/groundMarkers.ts`): `GROUND_MARKER` (heights and render orders of pads, plates and rings, so they never fight) and `MARKER_COLORS` (fish, take, sell, chop, regrow)
- `ProgressRing` (a filling ring on the ground; `RingFillGeometry` + `setRingFill` for rings drawn by a parent), `GroundPad`, `PayPlate`, `TransferPlate` (the pay plates' slab and corner marks with one arrow, for handing goods over: `direction` in or out, `buildingSide` where the building stands (west by default, the storage), an optional `badge` with the good's icon; `transferPlateCanvas.ts`)
- `Campfire` (`render/fire/Campfire.tsx`): flames, sparks, a halo and a glow on the ground, at its parent's origin (the lumber camp, the village square)
- Glows (`render/lighting/glowTexture.ts`): `createGlowTexture(stops)` (a small round gradient texture for halos and light on the ground), `LANTERN_GLOW_STOPS`
- Labels (`render/labels/`): `WorldLabel({ y, isVisible?, zRange?, children })` (a DOM chip above the point of its parent group; `isVisible` is polled each frame, so pooled labels show and hide without React state; `zRange` stacks it against other labels, nearer ones on top). The chips are rendered by one `LabelLayer` (a DOM sibling of the canvas, mounted by `Game`) and placed by one `LabelProjector` (inside the canvas, last, so it runs after every renderer has moved its objects): one projection pass over all labels per frame, which skips hidden ones and writes a transform only when a label moved on screen. `StockLabel` (a chip per resource: icon + count/capacity, warning colour when empty or full, hidden while the resource has no room), `useLiveText(read, format, decorate?)` (rewrites a label's text only when the value or language changes)
- Resource icons: `RESOURCE_VISUALS` (`render/stacks/resourceVisuals.ts`: emoji, model, stacking), `ui/ResourceIcon` (HUD and labels), `drawResourceIcon(ctx, resource, x, y, size)` (`render/stacks/resourceIcons.ts`, for canvas textures)
- Stacks (`render/stacks/`): `UnitStack` (any instanced pile, laid out by a `StackLayout`; an empty pile is not drawn and a filled one is culled by the bounds of the units it shows; `stagger: "x" | "z"` nests alternate layers like a woodpile along the axis across the logs), `ResourceStack` (a resource's units, each from `getResourceMesh`: a props.glb node or a model built in code, as named by `RESOURCE_VISUALS[resource].model` (the log is built: `logModel.ts`); with `fullAt` above `capacity` it grows in proportion, so a big store still fills visibly to the top), `CarriedStack` (what a character carries, one stack per good, piled up their back; goods with `towerShown` in `RESOURCE_VISUALS` (logs) ride as a tower, one across the shoulders per layer, up to that many shown)
- Characters (`render/characters/`): `AnimatedCharacter` (a rigged character following a pose polled each frame; it owns its animation mixer and, while its pose is not visible (pool slots, unhired workers), stops its animations and skips its bones' matrix updates, so a hidden character costs nothing per frame; `y` lifting it off the ground (eased, so a sitter hops onto a seat); `rightHand` is held in the right fist, a portal into the rig's `arm-right` bone, while the pose says `holding`), `HeldAxe` (the big axe built in `render/characters/axeModel.ts`, held along the arm by the player and the lumberjacks while they chop; `CHOP_SWING_START` starts the swing animation so its strike lands on each simulated axe hit), `loopStart` (where an animation starts, 0..1)
- Frame governor (`loop/frameGovernor.ts`): `createFrameGovernor({ levels, startLevel })` → `tick(nowMs)` (seconds the frame to draw covers, or 0 to skip this refresh), `resume()`, `level`, `stats`. Decides the frame pacing and the quality level from `requestAnimationFrame` timestamps alone; behaviour in `docs/PERFORMANCE.md`
- Sun shadow (`render/lighting/sunShadow.ts`): `SUN_OFFSET`, `fitShadowBox(points)` (the box, in the sun's view, around points given relative to the camera's focus), `setShadowBox(light, box, texelsPerMetre)`, `aimSun(light, focus)` (follows the focus in whole shadow texels), `isInShadowBox`
- `shakeCamera(amount)` (`render/camera/cameraShake.ts`): impacts jolt the camera; `CameraRig` adds `stepCameraShake` every frame
- `animatePop(group, shown, pop, delta, instant)` (`render/motion/popWhenBuilt.ts`): a building or part of one pops up when it appears (market sections, the log crib, the lumber camp)
- Flying effects (`render/motion/arcFlights.ts`): `createFlightPool`, `launchFlight`, `advanceFlight`, `arcPosition`; a fixed pool of arcs shared by `TransferFx` and `CashFx`
- Instancing (`render/instancing/`): `createTransformScratch()` (reused position/rotation/scale/matrix objects for writing instance matrices without allocating); `showInstances(mesh, count)` (sets how many instances are drawn after their matrices were written, and hides the mesh at zero: an empty instanced mesh otherwise still costs a full draw setup); `boundInstances(mesh, margin?)` (recomputes the bounds from the instances shown and turns frustum culling on, for instanced meshes whose units stay put); `instancedMaterial(material)` (a cached copy of a shared material for instanced meshes, so one material is never used by both plain and instanced meshes, which makes three.js re-resolve its shader program on every switch); `SHADOW_MATERIALS` (`instanced`, `tinted`, `skinned`: the `customDepthMaterial` for a shadow-casting mesh of that kind, for the same reason in the shadow pass)
- `skipMatricesWhileHidden(object)` (`render/characters/hiddenSubtree.ts`): a hidden object stops updating its subtree's world matrices (three.js otherwise walks hidden subtrees every frame)
- `paintGeometry(geometry, color)` (`render/models/paintGeometry.ts`): one colour on every vertex, for flat-coloured parts merged into one `vertexColors` mesh (cash bundles, the fence); `placePart(part, color, x, y, z, rotX?, rotY?, rotZ?)` and `mergeParts(parts)` build a procedural building from such parts (the market stall, the log crib, the lumber camp)
- `chunkPieces(pieces, size)` (`render/models/propChunks.ts`): groups static props by square on the ground, one `MergedProps` per square, so scenery spread over the whole map (rock walls, the forest) is culled per square instead of drawn whole

## Pay plates (`src/game/core/render/plates/PayPlate.tsx`)

Not a feature; the one look for every place the player pays. A see-through dark slab on the ground with white rounded corner marks, a white icon for what it buys, and the price still due (green when affordable). Upgrade plates add a green up-arrow badge to the icon. No text, so plates need no translation. While the player stands still before paying, the frame is traced solid clockwise from the top (the loading); the paid share fills the slab from the bottom.

- `PayPlate({ x, z, width, depth, icon, upgrade?, read })`: `icon` is a `PlateIcon` (`plateIcons.ts`: single-path vector glyph and its viewBox size, drawn with a cached `Path2D`); `upgrade` adds the badge; `read(view)` fills a reused `PayPlateView` every frame (`visible`, `price`, `hold` 0..1, `paid` 0..1, `affordable`)
- Purchase icons (`purchases/render/purchaseVisuals.ts`): fisherman = fish on a hook, salesperson = a person with a banknote, booth = storefront, house upgrade = house (with the upgrade badge), lumberjack = axe, construction = hammer. A new plate kind adds its glyph next to its owner's render config and a credit in `public/ASSETS.md`
- Drawn into a small canvas texture (`payPlateCanvas.ts`: `drawPayPlate`, `PLATE_STYLE`, `PLATE_PIXELS_PER_METRE`), redrawn only when something it shows changes
- The paying rule (stand still, 0.5 s wait, step off after a purchase) lives in purchases; a new kind of payment reuses both

## See-through buildings (`src/game/core/render/seeThrough/seeThrough.ts`)

Not a feature; a rendering helper. When a building hides most of the player, a soft round cut opens in it around them: only its outer surface is drawn there, at 20%, over what is behind the building. Its insides never show.

- `MergedProps` takes `seeThrough` to opt a building in (the house, each square of forest; the market stall uses `SeeThroughMeshes` directly); it renders `SeeThroughMeshes`, which measures every frame how much of the player the building hides and draws the depth pass only while the cut is open
- `ResourceStack` takes `insideSeeThrough` for stock kept inside such a building (the storage pile), so the cut never shows it; other meshes can use `getSeeThroughContentsMaterial(material)` with render order `SEE_THROUGH_RENDER_ORDER.contents`
- `setSeeThroughTarget(x, z)`: called every frame by `CameraRig` with the interpolated player position
- Lower level: `createSeeThroughBuilding(parts)` (one building's materials, triangle BVHs, bounding sphere and how open its cut is), `hiddenShare(building, toWorld, camera)` (0-1 of the player's body hidden; a building whose bounding sphere the sight lines to the player cannot touch costs one sphere test and no rays), `updateSeeThrough(building, toWorld, camera, delta)` (`toWorld` is the building's world matrix), `getSeeThroughDepthMaterial()`
- Look and timing: `SEE_THROUGH` (radius, feather, opacity, body points tested, hidden share where it starts and fully opens, speed)
