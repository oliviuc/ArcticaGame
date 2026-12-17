# Game design

Working title: **Arctic Typhoon** (an arctic tycoon game). A mobile-first 3D game seen from an angled top-down camera, played across the full viewport in portrait or landscape.

Balance numbers live in `src/game/content/` (`balance.ts`, `buildings.ts`, `workers.ts`, `purchases.ts`); this file describes intent.

## Level 1: Fishing Business

The player starts with no money, catches fish, sells them and reinvests in employees and a bigger market until the business runs itself. A greedy bot finishes level 1 in ~5 minutes and people take a bit longer (see `level1.playthrough.test.ts`).

### World

A one-window hut at the top, with a string of lights along the snowy pines. There is a fishing pond in the bottom-left corner, with the fish basket (the storage) on its shore; the market hall to the south: one timber building with a red and white striped canvas over the front of its snowy roof and a wooden "Market" sign with a gold star for each level, its counters in front and its shelves of stock behind them in plain view. It starts as a small shop with one counter and grows, level by level, into the grandest building in the settlement (see "The market hall" below). A wooden palisade with glowing lantern posts surrounds it all. It is not a plain rectangle: its sides curve gently into wide round corners, and the player slides along the fence's curve. Tall rock cliffs stand beyond the fence, with snowy ground between them in the corners (the map limit; nothing lies beyond them). Customers come up a road from the south, through a gap in the cliffs and an always-open gate in the middle of the south fence, and leave the same way. The player never leaves through that gate.

The pond is open water sunk below the snow inside a jagged ice shore, with drifting ice floes and fish swimming under the surface. Three wooden docks stand 3 m apart along its north-east shore, up the shore from the fish basket, facing the market, each a complete fishing spot: a rod and an ice ring around its hole, and on the shore beside it a chunky wooden armchair (with a snowy backrest) turned to face the dock. Each dock is one fisherman's place; until that fisherman is hired, the player can fish there too (a blue pad marks the free docks). Fishermen take the docks furthest from the market first, so the player keeps the closest one until the last hire, after which they fetch fish from storage instead. Nobody walks on the water.

### Loop

The first arrival is on the path facing the closest dock. Move with a drag, WASD or the arrow keys. Tap Dash or press Space to burst forward, even from a standstill. A dash covers 5.25 m in 0.35 s on clear ground, stops against obstacles and recharges in 1.65 s. The red hat, white ring and trail of powder make the player easy to follow. After the first catch, loading a save returns the player to the cabin.

1. **Fish**: stand still on any free dock (walking, even against the water's edge, restarts the catch). Every 1.5 s the player catches a fish automatically. For a faster haul, press Space or tap Reel while the marker crosses the green zone. The zone covers 18% of the cast and moves to a new random spot each cast, somewhere between 30% and 92%. Each perfect pull starts another cast immediately. The first two pulls land two fish each and further pulls in the streak land three. A miss leaves the automatic catch intact. Walking, missing or waiting out the cast ends the streak. Carry up to 10 fish, stacked on the back. The bag has its own room for each good: 10 fish and 10 logs can be carried at once. Goods pile up on the back in the order they were picked up (logs picked up after fish go on top of them; a good dropped off leaves the pile, and those above settle down). The ice ring fills clockwise, turning from aqua to gold as the float dips and the rod pulls down. For both player and hired fishermen, the catch bursts out of the water, flashes its copper flank at the top of the jump and bounces onto the stack. "FULL" shows over the player when the bag is full.
2. **Sell**: stand behind one of the market's counters. Carried fish go onto the market's shelves, its one storage that every counter sells from (50 fish at its first level; every fish displayed on ice, head and tail swapping, filling the front step of every bay before the back one); queued customers buy while someone operates their counter. $5 per fish.
3. **Collect**: customers' money does not go to the wallet. It lands as green paper money on the market's cash pile by the hall's west end (one pile for every counter), and the pile grows with every sale. Walking into a pile (1.3 m) collects everything on it: bills fly to the player and the wallet counts up as the pile shrinks (0.35–1.2 s, longer for bigger piles; it finishes even if the player keeps walking). No button. Uncollected money never expires, can't be spent, doesn't block anyone, and the counters keep selling whether or not it is collected. The point: keep the player moving around the settlement even once everything is automated.
4. **Store**: the storage is a big woven fish basket (capacity 100) on the pond's shore, just past the docks on the way to the market; fish settle into alternating rows, six to a layer. Both the market and storage show each of the first fish, then fill more gradually with a bounce for each arrival. The signs give the exact count: a wooden board behind the basket, and the market's own, hung under its name sign (red when a shelf is empty, counting up as each fish lands). It has a drop pad and a take pad, drawn as see-through plates like the pay plates (one arrow pointing at the storage or away from it, no text); fish move one at a time every 0.1 s.
5. **Invest**: every purchase has a pay plate on the ground (a see-through dark slab with white corner marks, an icon for what it buys and the price still due, green when affordable). Standing still on it loads it for 0.5 s (the frame traces solid, clockwise from the top), then it pays gradually from the wallet and fills from the bottom. Walking resets the wait, so crossing a plate never pays; after a purchase the player must step off before the next plate in the same place starts. Partial payments are kept.

| Purchase       | Cost | Unlocks after                                                  |
| -------------- | ---- | -------------------------------------------------------------- |
| Fisherman 1    | $50  | First sale (counted when the customer pays, before collection) |
| Salesperson 1  | $100 | Fisherman 1                                                    |
| Fisherman 2    | $150 | Fisherman 1                                                    |
| Fisherman 3    | $500 | Fisherman 2                                                    |
| Market level 2 | $200 | Fisherman 1                                                    |
| Salesperson 2  | $100 | Salesperson 1 and Market level 2                               |

Total $1,100 (220 fish). All three fishermen are hired on one plate, at the hire stop west of the docks (the far end from the market), under a timber stand with a fish sign and a lamp for each fisherman hired. Both salespeople are hired on one plate in front of the hall's west end, in plain view: the second takes it over once the first is hired and the market has its second counter. The market's next level's plate sits on a construction plot east of the hall, where it will grow (bare ground, lumber and a sign); buying it rebuilds the hall bigger. (At level 2 the market also sells logs; see below.)

### House upgrade: the map grows

As soon as the tutorial ends (the first fisherman is hired), a plate beside the hut (house icon, $500) upgrades the house to level 2: the hut becomes the 5 x 5 m log cabin (windows, chimney, porch), and the whole map grows.

- The fenced settlement gets bigger, to the sides and to the north (about 62 x 38 m instead of 45 x 30, with squarer corners), so there is room for more. The south edge and the customers' road stay where they are. The market moves to the east side of the square, counters, cash pile, plates, queues and all (whoever is at it moves with it, and trade carries on), so it has room to grow to its biggest. Customers still come in through the south gate and turn east along their lanes.
- A village square takes the middle, right in front of the south gate: a round of cobbles with a fire burning in a stone pit, two benches turned to face it, planters of snowy berry bushes round the rim, a notice board and two lamp posts with snowflake banners. Nothing on the square is solid, everyone can walk through it; salespeople walk round the square's north side on their way between the storage and the market, as the paved walk does.
- The fence gets three more always-open gates, in the middle of its west and east sides and in its north side on the way to the log crib, and the player can walk out of them into the forest. A trodden path leads straight out of each to the cliffs.
- Inside, a cobbled path leads in from each new gate: from the north gate down past the cabin to the storage, from the east gate to the cabin's door, and from the west gate past the lumber camp (whose cobbled yard runs on up to the log crib) to the north one, so every gate joins the rest of the settlement. A branch off the north path leads to the log crib's east side, the lumberjacks' way in.
- Six timber cottages line the waterfront, the north street, the eastern approach and the road out of town. Walk around their walls or follow the short paved paths from their doors. Chimney smoke drifts over the roofs and the windows and lanterns cast warm light across the snow.
- The western road links the covered cannery, lumber camp and docks. The eastern lane runs past a second fire and benches up to the grill. The grill and cannery face south. Both have room to collect goods, refill the hoppers and hire workers on the approach.
- The world beyond the fence is about 4.5 times the old map, filled with snowy pines (the same forest in every game). There is room to walk all the way round the outside of the fence; trees are solid, and the ones hiding the player turn see-through around them, like buildings.
- The cliffs move out to the new edge of the world.

### Employees

Every worker drops onto their hire pad and celebrates with a shockwave, confetti, a fanfare and a burst of goods tied to their job. The pad becomes available for the next hire once they set off.

- **Fisherman** (three). They fish at an assigned dock (1 fish / 2 s, carries 10), delivers to storage. While the storage is full they go to their dock's armchair and sit down, the catch still on their back, side-on to the camera, facing the dock (a "storage full" sign over them, hopping up onto the seat); once the storage has room for everything they carry, they get up and go to unload. Permanent.
- **Salesperson** (two, the market's cashiers, one per counter): serves at an assigned counter and keeps the market's shelves stocked from storage (carries 20). One goes when a good runs down to 3, finishing the current customer first, and with two hired one also goes to top the shelves up whenever they have room for a full bag, so they never run dry, while the other keeps selling; they never both leave the counters. Waits at storage when it is empty. They walk into the counters' lane at the hall's west end, round its back.

### Customers

Walk in through the gate and queue at the counter with the shortest line (max 5 per counter). They keep coming at the market's rate even when every queue is full: then they wait in one unbroken line that starts right under the counters' queues (between the two once the second counter opens), runs along to the gate, turns the corner and goes on down the road (21–22 places at level 1, 33–34 at level 2). The first goes to the counters as soon as a queue has room, so a counter with a line waiting never waits for its next customer. Only once it reaches where customers appear, out of sight, do they stop coming, until there is room again. Each orders 1–3 fish (shown above their head) and is served 0.5 s per transaction, only while the counter is operated (customers come whether or not anyone is at the market; at the front of an unoperated counter one gives up after 5 s and leaves, so there is always a trickle coming and going); a green ring around the cashier spot fills clockwise during each sale. They never get angry. Each market level brings more frequent customers (every 1.5 s, 1.1 s, 0.9 s, 0.75 s). What they buy lifts off the top of its pile on the market's shelves with a glint, flies over the counter and lands on their back one unit after another, with a sparkle as each lands; they buckle under each one and carry it all out through the gate.

### Tutorial

A short quest name accompanies a trail of chunky golden chevrons flowing from the player towards where to go, with a shine running along it, and a bouncing, rocking arrow over the spot with rings pulsing out under it. Catch fish → sell fish → collect the cash → hire the first fisherman. The guide then suggests a salesperson, a market extension and the cabin upgrade. While saving up, the arrow points at the cash piles once collecting them would pay for the next hire. Progress is saved.

### Completion

When the market is at level 2 (both counters) and all employees are hired, a "Fishing Business Established!" notification appears and play continues.

### Saving

Automatic: wallet, uncollected cash on every pile, inventories, the market's level, hires, partial payments, the map level, tutorial step and level completion. Felled trees are not saved: a reload starts with every tree standing. No offline earnings.

### Presentation

The camera looks down at 53° and follows smoothly. It shows about 18 m across a phone, opens wider in landscape and eases closer at a dock. Snow drifts across both maps. The star shows the current map level. Its bar tracks fishing business progress on the first map and the share of paid purchases on the expanded map. The wallet, inventory, quest and menu sit above the play area. The joystick and action button sit in the lower corners.

**See-through buildings**: when the player walks behind a building (the house, the fish storage, the market hall) or trees in the forest and it hides most of them, a soft round cut opens in it around the player. Inside the cut the building is seen as is but 80% transparent, like glass: its outside surface only, over the player and the ground behind. Its insides (inner walls, floors, stored fish) never show. Nothing happens while the player is still mostly visible, however close they stand in front of or beside a building. The cut has a soft edge, grows and fades in as the player disappears behind a building and out again as they come back into view, follows them, and never touches what is behind them.

**Menu**: the top-right button (a hamburger that folds into an X) opens a card that springs out of it over a blurred, dimmed game. The game is paused while it is open. It holds: a sound switch, a language picker (English / Русский) and "Restart game", which first unfolds a confirmation ("Start over? All progress will be lost." with Cancel / Restart). Confirming fades to the loading screen and starts a brand-new game. Resume, the X, a tap outside or Escape close it. Every control presses down visibly, plays a soft UI sound (the game's own sounds at other pitches) and gives a light vibration on phones that support it.

**Languages**: English and Russian. The first visit follows the browser's language (Russian for `ru*`, else English); a choice in the menu is remembered on the device, separately from the save. Numbers use the language's digit grouping (1,250 / 1 250).

**Currency**: one look everywhere, green paper money: a green bundle with a cream band in the world (piles, flying bills) and the matching bill icon in the HUD, on prices and on "+10" popups. Never coins or gems.

**Sound**: soft, bubbly and short. One pop does for every handover (a fish caught, a fish moving between bag, storage and the market, a cash pile collected, money paid into a plate), and a quick run of them climbs in pitch (employees make the same pop, quieter, for their catches, unloading and restocking); a soft two-note card-payment chime when a customer pays (a run of sales climbs slightly in pitch); the same pop for each bill paid into a plate, rising as the price fills; a soft rising three-note chime when something is bought, with a very quiet payment-confirmed sound underneath. a soft snow crunch with every other foot while the player walks (one per 1.3 m, none while pushing against a wall); employees and customers make the same step far more quietly, and only when within about 9 m of the player (fading out with distance); a woody knock with every axe hit, a whoosh and a soft thud when a tree falls (with the pop of its logs landing), a low thump for each club blow and a soft rush of snow when a bear is knocked out, a growl and a yelp when one bites, a falling whistle on fainting and bells on waking up, a metal clink for every pickaxe blow, the grill's sizzle and the factory's stamp; all of them fade out with distance so workers far off stay quiet. Every sound has slight random pitch variation, repeats are throttled and overlapping copies are capped.

## Level 2: Forest and log crib

The house upgrade opens the forest and a second trade: wood.

### Chopping

In the forest, a big blue axe pops into the player's hand as soon as a pine is within reach, and swings at the nearest one: two chunky blows in 0.6 s fell it, even while walking. One tree at a time, nearest first; walking along a row fells it tree after tree. Each hit flashes, scatters wood chips and snow, and rocks the tree as its yellow ring fills. The second blow sends the tree falling away from the player, bouncing in a cloud of snow. Logs tumble into the bag in a cascade, with a rising tally and a chime for a chain of trees. Each tree gives 2 logs. Chopping continues with a full bag. Extra logs bounce onto the snow and glow for 30 seconds of play. Walk over them with room in the bag to scoop them up. Each pickup and storage deposit has the same rising pop as collecting cash. Only nearby landings give the camera a slight bump. A stump is left, which the player can walk over, with a green ring round it filling while a sapling of the same kind of tree grows out of it; after 3 minutes it springs up into a full tree with a bounce, sparkles, a puff of snow and a bright little chime (not while the player stands on it). Logs share the bag with fish (10 in all).

### Storage and market

Once the lumber yard is built (below), the storage also keeps up to 500 logs, in a log crib in the north-west corner of the settlement, between the lumber camp and the north gate: an open-fronted crib of round log posts and rails with snow on top, the logs stacked inside with their sawn ends to the camera. The stack grows with every log and heaps up over the rails when the crib is full. Along its front: a drop plate (west) for the logs carried and a take plate (east). Fish stay in the fish basket, whose drop plate takes only fish. The market keeps both goods on its shelves (half as many logs as fish), the logs on racks in its east bays with their sawn ends to the camera. Customers ask for one good each: fish ($5) twice as often as logs ($3). A customer who has been seen at the front of an operated counter waits there until they get what they asked for, however long it takes; salespeople fetch whichever good the market is shortest of (for its size: half-empty on fish counts the same as half-empty on logs).

At level 2 the market can go up two more levels: level 3 ($800, offered once the house is upgraded and the market is at level 2) and level 4 ($1,200, once it is at level 3). They are extras: the level 1 "Fishing Business Established!" goal does not need them.

### The market hall

The market is one building, bought up through four levels. Every level makes it a little bigger and grander, keeps more stock and draws customers more often; there are never more than two counters.

| Level | Comes with  | Price  | Shelf bays | Keeps              | A customer every | New look                                                                                                                                                             |
| ----- | ----------- | ------ | ---------- | ------------------ | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Map level 1 | free   | 2          | 50 fish, 25 logs   | 1.5 s            | A small timber shop: one counter with a register and bell, a red and white striped canvas, the sign with one star                                                    |
| 2     | Map level 1 | $200   | 4          | 100 fish, 50 logs  | 1.1 s            | Twice as wide, a second counter, festoon lights under the canvas, a lamp post with a glowing lantern at each end and snowy pine planters                             |
| 3     | Map level 2 | $800   | 6          | 150 fish, 75 logs  | 0.9 s            | An upstairs with lit, shuttered windows behind a blue striped canvas, bunting along its eave, pennants on its gables, a porch of barrels and crates                  |
| 4     | Map level 2 | $1,200 | 8          | 200 fish, 100 logs | 0.75 s           | A clock tower with a spinning golden fish weather vane, gold trim everywhere, banners between the windows, a red and gold canvas, an ice sculpture of a leaping fish |

Logs (from map level 2) take the east-most bays (one, then two from level 3). Buying a level is a celebration: snow puffs as the old hall hops and squashes away, then the new hall springs up as confetti bursts and a golden ring runs out over the snow, the sign drops onto the roof and swings, the lamp posts, planters and porch pop up round it, the clock tower shoots up out of the roof, and last every light flickers on with a second shower of confetti off the roof and glints all over the building, the camera jolting as it lands. Trade never stops for it: the bigger market works at once.

### Building the lumber yard

Right after the house upgrade, the north-west corner of the settlement (where the log crib and the lumber camp will stand) is a construction site: a rounded patch of dug-up, pebbly dirt in soft snowbanks, fenced by short, thick posts with snow on top and golden rope sagging between them and wrapped round each, a small entrance at the front between orange-and-white striped A-frame barriers, a warm lantern glowing on the front-right corner post, and a big light-wooden sign in the middle with a hammer and "BUILD". Just inside the entrance, right in front of the sign, a wider plate (hammer icon) shows what building it still takes in one line, with big icons: "logs + money".

It takes 20 logs (ten trees, two bag-loads) and $250. Standing still on the plate drops the logs the player carries onto the site one by one, where they pile up between stakes, even with no money, and pays the money as on any plate. Once both are in, the site is gone and the log crib and the lumber camp pop up. It is an extra: the level 1 goal does not need it.

### Lumber camp and lumberjacks

South-west of the log crib, on a cobbled yard, is the lumberjacks' camp: a campfire in a ring of stones, its flames flickering and sparks drifting up, throwing a warm glow on the cobbles, with three seat logs round it (two with red plaid blankets). West of the fire stand two stumps, a picnic table with a lantern and three mugs, a chopping block with an axe stuck in it, split wood, a rick of firewood, a basket of kindling, a water barrel and lanterns. It is scenery only: nothing in it is solid.

Once the lumber yard is built, a hire plate (axe icon) at the camp's south-east corner hires a lumberjack: $300 for the first, $500 for the second and $800 for the third (three at most). Each has their own seat by the fire and their own spot on the crib. A lumberjack walks out through the north gate to the nearest standing tree no one else is chopping, fells it with the same axe as the player (two blows in 0.6 s, 2 logs) and moves on to the next, until their bag is full (10 logs, five trees), leaves any extra logs for the player, then brings the bag back in through the gate to the log crib and unloads them one by one. While the crib has no room for logs, they sit on their log by the fire (a "storage full" sign over them) and go back to work as soon as there is room. They walk round the fire and the seats on their way in and out of the camp, never through them. They are extras: the level 1 goal does not need them.

### Meat, metal, steaks and cans

Level 2 is not realistic and doesn't try to be: everything is big, chunky, bouncy and quick. The goods are larger than life (a third bigger than before) so every pile, stack and flight reads from the camera.

Two raw goods are out in the forest, and two machines turn them into what customers want. Customers never buy raw meat or metal: only steaks ($10) and cans of fish ($16), as often as fish, so each new good is a bigger earner than the last.

| Good  | Where from                                     | Sold for |
| ----- | ---------------------------------------------- | -------- |
| Meat  | Finding bears among the trees                  | never    |
| Steak | The grill cooks meat, one every 0.8 s          | $10      |
| Metal | Mining ore rocks outside the fence             | never    |
| Can   | The can factory: one metal and one fish, 0.9 s | $16      |

All of them share the bag with fish and logs (10 in all). The market keeps them on its shelves (20, 40, 60, 80 of each by market level), and salespeople fetch whichever good it is shortest of.

### Health and polar bears

The player has health: a bar of 10 over their head, shown only while it isn't full (green, then yellow, then red, with a white trail where it drops). It refills quickly (3 a second) once nothing has hurt them for 2.5 s.

Finishing the grill brings 22 polar bears to the forest. They follow winding trails on three sides of the village, avoiding trunks and rocks. The animals turn their heads, shift their weight and plant each paw separately. Walk into range with room for meat and the club hits every 0.28 seconds. Each blow briefly dazes the bear and pushes it back. Five regular strikes knock it down and yield up to 3 meat. It returns to its trail after 10 seconds.

The bears fight back. One that notices the player in the woods (within 4.2 m) waddles after them, slower than the player, and next to them rears up, flushing pink, for 1.5 s and bites: 1 off their health, a growl, a yelp, the camera jolting and the phone buzzing. Several can gang up. Bears break off pursuit at the village fence or when the player is more than ten metres from the centre of their trail. At 0 the player is knocked out ("KNOCKED OUT!" over them, a falling whistle) for 1.6 s, then wakes up at home with full health and a bell chime, keeping everything they carry. Bears never go for hunters. Health and the bears' state are not saved: a reload finds every bear back and the player at full health.

### Ore rocks

Building the grill reveals blue-violet boulders with glowing crystals outside the fence, including five together in the quarry, a clearing just north of the west path, one beside each of the north and east paths, and several deeper in the woods. With room in the bag, a big pickaxe appears over the player near a rock and chips at it every 0.32 s: each blow clinks (climbing in pitch through a run), flashes, shakes the rock and pops 1 metal into the bag. Three blows strip its ore with a puff; the bare rock grows its ore back in 20 s.

### The grill

Once the lumber yard stands, a plot in the north-east of the settlement can be built into a grill: 12 logs and $200 on its build plate, like the lumber yard. It is a fat red enamel stove with gold knobs and a fire under its grate, a wicker basket on one side and a checkered table on the other.

It runs by itself: nobody stands at it. Raw meat dropped on its drop plate goes into the basket (up to 40). One piece after another hops onto the grate, sizzles over the fire (which roars up each time, the oven window flickering with it, steam rising), then leaps up in a spin and lands seared side up as a steak, squashing flat and springing back, before it hops onto the table: the steak store (80), with its own board counting it and a take plate for the player. It stops while the table is full, and starts again as soon as there is room.

### The can factory

Once the grill stands, build a can factory beside the west gate for 10 metal and $300. A striped yellow-and-black machine with a conveyor belt, a big stamping press on an arm, a turning gear and a warning lamp, with a metal bin at one end and a pallet at the other.

It runs by itself too. Metal dropped on its plate goes into the bin (up to 40). While the basket has fish, one ingot after another rides the belt to the press, which slams down on it (the lamp flashing red, steam bursting out, a heavy stamp), and a fresh can springs up wobbling and rolls on to the pallet: the can store (80), with its board and take plate. Each can uses one fish from the basket.

### Hunters and miners

Both machines can be kept fed by hired hands (three each, $200, $300 and $450), each next one offered once the one before is hired:

- **Hunters** (a plate in front of the grill, once it stands) head into the woods through separate gates, bonk bears with the same club and hits as the player until their bag holds 6 meat, and bring it back to the grill's basket. While the basket is full they wait beside it ("storage full" over them).
- **Miners** (a plate south of the can factory, once it stands) walk out of the west gate to the quarry, mine its rocks with the same pickaxe until their bag holds 6 metal, and bring it back to the factory's bin, waiting there while it is full. With every quarry rock mined out, they wait at the quarry for the ore to grow back.

Salespeople take steaks and cans to the market like fish and logs. With all of them hired, the whole chain runs by itself while the player watches the machines.

### Tutorial, level 2

After the house upgrade the arrows guide construction of the lumber yard. chop logs (the arrow stands beside the trunk of the nearest tree, or points at the yard's build plate once the bag holds all the logs it can), bring them to the plate, back to the trees for the second bag-load, then, with all 20 logs in, pay the $250 (the arrow shows the plate once the player can afford it, else where to get the money). Then on to the grill: bring it 12 logs (from the crib, or fresh from the trees) and build it, go hunting (the arrow points at the nearest bear), bring the meat to the grill's plate and wait for the first steak, then mine 10 metal and build the can factory. The factory going up is the end of the tutorial.

### Village map and Aurora Rush

Tap the level badge to pause and see your position, next goal, woodland trails, live bears and available ore. The building list shows remaining costs and rewards. Gold arrows lead through the gates on the way out and back.

Level 2 opens with trees and fishing. Gathering by hand fills a 12-point meter. Each fish and log counts once, each piece of meat or metal twice. A full meter pays $25, gives 25% extra running speed and halves dash cooldown for 14 seconds. Extra points carry forward.

After the cannery, stay on map level 2. A personal fishing pier opens on the west bank. Repeating trails ask for 8 fish, 10 logs, 6 meat and 6 metal in turn. Each objective pays $100 and you keep the goods. Charge, boost and trail counters last for the session. The wallet, buildings and their unlocks persist.

### Timing and dash hits

The gold band covers the middle 38% of the green fishing zone. Hitting gold pays $4 on top of the catch. Successful reels and dash hits within 3.25 seconds of the last one build a shared combo. The second hit pays $1 extra, the third $2, up to $5 per hit. A missed pull, fainting or letting the timer run out ends the combo. The automatic catch still works.

With room in the bag, a dash can fell a tree, take as much ore as fits from a rock or deal three hits of damage to a bear. A successful impact reduces that dash's recharge to 0.68 seconds. The combo timer pauses with the map. A short spray of gold and a rising chime mark gold pulls and dash hits.

### Town orders

Walk to the board by the square's fire and tap **Deliver** or press **E**. You choose when to hand over goods. The board takes only the displayed quantity from your bag and pays your wallet immediately. The map shows the same request and total payout.

| Goods    | Payment | First available |
| -------- | ------: | --------------- |
| 4 fish   |     $36 | Level 2         |
| 5 logs   |     $32 | Level 2         |
| 3 steaks |     $65 | Grill           |
| 3 cans   |     $90 | Cannery         |

Requests cycle in this order, skipping locked recipes. Every third delivery earns a $60 feast bonus and starts a fresh 14-second Aurora Rush. Board progress and combos reset when reloading. Earned money remains in the save.
