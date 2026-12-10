# Performance (60fps on a mid-range phone)

- Cap `dpr` (at most 1.5-2). Keep draw calls and triangle counts low.
- Use instancing (`<Instances>` / `InstancedMesh`) for repeated objects.
- Use compressed textures (KTX2) and Draco/meshopt GLBs.
- Small shadow maps, few lights.
- Use `PerformanceMonitor` / `AdaptiveDpr` to degrade gracefully.
- Postprocessing effects must be few and justified.
- Never allocate in `useFrame`: reuse `Vector3`/`Quaternion` at module or ref scope.
