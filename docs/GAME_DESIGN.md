# Game design

Working title: **Arctic Typhoon** (an arctic tycoon game). A mobile-first 3D game seen from an angled top-down camera, played across the full viewport in portrait or landscape.

Balance numbers live in `src/game/content/` (`balance.ts`, `buildings.ts`, `workers.ts`, `purchases.ts`); this file describes intent.

## Level 1: Fishing Business

The player starts with no money, catches fish, sells them and reinvests in employees and a bigger market until the business runs itself. A greedy bot finishes level 1 in ~5 minutes and people take a bit longer (see `level1.playthrough.test.ts`).

### World

A one-window hut at the top, with a string of lights along the snowy pines. There is a fishing pond in the bottom-left corner, with the fish basket (the storage) on its shore; the market hall to the south: one timber building with a red and white striped canvas over the front of its snowy roof and a wooden "Market" sign with a gold star for each level, its counters in front and its shelves of stock behind them in plain view. It starts as a small shop with one counter and grows, level by level, into the grandest building in the settlement (see "The market hall" below). A wooden palisade with glowing lantern posts surrounds it all. It is not a plain rectangle: its sides curve gently into wide round corners, and the player slides along the fence's curve. Tall rock cliffs stand beyond the fence, with snowy ground between them in the corners (the map limit; nothing lies beyond them). Customers come up a road from the south, through a gap in the cliffs and an always-open gate in the middle of the south fence, and leave the same way. The player never leaves through that gate.

The pond is open water sunk below the snow inside a jagged ice shore, with drifting ice floes and fish swimming under the surface. Three wooden docks stand 3 m apart along its north-east shore, up the shore from the fish basket, facing the market, each a complete fishing spot: a rod and an ice ring around its hole, and on the shore beside it a chunky wooden armchair (with a snowy backrest) turned to face the dock. Each dock is one fisherman's place; until that fisherman is hired, the player can fish there too (a blue pad marks the free docks). Fishermen take the docks furthest from the market first, so the player keeps the closest one until the last hire, after which they fetch fish from storage instead. Nobody walks on the water.

### Loop

The first arrival is on the path facing the closest dock. The game is played with one finger on a phone: drag anywhere to move (WASD or the arrow keys on a computer), and while fishing (standing still) a tap anywhere on the screen pulls the line. There are no action buttons. The red hat, white ring and trail of powder make the player easy to follow. After the first catch, loading a save returns the player to the cabin.

1. **Fish**: stand still on any free dock (walking, even against the water's edge, restarts the catch). Every 2.25 s the player catches a fish automatically. For a faster haul, tap anywhere on the screen (or press Space) while the marker crosses the green zone; the meter shows only the bar, no text, and glows green while a pull would land. The zone covers 18% of the cast and moves to a new random spot each cast, somewhere between 30% and 92%. Each perfect pull starts another cast immediately. The first two pulls land two fish each and further pulls in the streak land three. A miss leaves the automatic catch intact. Walking, missing or waiting out the cast ends the streak. Carry up to 10 fish, stacked on the back. The bag has its own room for each good: 10 fish and 10 logs can be carried at once. Goods pile up on the back in the order they were picked up (logs picked up after fish go on top of them; a good dropped off leaves the pile, and those above settle down). The ice ring fills clockwise, turning from aqua to gold as the float dips and the rod pulls down. For both player and hired fishermen, the catch bursts out of the water, flashes its copper flank at the top of the jump and bounces onto the stack. "FULL" shows over the player when the bag is full.
2. **Sell**: stand behind one of the market's counters. Carried fish go onto the market's shelves, its one storage that every counter sells from (50 fish at its first level; every fish displayed on ice, head and tail swapping, filling the front step of every bay before the back one); queued customers buy while someone operates their counter. $5 per fish. Every sale is a little party: the hall jumps, the counter's bell leaps and rings, a fan of bills bursts out of the register onto the pile, the customer hops for joy with a heart or a grin over their head, and the "+$" that pops up is bigger the more the sale paid.
3. **Collect**: customers' money does not go to the wallet. It lands as green paper money on the market's cash pile by the hall's west end (one pile for every counter), and the pile grows with every sale. The pile is a fat stack (eight bundles to a layer) that wobbles as each payment lands. Walking into a pile (1.3 m) collects everything on it: bills stream to the player, two at a time from a big pile, and the wallet counts up, punching harder with every rise, as the pile shrinks (0.35–1.2 s, longer for bigger piles; it finishes even if the player keeps walking). No button. Uncollected money never expires, can't be spent, doesn't block anyone, and the counters keep selling whether or not it is collected. The point: keep the player moving around the settlement even once everything is automated.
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

### Backpacks: carry more

Once the first fisherman is hired, a plate just east of the house's door (backpack icon with the upgrade arrow) sells a bigger backpack: 15 of each good instead of 10 for $120, then 20 for $350, then, once the map has grown, 25 for $800, one after another on the same plate. Optional, never guided, and not part of the $1,100 above. What the bag holds stays in it; the stack on the player's back shows at most 12 of a good (20 logs), so a bigger bag packs tighter instead of towering out of view. The bag-full tags, the lumber yard's quest and every drop plate follow the bag's size.

### House upgrade: the map grows

As soon as the tutorial ends (the first fisherman is hired), a plate beside the hut (house icon, $500) upgrades the house to level 2: the hut becomes the 5 x 5 m log cabin (windows, chimney, porch), and the whole map grows.

- The fenced settlement gets bigger, to the sides and to the north (about 62 x 38 m instead of 45 x 30, with squarer corners), so there is room for more. The south edge and the customers' road stay where they are. The market moves to the east side of the square, counters, cash pile, plates, queues and all (whoever is at it moves with it, and trade carries on), so it has room to grow to its biggest. Customers still come in through the south gate and turn east along their lanes.
- A village square takes the middle, right in front of the south gate: a round of cobbles with a fire burning in a stone pit, two benches turned to face it, planters of snowy berry bushes round the rim, a notice board and two lamp posts with snowflake banners. Nothing on the square is solid, everyone can walk through it; salespeople walk round the square's north side on their way between the storage and the market, as the paved walk does.
- The fence gets three more always-open gates, in the middle of its west and east sides and in its north side on the way to the log crib, and the player can walk out of them into the forest. A trodden path leads straight out of each to the cliffs.
- Inside, a cobbled path leads in from each new gate: from the north gate down past the cabin to the storage, from the east gate to the cabin's door, and from the west gate past the lumber camp (whose cobbled yard runs on up to the log crib) to the north one, so every gate joins the rest of the settlement. A branch off the north path leads to the log crib's east side, the lumberjacks' way in.
- Five timber cottages line the north street, the eastern approach and the road out of town. The red one beside the customers' road stands turned a little towards the south gate they come in through; the shore by the fish basket is left clear. Walk around their walls or follow the short paved paths from their doors. Chimney smoke drifts over the roofs and the windows and lanterns cast warm light across the snow.
- The western road links the covered cannery, lumber camp and docks. The eastern lane runs past a second fire and benches up to the grill. The grill and cannery face south. Both have room to collect goods, refill the hoppers and hire workers on the approach.
- The world beyond the fence is about 4.5 times the old map, filled with snowy pines (the same forest in every game). There is room to walk all the way round the outside of the fence; trees are solid, and the ones hiding the player turn see-through around them, like buildings.
- The cliffs move out to the new edge of the world.

### Employees

Every worker drops onto their hire pad and celebrates with a shockwave, confetti, a fanfare and a burst of goods tied to their job. The pad becomes available for the next hire once they set off.

- **Fisherman** (three). They fish at an assigned dock (1 fish / 3 s, carries 10), delivers to storage. While the storage is full they go to their dock's armchair and sit down, the catch still on their back, side-on to the camera, facing the dock (a "storage full" sign over them, hopping up onto the seat); once the storage has room for everything they carry, they get up and go to unload. Permanent.
- **Salesperson** (two, the market's cashiers, one per counter): serves at an assigned counter and keeps the market's shelves stocked from storage (carries 20). One goes when a good runs down to 3, finishing the current customer first, and with two hired one also goes to top the shelves up whenever they have room for a full bag, so they never run dry, while the other keeps selling; they never both leave the counters. Waits at storage when it is empty. They walk into the counters' lane at the hall's west end, round its back.

### Customers

Walk in through the gate and queue at the counter with the shortest line (max 5 per counter). They keep coming at the market's rate even when every queue is full: then they wait in one unbroken line that starts right under the counters' queues (between the two once the second counter opens), runs along to the gate, turns the corner and goes on down the road (21–22 places at level 1, 33–34 at level 2). The first goes to the counters as soon as a queue has room, so a counter with a line waiting never waits for its next customer. Only once it reaches where customers appear, out of sight, do they stop coming, until there is room again. Each wants a small mix of what the market sells, shown above their head as icons with counts: one good most often, sometimes two, now and then three, 1–3 of each (on the first map only fish, so 1–3 fish). They are served one good per transaction, 0.5 s each, only while the counter is operated (customers come whether or not anyone is at the market; at the front of an unoperated counter one gives up after 5 s and leaves, so there is always a trickle coming and going); a green ring around the cashier spot fills clockwise during each sale. They never get angry. Each market level brings more frequent customers (every 1.5 s, 1.1 s, 0.9 s, 0.75 s). What they buy lifts off the top of its pile on the market's shelves with a glint, flies over the counter and lands on their back one unit after another, with a sparkle as each lands; they buckle under each one and carry it all out through the gate.

**Selling is a game.** The player serves faster than a salesperson (0.3 s a sale instead of 0.5 s). Sales in a row at any counter, the player's or a cashier's, make the market's **sale streak**: each sale within 2.5 s of the last adds one, shown from the second as a flaming chip under the top bar with a bar running down the time left. Every 3 sales in the streak add $1 to the tip each customer pays on top of the price, up to $3, straight onto the cash pile, and each sale of a streak rings a bell one note higher. An empty queue or empty shelves end it ("16 sales in a row! +$48 tip"). Cashiers build it and earn the tips just like the player; serving yourself is simply faster.

**Rush hour.** Every 12 sales of one streak ring the bell for rush hour: for 12 s customers arrive two and a half times as often and walk a third faster, and tips are doubled (up to $6 a sale). A red banner counts it down, confetti cannons go off at both ends of the hall and pops keep coming off its roof, and the string lights chase. Sales made during a rush hour do not count towards the next one, so each has to be earned.

**VIPs.** VIPs are part of the market from the start; nothing unlocks them. Once the first sale is made, about one customer in eight is a VIP (never two at once). They are impossible to miss: a tall shaft of gold light stands on them (seen from across the map), a spinning crown floats over their head, a golden glow breathes at their feet, glints circle them, and their order bubble is shimmering gold with a crown. They want every good on sale (up to three), 2–3 of each, and pay triple, but only give the market 40 seconds from setting off: their bubble counts the seconds down with a draining bar, and in the last quarter the timer, beam and glow turn red and flicker. Whatever is still unserved when time runs out, they walk out ("The VIP got tired of waiting"), from the line, the queue or the counter. "VIP! Serve them in 40s for ×3 pay" announces them as they set off up the road; serving one (the player or a salesperson) sets off a fanfare, a shower of bills over the pile and confetti over the counter.

### Tutorial

A short quest name accompanies a trail of chunky golden chevrons flowing from the player towards where to go, with a shine running along it, and a bouncing, rocking arrow over the spot with rings pulsing out under it. Catch fish → sell fish → collect the cash → hire the first fisherman. While saving up, the arrow points at the cash pile once collecting it would pay for the hire. After that hire, tap **Show way** to pin the suggested upgrade. Tap again to hide the trail. All other unlocked projects remain available. Progress is saved.

### Completion

When the market is at level 2 (both counters) and all employees are hired, a "Fishing Business Established!" notification appears and play continues.

### Saving

Automatic: wallet, uncollected cash on every pile, inventories, the market's level, hires, partial payments, the map level, tutorial step, level completion, freight passport, Cup progress and loaded batches. A machine replays its short cycle with the original ingredients and tap result. Felled trees are not saved: a reload starts with every tree standing. No offline earnings.

### Presentation

The camera looks down at 53° and follows smoothly. It shows about 16 m across a portrait phone, opens wider in landscape and eases closer at a dock or working machine. Snow drifts across both maps. The star shows the current map level. Its bar tracks fishing business progress on the first map and the share of completed purchases on the expanded map. The wallet, inventory, quest and menu sit above the play area. The joystick and Sky routes button sit in the lower corners.

**See-through buildings**: when the player walks behind a building (the house, the fish storage, the market hall) or trees in the forest and it hides most of them, a soft round cut opens in it around the player. Inside the cut the building is seen as is but 80% transparent, like glass: its outside surface only, over the player and the ground behind. Its insides (inner walls, floors, stored fish) never show. Nothing happens while the player is still mostly visible, however close they stand in front of or beside a building. The cut has a soft edge, grows and fades in as the player disappears behind a building and out again as they come back into view, follows them, and never touches what is behind them.

**Menu**: the top-right button (a hamburger that folds into an X) opens a card that springs out of it over a blurred, dimmed game. The game is paused while it is open. It holds: a sound switch, a language picker (English / Русский) and "Restart game", which first unfolds a confirmation ("Start over? All progress will be lost." with Cancel / Restart). Confirming fades to the loading screen and starts a brand-new game. Resume, the X, a tap outside or Escape close it. Every control presses down visibly, plays a soft UI sound (the game's own sounds at other pitches) and gives a light vibration on phones that support it.

**Languages**: English and Russian. The first visit follows the browser's language (Russian for `ru*`, else English); a choice in the menu is remembered on the device, separately from the save. Numbers use the language's digit grouping (1,250 / 1 250).

**Currency**: one look everywhere, green paper money: a green bundle with a cream band in the world (piles, flying bills) and the matching bill icon in the HUD, on prices and on "+10" popups. Never coins or gems.

**Sound**: soft, bubbly and short. One pop does for every handover (a fish caught, a fish moving between bag, storage and the market, a cash pile collected, money paid into a plate), and a quick run of them climbs in pitch (employees make the same pop, quieter, for their catches, unloading and restocking); a soft two-note card-payment chime when a customer pays (a run of sales climbs slightly in pitch), with a bell note on top that climbs the scale through the player's sale streak, a twinkle when a VIP sets off and a fanfare when one pays, and rising bells with a fanfare as rush hour starts; the same pop for each bill paid into a plate, rising as the price fills; a soft rising three-note chime when something is bought, with a very quiet payment-confirmed sound underneath. a soft snow crunch with every other foot while the player walks (one per 1.3 m, none while pushing against a wall); employees and customers make the same step far more quietly, and only when within about 9 m of the player (fading out with distance); a woody knock with every axe hit, a whoosh and a soft thud when a tree falls (with the pop of its logs landing), a low thump for each club blow, a deeper one with a rush of snow when a bear is knocked out and a rising pop for each piece of its meat, a short warning growl when a bear rears up, a growl and a yelp when one bites, a rush of snow and a chime when it misses, a falling whistle on fainting and bells on waking up, a metal clink for every pickaxe blow, the grill's sizzle and the factory's stamp; all of them fade out with distance so workers far off stay quiet. Every sound has slight random pitch variation, repeats are throttled and overlapping copies are capped.

## Level 2: Forest and log crib

The house upgrade opens the forest and a second trade: wood.

### Chopping

In the forest, a big blue axe pops into the player's hand as soon as a pine is within reach, and one wide swing cleaves **every** pine in reach at once: three blows in 0.9 s fell them, even while walking, so running along a row mows it down in a wave. Every blow has weight: a white slash through the air, a flash on each trunk, chips and bark spraying sideways, snow shaken off the branches, the tree knocked back harder each time as its yellow ring fills, a camera jolt, a few frames of freeze and a tap of vibration, each blow higher in pitch than the last. The third blow is the big one: the trees whip over away from the player, bounce and squash in a cloud of snow.

A felled tree's logs (2) burst up in a fountain onto the snow, then fly into the bag from up to 4.5 m away, one every 0.1 s, each with a rising pop and the running `+N` tally. Logs that do not fit lie on the snow, looking just like logs (no glow), for 30 seconds of play, and fly in as soon as there is room. A full bag never stops the club or the pickaxe either: a bear's meat and a rock's metal that don't fit burst out onto the snow beside it the same way (the FULL tag shows meanwhile) and wait to be picked up. Logs share the bag with fish (10 in all).

**TIMBER chain.** Each tree felled within 2.5 s of the last adds to the chain, shown from the second tree as a badge on the right of the screen with a bar running down the time left. Each tree rings one note higher up a scale, and every tree in the chain speeds the axe up by 2% (up to +30%). Every 5th tree pays a cash bonus: $4, $8, $12, $16, then $20 each time. A chain of three or more that runs out leaves its total behind for a moment.

**Golden pines.** About one pine in 25 is golden: a turning gold star in a warm halo over its top, with glints circling it. Felling one is a jackpot: 6 logs, $30, a burst of gold sparks and banknotes flying to the player, a fanfare, the biggest jolt and a "Golden pine!" banner. Which pines are golden is rolled when the forest appears and again for each tree that grows back. Lumberjacks leave golden pines for the player.

A stump is left, which the player can walk over, with a green ring round it filling while a sapling of the same kind of tree grows out of it; after 3 minutes it springs up into a full tree with a bounce, sparkles, a puff of snow and a bright little chime (not while the player stands on it).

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

Once the lumber yard is built, a hire plate (axe icon) at the camp's south-east corner hires a lumberjack: $300 for the first, $500 for the second and $800 for the third (three at most). Each has their own seat by the fire and their own spot on the crib. A lumberjack walks out through the north gate to the nearest standing tree no one else is chopping, fells it with the same axe as the player, but one tree at a time and never a golden pine (three blows in 0.9 s, 2 logs) and moves on to the next, until their bag is full (10 logs, five trees), leaves any extra logs for the player, then brings the bag back in through the gate to the log crib and unloads them one by one. While the crib has no room for logs, they sit on their log by the fire (a "storage full" sign over them) and go back to work as soon as there is room. They walk round the fire and the seats on their way in and out of the camp, never through them. They are extras: the level 1 goal does not need them.

### Meat, metal, steaks and cans

Level 2 is not realistic and doesn't try to be: everything is big, chunky, bouncy and quick. The goods are larger than life (a third bigger than before) so every pile, stack and flight reads from the camera.

Two raw goods are out in the forest, and two machines turn them into what customers want. Customers never buy raw meat or metal: only steaks ($10) and cans of fish ($16), as often as fish, so each new good is a bigger earner than the last.

| Good  | Where from                                      | Sold for |
| ----- | ----------------------------------------------- | -------- |
| Meat  | Finding bears among the trees                   | never    |
| Steak | The grill cooks meat, one every 1.2 s           | $10      |
| Metal | Mining ore rocks outside the fence              | never    |
| Can   | The can factory: one metal and one fish, 1.35 s | $16      |

All of them share the bag with fish and logs (10 in all). The market keeps them on its shelves (20, 40, 60, 80 of each by market level), and salespeople fetch whichever good it is shortest of.

### Health and polar bears

The player has health: a bar of 10 over their head, shown only while it isn't full (green, then yellow, then red, with a white trail where it drops). It refills (2 a second) once nothing has hurt them for 3.5 s. Every hit flashes the edges of the screen red, harder and longer the less health is left.

Finishing the grill brings 22 polar bears to the forest (and only the bears: the ore comes with the can factory). They follow winding trails on three sides of the village, avoiding trunks and rocks. The animals turn their heads, shift their weight and plant each paw separately. They are big: about four times the player's length, half as large again as the model. Walk into range (1.3 m from its side), full bag or not, and the club winds up and slams down every 0.5 seconds. Each blow is heavy: the game freezes for an instant, the camera kicks, stars burst, the bear flinches, flattened for a moment, but stands its ground: blows never push it back or stop it, so a bear rearing up beside the player still pounces, and clubbing one is a race against its bites (one or two land before it goes down, unless the player steps out of the pounce). Five blows (2.5 s of clubbing) knock it out: it is launched away from the blow in a backwards somersault, lands on its back in a burst of snow, and its 4 meat fly to the bag one by one, each pop higher than the last. It returns to its trail after 12 seconds.

The bears fight back. One that notices the player in the woods (within 5.5 m; an amber "!" over it) charges after them, slower than the player, and stops 1.5 m short, just out of the club's reach. There it rears up on its hind legs for 0.85 s, flushing red under a red "!", while a red ring on the snow shows how far it will reach and fills up as the moment comes. Then it pounces up to 1.7 m. A player still inside the ring is bitten: 3 off their health (four bites knock them out), a growl, a yelp, a shove, the camera jolting and the phone buzzing; the bear needs 0.7 s before it moves again. A player who walked out of the ring is missed: "DODGED!" over them, a chime, and the bear lies winded in the snow for 1.2 s, open to two free blows. Rushing in works too: a blow lands before the pounce and stops it. Several can gang up. Bears break off pursuit at the village fence, which they keep well clear of, or when the player is more than 12 m from the centre of their trail. At 0 the player is knocked out ("KNOCKED OUT!" over them, a falling whistle) for 1.6 s, then wakes up at home with full health and a bell chime, keeping everything they carry. Bears never go for hunters. Health and the bears' state are not saved: a reload finds every bear back and the player at full health.

### Ore rocks

Building the can factory reveals blue-violet boulders with glowing crystals outside the fence (they burst out of the snow one after another, the quarry's first; before that the woods hold no ore at all), including five together in the quarry, a clearing just north of the west path, one beside each of the north and east paths, and several deeper in the woods. A big pickaxe appears over the player near a rock and chips at it every 0.48 s: each blow clinks (climbing in pitch through a run), flashes, shakes the rock and pops 1 metal into the bag, or onto the snow beside the rock when the bag is full. Three blows strip its ore with a puff; the bare rock grows its ore back in 20 s.

### The grill

Once the lumber yard stands, a plot in the north-east of the settlement can be built into a grill: 12 logs and $200 on its build plate, like the lumber yard. It is a fat red enamel stove with gold knobs and a fire under its grate, a wicker basket on one side and a checkered table on the other.

It runs automatically. Raw meat dropped on its drop plate goes into the basket (up to 40). One piece after another hops onto the grate, sizzles over the fire (which roars up each time, the oven window flickering with it, steam rising), then leaps up in a spin and lands seared side up as a steak, squashing flat and springing back, before it hops onto the table: the steak store (80), with its own board counting it and a take plate for the player. It stops while the table is full, and starts again as soon as there is room.

### The can factory

Once the grill stands, build a can factory beside the west gate for 16 logs and $300. A striped yellow-and-black machine with a conveyor belt, a big stamping press on an arm, a turning gear and a warning lamp, with a metal bin at one end, a pallet at the other and a wooden crate of fish on ice against its front.

It runs by itself too, on what is brought to it: it takes both metal and fish, and never touches the fish basket. Its drop plate (a metal and a fish badge) unloads all the metal and fish the player carries, the metal into the bin and the fish into the crate (up to 40 of each). While it has both, one ingot after another rides the belt to the press with a fish hopping on from the crate, the press slams down (the lamp flashing red, steam bursting out, a heavy stamp), and a fresh can springs up wobbling and rolls on to the pallet: the can store (80), with its board and take plate. Each can uses one metal and one fish.

### Helping at a machine

A sign above each stall shows the recipe and ingredient counts. Stand near the front while a batch is running. Tap or press Space in the green zone to flip a steak or stamp a tin. A hit produces one extra item and extends the fishing combo. A missed or skipped tap still delivers the automatic output. The meter hides when there is no room for a bonus.

### Hunters and miners

Both machines can be kept fed by hired hands (three each, $200, $300 and $450), each next one offered once the one before is hired:

- **Hunters** (a plate in front of the grill, once it stands) head into the woods through separate gates, bonk bears with the same club and hits as the player (five blows a bear) until their bag holds 8 meat, two bears' worth, and bring it back to the grill's basket. While the basket is full they wait beside it ("storage full" over them).
- **Miners** (a plate south of the can factory, once it stands) walk out of the west gate to the quarry, mine its rocks with the same pickaxe until their bag holds 6 metal, and bring it back to the factory's bin, waiting there while it is full. With every quarry rock mined out, they wait at the quarry for the ore to grow back.
- **Fishermen** keep the factory's crate in fish: whenever it holds 20 or fewer and has room for a whole bag, a fisherman with a full bag walks it over to the crate instead of the basket (past the fishermen's stop), and what no longer fits goes on to the basket.

Salespeople take steaks and cans to the market like fish and logs. With all of them hired, the whole chain runs by itself while the player watches the machines.

### Tutorial, level 2

After the house upgrade the arrows guide construction of the lumber yard: chop logs (the arrow stands beside the trunk of the nearest tree, or points at the yard's build plate once the bag holds all the logs it can), bring them to the plate, back to the trees for the second bag-load, then, with all 20 logs in, pay the $250 (the arrow shows the plate once the player can afford it, else where to get the money). The yard completes the tutorial. Optional directions to the next available project then return. A short banner still announces what each new building opens.

### Village map

Tap the level badge to pause and see your position, next goal, woodland trails, live bears and available ore. The building list shows remaining costs and rewards. During the tutorial, gold arrows lead through the gates on the way out and back.

The cannery opens a personal fishing pier on the west bank. The pier stays available even after all three fishermen are hired.

### Reel combo

The fishing meter has one zone, the green one: a pull inside it lands double fish. There is no gold band. Perfect pulls within 3.25 seconds of the last one build a combo. The second hit pays $1 extra, the third $2, up to $5 per hit. A missed pull, fainting or letting the timer run out ends the combo. The automatic catch still works. The combo timer pauses with the map.

### Sky routes

Hire the first fisherman to open two balloon offers. The smaller shipment fits a starter bag. The larger one showcases the newest industry and can ask for three kinds of goods. Loading draws from the player's bag first, then storage, then the market. The market still needs stock for its customers.

The next flight replaces the current destination's perk. Tailwind increases walking speed by 35%. Bounty adds a fish to a personal catch or one product to a finished batch, within capacity. Market day raises customer prices by 50%. Flying within 60 seconds adds 10% per consecutive flight, up to 50%. Missing the window clears the express bonus and keeps the perk and stamps.

Each tour visits six different ports. The last flight includes a $150 prize, growing by $150 per tour up to $900. The first tour builds a lighthouse on the lake. Later tours ask for larger loads. The last two offers can share one remaining destination and differ in cargo and pay.

### Polar Cup

Complete a tour and build the cannery to enter from the route book. Each $250 round combines a hands-on skill, a business goal and a third challenge. Players can prepare supplies before entry, complete goals in any order and let workers contribute to sales and production. The clock runs only during play. Finishing within 60 seconds pays $950 and permanently turns the balloon blue and gold. Finishing within 120 seconds pays $600. Every other finish pays $350. The next course appears immediately, alongside the last and best times.
