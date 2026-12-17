/** The inhabited parts of the second map. Each front door opens to the south.
 * These dimensions drive the walls, footprints, paths and village map together. */
export const COTTAGES = [
    { x: -10.25, z: -1.08, width: 4, depth: 2.45, lane: 0.92 },
    { x: -6.45, z: 13.55, width: 4.3, depth: 3.1, lane: 16.5 },
    { x: -0.05, z: -14.55, width: 4.6, depth: 3.2, lane: -11.1 },
    { x: 6.35, z: -15.2, width: 4.1, depth: 3.4, lane: -11.1 },
    { x: 13.9, z: -14.65, width: 5.4, depth: 3.15, lane: -11.2 },
    { x: 21.1, z: -5.5, width: 4.35, depth: 3.75, lane: -0.4 },
] as const;
