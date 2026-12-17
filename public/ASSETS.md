# Third-party assets

## Style

- **Main source: Kenney** (kenney.nl), all **CC0**. Low-poly, flat-shaded, no outlines, textured with each pack's small `colormap.png` palette atlas.
- Packs in use: Mini Characters (people), Holiday Kit (snowy scenery and the cabin), Survival Kit (fish, crates, shelters), Mini Market (counters). Fill gaps from other Kenney packs first.
- Scale: 1 unit = 1 m, Y-up, origin at the bottom centre. Pack scales and per-model overrides are set once in `scripts/build-assets.mjs` (mini characters ×2.6 ≈ 1.8 m tall; Holiday Kit ×2.5, so a wall tile is 2.5 m; Survival Kit ×2.7; Mini Market ×2.7).
- Originals with their licence files are in `assets-src/kenney/` (a few spare pieces from the same packs are kept there unbuilt); `npm run assets` rebuilds the shipped GLBs.

## In-game graphics

The HUD glyphs, village chart and resource illustrations in `HudIcons.tsx`, `VillageMap.tsx` and `core/ui/ResourceIcon.tsx` are original inline SVG. The winter hat, Aurora particles, snow trail, falling snow, snowberry bushes, lanterns and strings of lights use procedural Three.js geometry. They use the existing Kenney character rig and scenery. The dash, reel and collection cues reuse the audio credited below.

The balloon, lighthouse, pennants, dock details, raw and seared steaks and enamel tins use original procedural geometry. The cargo stamps, cup, waypoint and goods on signs use original SVG and Canvas paths in `features/freight/ui`, `root/Quest.tsx` and `core/ui/resourceArt.ts`. The ice and water effects use procedural textures and shaders. All new sounds reuse the credited clips below with pitch and timing changes.

## Models

| File                                                                                                                                                        | Source pack                                                       | Author | Licence |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------ | ------- |
| `models/characters/character-soldier.glb` (player)                                                                                                          | Mini Characters 2.0, https://kenney.nl/assets/mini-characters     | Kenney | CC0     |
| `models/characters/character-male-b.glb` (fishermen)                                                                                                        | Mini Characters 2.0, https://kenney.nl/assets/mini-characters     | Kenney | CC0     |
| `models/characters/character-female-a.glb` (customer)                                                                                                       | Mini Characters 2.0, https://kenney.nl/assets/mini-characters     | Kenney | CC0     |
| `models/characters/character-female-c.glb` (customer)                                                                                                       | Mini Characters 2.0, https://kenney.nl/assets/mini-characters     | Kenney | CC0     |
| `models/characters/character-male-d.glb` (customer)                                                                                                         | Mini Characters 2.0, https://kenney.nl/assets/mini-characters     | Kenney | CC0     |
| `models/characters/character-male-e.glb` (customer)                                                                                                         | Mini Characters 2.0, https://kenney.nl/assets/mini-characters     | Kenney | CC0     |
| `models/characters/character-employee.glb` (sellers)                                                                                                        | Mini Market (Mini Shop 2.1), https://kenney.nl/assets/mini-market | Kenney | CC0     |
| `models/props.glb`: snowy trees, rocks, snow pile, snow bunker, cabin pieces, wood floor, lantern, long sled, sled, bench, snowmen (with and without a hat) | Holiday Kit 2.0, https://kenney.nl/assets/holiday-kit             | Kenney | CC0     |
| `models/props.glb`: fish, barrels, boxes, signposts, planks, wood, old floor, campfire pit, workbench, bucket, chest                                        | Survival Kit 2.0, https://kenney.nl/assets/survival-kit           | Kenney | CC0     |
| `models/props.glb`: freezer (booth counter)                                                                                                                 | Mini Market (Mini Shop 2.1), https://kenney.nl/assets/mini-market | Kenney | CC0     |

## Procedural (no third-party asset)

- **Fishing pond** (`src/game/features/terrain/render/pond/Pond.tsx`): water, the ice wall and bands along the shore, and the hexagonal ice floes are simple generated meshes in flat palette colours. The fish swimming under the surface reuse the Survival Kit `fish` model as a flattened, tinted silhouette. The docks are built from Survival Kit pieces (`floor-old`, `box`, `barrel`); only the fishing rod is a plain cylinder (no Kenney pack has a rod).

- **Fence** (`src/game/features/terrain/render/fence/fenceGeometry.ts`): the palisade around the map, its lantern posts and the gate are simple generated shapes (six-sided stakes with pointed tips, boxes, four-sided roofs) in Kenney palette colours with flat shading, merged into one mesh. None of the packs in use has a palisade.

- **Market stall** (`src/game/features/marketplace/render/marketStallGeometry.ts`, `MarketStall.tsx`): the wooden counter, deck, posts, striped awning with its scalloped edge, bulbs and the sign board are simple generated shapes in Kenney palette colours with flat shading, one merged mesh per section; the sign's face is painted on a canvas with the localised name. None of the packs in use has a market stall.

- **Arctic char** (`src/game/core/render/models/fishModel.ts`). The leaping catch, carried stacks, storage and market share an original tapered model with a copper belly, forked tail and paired fins. The pond uses the same mesh with a swimming motion in the vertex shader. Splash droplets, the bobber stripe and glints are also generated in code.
- **Village and docks**. Original generated timber cottages, windows and chimney smoke (`Cottages.tsx`), snow lighting (`StreetLight.tsx`), mooring posts, ropes and storm lanterns (`DockFrame.tsx`), snow-capped workshop awnings (`productionGeometry.ts`) and the order effects use Three.js geometry and canvas textures.
- **Fish basket** (`src/game/features/storage/render/fishBasketGeometry.ts`): the storage where fish are kept, a big round woven basket (straw bands, rods, stakes, a rolled rim and rope handles) built in code in palette browns with flat shading, one mesh. No pack in use has a basket. It replaces the Survival Kit `structure-roof` shelter, which is no longer shipped.

- **Logs** (`src/game/core/render/models/logModel.ts`): every log (the log crib, the lumber camp's seats and firewood, carried towers, flights, the market) is a round generated log in warm palette browns with light sawn ends showing a growth ring and the heart, so piles read as timber from the camera. Loose logs use the same model with generated rings in `features/gathering/render/logEffects.ts` and the shared glints.

- **Axes** (`src/game/core/render/characters/axeModel.ts`). The lumber camp's chopping block holds a plain axe. The player and lumberjacks share a flared blue steel variant with a bright edge and gold fittings, swung by `features/gathering/render/ChoppingAxes.tsx`. All meshes are generated in code with no third-party assets.

- **Log crib** (`src/game/features/storage/render/woodYardGeometry.ts`): the storage's open-fronted crib for logs (round posts with snow caps, round rails with sawn ends, a board floor on sleepers, snow drifts), simple generated shapes in palette browns with flat shading, one merged mesh. No pack in use has a log crib.

- **Lumber camp** (`src/game/features/staff/render/lumberCampGeometry.ts`, `LumberCamp.tsx`): the stone-ringed campfire with firewood and coals, its flames and sparks (cones and octahedra), seat logs (copies of the generated log), stumps, picnic table with a lantern and mugs, chopping block, split wood, a rick and a basket, all simple generated shapes in palette colours, merged per material. The plaid on two seat logs and the fire's ground glow are tiny canvas textures painted in code. Lanterns, the water barrel and the bucket are Kenney props from `props.glb`. No pack in use has a camp in this style.
- **Lumber yard construction site** (`src/game/features/purchases/render/yardSiteGeometry.ts`, `LumberYardSite.tsx`): the fence posts, wrapped and sagging rope, snowbanks, A-frame barriers, the corner lantern and the BUILD sign's board are simple generated shapes in palette colours, merged into one mesh. The dirt (the snow's generated drifts in browns, `core/render/ground/groundTextures.ts`), the barriers' hazard stripes, the lantern's glow and the sign's face (the MDI `hammer` glyph and the localised word) are small canvas textures painted in code. No pack in use has a construction site in this style.
- **Polar bears and clubs** (`src/game/features/hunting/render/huntingModels.ts`). Original tapered body and neck profiles, articulated head and limbs, eyes, claws and wooden clubs, all generated in code.
- **Health bars** (`src/game/core/render/labels/HealthBars.tsx`): plain instanced quads in flat colours.
- **Ore rocks and pickaxes** (`src/game/features/mining/render/miningModels.ts`): blue-violet rocks with glowing crystal clusters and the pickaxe, generated shapes in palette colours.
- **Grill stove** (`src/game/features/production/render/grillGeometry.ts`): the red enamel stove, grate, knobs, wicker basket, checkered table and the fire's glow (vertex colours), all generated in code.
- **Can factory** (`src/game/features/production/render/canneryGeometry.ts`): the body with hazard stripes, conveyor belt, press, gear, lamp, bin and pallet, generated in code.
- **Meat, steak, metal and cans** (`src/game/core/render/models/goodsModels.ts`): carried and stacked goods, generated shapes in flat colours.
- **Paper money** (cash piles, flying bills): two flat-coloured boxes built in code (`src/game/core/render/models/cashVisuals.ts`), green with a cream band, matching the palette look. No Kenney pack has banknotes. The HUD/price icon (`src/game/core/ui/CashIcon.tsx`) is an inline SVG drawn from the same colours.

## Icons

White glyphs on the pay plates, drawn from their SVG path data inlined in code (no files shipped). Flat silhouettes in plate colours, so the two sources look alike.

| Glyph                      | Used for                               | Source                                                                           | Author                     | Licence    |
| -------------------------- | -------------------------------------- | -------------------------------------------------------------------------------- | -------------------------- | ---------- |
| `fishing` (fish on a hook) | Fisherman hire plates                  | game-icons.net, https://game-icons.net/1x1/delapouite/fishing.html               | Delapouite                 | CC BY 3.0  |
| `account-cash`             | Salesperson hire plates                | Material Design Icons, https://pictogrammers.com/library/mdi/icon/account-cash/  | Pictogrammers (Templarian) | Apache 2.0 |
| `storefront`               | Booth build plates                     | Material Design Icons, https://pictogrammers.com/library/mdi/icon/storefront/    | Pictogrammers (Templarian) | Apache 2.0 |
| `arrow-up-bold`            | Upgrade badge on plates                | Material Design Icons, https://pictogrammers.com/library/mdi/icon/arrow-up-bold/ | Pictogrammers (Templarian) | Apache 2.0 |
| `home`                     | House upgrade plate                    | Material Design Icons, https://pictogrammers.com/library/mdi/icon/home/          | Pictogrammers (Templarian) | Apache 2.0 |
| `weight`                   | Backpack upgrade plate                 | Material Design Icons, https://pictogrammers.com/library/mdi/icon/weight/        | Pictogrammers (Templarian) | Apache 2.0 |
| `axe`                      | Lumberjack hire plates                 | Material Design Icons, https://pictogrammers.com/library/mdi/icon/axe/           | Pictogrammers (Templarian) | Apache 2.0 |
| `hammer`                   | Construction plates and the BUILD sign | Material Design Icons, https://pictogrammers.com/library/mdi/icon/hammer/        | Pictogrammers (Templarian) | Apache 2.0 |
| `spear`                    | Hunter hire plates                     | Material Design Icons, https://pictogrammers.com/library/mdi/icon/spear/         | Pictogrammers (Templarian) | Apache 2.0 |
| `pickaxe`                  | Miner hire plates                      | Material Design Icons, https://pictogrammers.com/library/mdi/icon/pickaxe/       | Pictogrammers (Templarian) | Apache 2.0 |
| `grill`                    | Grill construction plate               | Material Design Icons, https://pictogrammers.com/library/mdi/icon/grill/         | Pictogrammers (Templarian) | Apache 2.0 |
| `factory`                  | Can factory construction plate         | Material Design Icons, https://pictogrammers.com/library/mdi/icon/factory/       | Pictogrammers (Templarian) | Apache 2.0 |

Kenney's CC0 packs have no fishing, till or shop glyphs, so these come from the two largest free filled-icon sets. Code: `src/game/features/purchases/render/purchaseVisuals.ts` and `src/game/core/render/plates/plateIcons.ts`.

## Sounds

Converted from the packs' OGG files to mono 64 kbps MP3, leading silence trimmed and peaks normalised to -3 dBFS (`ffmpeg`); per-sound volume and pitch are set in `src/game/root/gameSounds.ts`. Style: soft, bubbly, short; no coin clinks (the sale chime is two clean sine notes).

| File                       | Used for                                                               | Source file                                                                                                                                             | Author | Licence |
| -------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------- |
| `audio/deposit-pop.mp3`    | Fishing, log pickups, handovers, cash, paying a plate                  | Interface Sounds `drop_002.ogg`, https://kenney.nl/assets/interface-sounds                                                                              | Kenney | CC0     |
| `audio/footstep.mp3`       | Footsteps (snow crunch): the player's, and everyone else's far quieter | Generated with `ffmpeg` (two muffled noise puffs low-passed at 2.3 kHz plus a faint low thump, 0.24 s); no third-party asset                            | n/a    | n/a     |
| `audio/sale.mp3`           | A customer pays (card chime)                                           | Generated with `ffmpeg` (two soft sine notes, G5 then D6, 0.4 s); no third-party asset                                                                  | n/a    | n/a     |
| `audio/unlock.mp3`         | A purchase completes (booth, hire, upgrade)                            | Generated with `ffmpeg` (three soft sine notes, C6 E6 G6, light echo, 1.2 s); no third-party asset                                                      | n/a    | n/a     |
| `audio/purchase.mp3`       | Under the unlock chime (volume 0.05)                                   | Supplied by the project owner (`applepay.mp3`, a payment-confirmation sound); **licence not verified**, check before release                            | n/a    | unknown |
| `audio/hire-call.mp3`      | A newly hired worker is on the way down                                | Generated with `ffmpeg` (a sine ping, a rising shimmer and a falling whistle, 0.74 s); no third-party asset                                             | n/a    | n/a     |
| `audio/hire-land.mp3`      | The worker touches down                                                | Generated with `ffmpeg` (a falling thump, brown and white noise for snow, a marimba arpeggio and high sine sparkles, 1.3 s); no third-party asset       | n/a    | n/a     |
| `audio/full.mp3`           | The bag is full                                                        | Interface Sounds `bong_001.ogg`, https://kenney.nl/assets/interface-sounds                                                                              | Kenney | CC0     |
| `audio/level-complete.mp3` | Level complete                                                         | Music Jingles `jingles_PIZZI02.ogg`, https://kenney.nl/assets/music-jingles                                                                             | Kenney | CC0     |
| `audio/chop.mp3`           | Each axe hit while chopping a tree                                     | Generated with `ffmpeg` (a 95 Hz thump, a 180 Hz knock with a 410 Hz overtone and a band-passed noise crack of splinters, 0.32 s); no third-party asset | n/a    | n/a     |
| `audio/tree-grow.mp3`      | Tree regrowth and multi-tree chimes                                    | Generated with `ffmpeg` (a soft sine bloop rising from 300 Hz, then bell notes E6, G6 and B6, 0.95 s); no third-party asset                             | n/a    | n/a     |
| `audio/tree-fall.mp3`      | A tree comes down                                                      | Generated with `ffmpeg` (a rising band-passed noise whoosh, then a 60 Hz thud with low-passed brown noise, 0.95 s); no third-party asset                | n/a    | n/a     |
| `audio/bonk.mp3`           | Retired club hit                                                       | Original synthesized falling sine knock with a noise tap                                                                                                |
| `audio/poof.mp3`           | An ore rock breaks                                                     | Generated with ffmpeg from a noise puff, rising squeal and sine sparkles                                                                                |
| `audio/club-impact.mp3`    | Club strike                                                            | Original damped low tones and filtered noise, 0.245 s                                                                                                   |
| `audio/powder.mp3`         | Dash or bear landing                                                   | Original layered filtered noise with a soft swell, 0.56 s                                                                                               |
| `audio/chime.mp3`          | Successful dash or gold catch                                          | Original pair of synthesized bell tones, 0.59 s                                                                                                         |
| `audio/bear-bite.mp3`      | A bear bites the player                                                | Generated with `ffmpeg` (a wobbly low growl over a rumble of brown noise, 0.42 s); no third-party asset                                                 | n/a    | n/a     |
| `audio/ouch.mp3`           | Under the bite (the player's yelp)                                     | Generated with `ffmpeg` (a quick falling sine yelp, 0.28 s); no third-party asset                                                                       | n/a    | n/a     |
| `audio/faint.mp3`          | The player is knocked out                                              | Generated with `ffmpeg` (a long, wobbling, falling whistle, 0.95 s); no third-party asset                                                               | n/a    | n/a     |
| `audio/wake-up.mp3`        | The player wakes up at home                                            | Generated with `ffmpeg` (bell notes E5, A5 and E6 with a light echo, 0.76 s); no third-party asset                                                      | n/a    | n/a     |
| `audio/clink.mp3`          | Each pickaxe blow on an ore rock                                       | Generated with `ffmpeg` (a bright metallic clink with overtones over a low thump, 0.36 s); no third-party asset                                         | n/a    | n/a     |
| `audio/sizzle.mp3`         | The grill's meat lands on the grate                                    | Generated with `ffmpeg` (a soft lead-in, then band-passed crackling noise fading out, 0.78 s); no third-party asset                                     | n/a    | n/a     |
| `audio/stamp.mp3`          | The can factory's press strikes                                        | Generated with `ffmpeg` (a lead-in, then a heavy thump with a metallic ring and a steam hiss, 0.88 s); no third-party asset                             | n/a    | n/a     |
