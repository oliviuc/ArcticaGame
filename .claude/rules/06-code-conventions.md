# Code conventions

- TypeScript strict, no `any`.
- Function components, small files, one component per file.
- Assets: GLB for models, KTX2/WebP for textures, preload with `useGLTF.preload`.
- Keep a licence note for any third-party asset in `public/ASSETS.md`.
- Don't commit large unoptimized assets.
- Format with Prettier (`npm run format`): 4-space indent, config in `.prettierrc.json`. Run it before finishing work.
