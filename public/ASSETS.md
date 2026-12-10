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

## Sounds

Converted from the packs' OGG files to mono MP3.

| File                       | Source file                                                                        | Author | Licence |
| -------------------------- | ---------------------------------------------------------------------------------- | ------ | ------- |
| `audio/fish-caught.mp3`    | Interface Sounds `drop_002.ogg`, https://kenney.nl/assets/interface-sounds         | Kenney | CC0     |
| `audio/transfer.mp3`       | Interface Sounds `tick_001.ogg`, https://kenney.nl/assets/interface-sounds         | Kenney | CC0     |
| `audio/hire.mp3`           | Interface Sounds `confirmation_002.ogg`, https://kenney.nl/assets/interface-sounds | Kenney | CC0     |
| `audio/full.mp3`           | Interface Sounds `bong_001.ogg`, https://kenney.nl/assets/interface-sounds         | Kenney | CC0     |
| `audio/sale.mp3`           | RPG Audio `handleCoins.ogg`, https://kenney.nl/assets/rpg-audio                    | Kenney | CC0     |
| `audio/coin.mp3`           | Casino Audio `chip-lay-1.ogg`, https://kenney.nl/assets/casino-audio               | Kenney | CC0     |
| `audio/build.mp3`          | Impact Sounds `impactWood_heavy_000.ogg`, https://kenney.nl/assets/impact-sounds   | Kenney | CC0     |
| `audio/level-complete.mp3` | Music Jingles `jingles_PIZZI02.ogg`, https://kenney.nl/assets/music-jingles        | Kenney | CC0     |
