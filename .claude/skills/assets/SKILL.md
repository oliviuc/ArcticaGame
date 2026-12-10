---
name: assets
description: How models, textures, icons and sounds are sourced, licensed, styled and converted in Arctic Typhoon. Covers free packs, licences, public/ASSETS.md credits, the art style and palette, scale and orientation, and the GLB/KTX2 pipeline in scripts/build-assets.mjs. Use when adding, replacing, recolouring, scaling or converting any asset.
---

# Assets

## Sourcing

- All models, textures, icons and sounds are **free assets from online sources**. We don't author art.
- **Prefer one cohesive free pack** (e.g. a low-poly set from Kenney, Quaternius, KayKit or Poly Pizza) and fill gaps from the same author or style before looking elsewhere.
- Licences: **CC0 preferred**; CC-BY is fine with credit. No non-commercial, no-derivatives or unclear licences, and nothing ripped from other games.
- Every third-party asset gets an entry in `public/ASSETS.md`: file, source URL, author, licence.

## Consistency (nothing should look out of place)

- **One art style** across the game: same level of detail, polycount range, shading (flat vs smooth), outline/no outline and texture approach (palette atlas vs painted). The chosen style and main pack are recorded at the top of `public/ASSETS.md`.
- **One palette.** Assets from other sources are recoloured or re-materialed to match it, not dropped in as-is.
- **One scale**: 1 world unit = 1 metre, Y-up, models face +Z, origin at the bottom centre. Reference heights: person ~1.8, door ~2, small tree ~3–4. Size everything relative to these.
- Normalise scale, rotation and origin when importing (in the GLB, or once in the feature's `render/` config keyed by id), never with ad-hoc per-instance tweaks.
- Mixing sources is allowed only when no matching pack has what we need. Then adapt the model (scale, palette, materials, detail) until it matches, and check it **side by side** with existing assets in the scene before committing.

## Pipeline

- Convert to compressed **GLB** with **KTX2** textures (gltf-transform, `scripts/build-assets.mjs`), and stay within `docs/PERFORMANCE.md` budgets. Exceptions (e.g. palette textures staying PNG) are in the decision log of `docs/ARCHITECTURE.md`.
- Keep the original download outside `public/` (in `assets-src/`); only optimised files ship.
