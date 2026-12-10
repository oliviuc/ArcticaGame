# Third-party assets

## Style

- **Main source: Kenney** (kenney.nl), all **CC0**. Low-poly, flat-shaded, no outlines, textured with each pack's small `colormap.png` palette atlas.
- Packs in use: Mini Characters (people), Holiday Kit (snowy scenery and the cabin), Survival Kit (fish, crates, shelters), Mini Market (counters). Fill gaps from other Kenney packs first.
- Scale: 1 unit = 1 m, Y-up, origin at the bottom centre. Pack scales and per-model overrides are set once in `scripts/build-assets.mjs` (mini characters ×2.6 ≈ 1.8 m tall; Holiday Kit ×2.5, so a wall tile is 2.5 m; Survival Kit ×2.7; Mini Market ×2.7).
- Originals with their licence files are in `assets-src/kenney/` (a few spare pieces from the same packs are kept there unbuilt); `npm run assets` rebuilds the shipped GLBs.

## Models

| File                                                                                                                         | Source pack                                                       | Author | Licence |
| ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------ | ------- |
| `models/characters/character-soldier.glb` (player)                                                                           | Mini Characters 2.0, https://kenney.nl/assets/mini-characters     | Kenney | CC0     |
| `models/characters/character-male-b.glb` (fishermen)                                                                         | Mini Characters 2.0, https://kenney.nl/assets/mini-characters     | Kenney | CC0     |
| `models/characters/character-female-a.glb` (customer)                                                                        | Mini Characters 2.0, https://kenney.nl/assets/mini-characters     | Kenney | CC0     |
| `models/characters/character-female-c.glb` (customer)                                                                        | Mini Characters 2.0, https://kenney.nl/assets/mini-characters     | Kenney | CC0     |
| `models/characters/character-male-d.glb` (customer)                                                                          | Mini Characters 2.0, https://kenney.nl/assets/mini-characters     | Kenney | CC0     |
| `models/characters/character-male-e.glb` (customer)                                                                          | Mini Characters 2.0, https://kenney.nl/assets/mini-characters     | Kenney | CC0     |
| `models/characters/character-employee.glb` (sellers)                                                                         | Mini Market (Mini Shop 2.1), https://kenney.nl/assets/mini-market | Kenney | CC0     |
| `models/props.glb`: snowy trees, rocks, snow pile, snow bunker, cabin pieces, wood floor, lantern, long sled, bench, snowman | Holiday Kit 2.0, https://kenney.nl/assets/holiday-kit             | Kenney | CC0     |
| `models/props.glb`: fish, barrels, boxes, roofed structure, signposts, planks, wood, old floor, campfire pit                 | Survival Kit 2.0, https://kenney.nl/assets/survival-kit           | Kenney | CC0     |
| `models/props.glb`: freezer (booth counter)                                                                                  | Mini Market (Mini Shop 2.1), https://kenney.nl/assets/mini-market | Kenney | CC0     |

## Procedural (no third-party asset)

- **Fishing pond** (`src/game/features/terrain/render/Pond.tsx`): water, the ice wall and bands along the shore, and the hexagonal ice floes are simple generated meshes in flat palette colours. The fish swimming under the surface reuse the Survival Kit `fish` model as a flattened, tinted silhouette. The docks are built from Survival Kit pieces (`floor-old`, `box`, `barrel`); only the fishing rod is a plain cylinder (no Kenney pack has a rod).

- **Paper money** (cash piles, flying bills): two flat-coloured boxes built in code (`src/game/core/render/cashVisuals.ts`), green with a cream band, matching the palette look. No Kenney pack has banknotes. The HUD/price icon (`src/game/core/ui/CashIcon.tsx`) is an inline SVG drawn from the same colours.

## Icons

White glyphs on the pay plates, drawn from their SVG path data inlined in code (no files shipped). Flat silhouettes in plate colours, so the two sources look alike.

| Glyph                      | Used for                      | Source                                                                           | Author                     | Licence    |
| -------------------------- | ----------------------------- | -------------------------------------------------------------------------------- | -------------------------- | ---------- |
| `fishing` (fish on a hook) | Fisherman hire/upgrade plates | game-icons.net, https://game-icons.net/1x1/delapouite/fishing.html               | Delapouite                 | CC BY 3.0  |
| `cash-register`            | Salesperson hire plates       | Material Design Icons, https://pictogrammers.com/library/mdi/icon/cash-register/ | Pictogrammers (Templarian) | Apache 2.0 |
| `storefront`               | Booth build plates            | Material Design Icons, https://pictogrammers.com/library/mdi/icon/storefront/    | Pictogrammers (Templarian) | Apache 2.0 |
| `arrow-up-bold`            | Upgrade badge on plates       | Material Design Icons, https://pictogrammers.com/library/mdi/icon/arrow-up-bold/ | Pictogrammers (Templarian) | Apache 2.0 |

Kenney's CC0 packs have no fishing, till or shop glyphs, so these come from the two largest free filled-icon sets. Code: `src/game/features/purchases/render/purchaseVisuals.ts` and `src/game/core/render/plateIcons.ts`.

## Sounds

Converted from the packs' OGG files to mono 64 kbps MP3, leading silence trimmed and peaks normalised to -3 dBFS (`ffmpeg`); per-sound volume and pitch are set in `src/game/root/gameSounds.ts`. Style: soft, bubbly, short; no coin clinks (the sale chime is two clean sine notes).

| File                       | Used for                               | Source file                                                                            | Author | Licence |
| -------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------- | ------ | ------- |
| `audio/gather-pop.mp3`     | A fish is caught                       | Interface Sounds `drop_003.ogg`, https://kenney.nl/assets/interface-sounds             | Kenney | CC0     |
| `audio/stack.mp3`          | A unit lands in the player's bag       | Interface Sounds `pluck_002.ogg`, https://kenney.nl/assets/interface-sounds            | Kenney | CC0     |
| `audio/deposit-pop.mp3`    | Unloading into storage or a booth      | Interface Sounds `drop_002.ogg`, https://kenney.nl/assets/interface-sounds             | Kenney | CC0     |
| `audio/sale.mp3`           | A customer pays (card chime)           | Generated with `ffmpeg` (two soft sine notes, G5 then D6, 0.4 s); no third-party asset | n/a    | n/a     |
| `audio/cash-collect.mp3`   | Each bundle collected from a cash pile | Interface Sounds `maximize_009.ogg`, https://kenney.nl/assets/interface-sounds         | Kenney | CC0     |
| `audio/cash-bonus.mp3`     | End of a big collection                | Interface Sounds `maximize_006.ogg`, https://kenney.nl/assets/interface-sounds         | Kenney | CC0     |
| `audio/payment.mp3`        | Each bill paid into a purchase pad     | Interface Sounds `pluck_001.ogg`, https://kenney.nl/assets/interface-sounds            | Kenney | CC0     |
| `audio/build.mp3`          | A booth is built                       | Music Jingles `jingles_PIZZI16.ogg`, https://kenney.nl/assets/music-jingles            | Kenney | CC0     |
| `audio/hire.mp3`           | An employee is hired                   | Interface Sounds `confirmation_003.ogg`, https://kenney.nl/assets/interface-sounds     | Kenney | CC0     |
| `audio/full.mp3`           | The bag is full                        | Interface Sounds `bong_001.ogg`, https://kenney.nl/assets/interface-sounds             | Kenney | CC0     |
| `audio/level-complete.mp3` | Level complete                         | Music Jingles `jingles_PIZZI02.ogg`, https://kenney.nl/assets/music-jingles            | Kenney | CC0     |
