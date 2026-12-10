/**
 * Global tuning numbers that don't belong to one building, worker or purchase.
 * Everything here is in seconds, metres, metres/second or money.
 */
export const BALANCE = {
    simulation: {
        stepsPerSecond: 20,
        /** Frame deltas above this are clamped (tab switches, hitches). */
        maxFrameDelta: 0.25,
        maxStepsPerFrame: 5,
    },
    player: {
        walkSpeed: 5,
        carryCapacity: 10,
        fishingInterval: 1.5,
        /** Collision radius against buildings. */
        radius: 0.45,
    },
    /** One unit moves between inventories every `interval` seconds. */
    transfers: { interval: 0.1 },
    /** Time the player must stand on a storage or purchase pad before it reacts. */
    padStartDelay: 0.3,
    purchases: {
        /** A full price drains in about this many seconds (at least $1 per step). */
        fillSeconds: 1.6,
    },
    customers: {
        /** Seconds between spawns, indexed by the number of built booths minus one. */
        spawnIntervalByBooths: [3, 2.2, 1.6],
        orderMin: 1,
        orderMax: 3,
        maxQueue: 5,
        maxActive: 20,
        walkSpeed: 3,
    },
    /** Sim seconds between automatic saves. */
    autosaveInterval: 3,
} as const;
