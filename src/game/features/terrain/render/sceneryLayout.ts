import { MAP } from "@/game/content/map";
import type { PropPiece } from "@/game/core/render/MergedProps";
import type { PropPlacement } from "@/game/core/render/Prop";

/** Deterministic noise so decoration is identical on every load. */
function hash(n: number): number {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
}

function isClear(x: number, z: number): boolean {
    const { bounds, lake } = MAP;
    // Keep the playable rectangle and the lake shore free.
    if (
        x > bounds.minX - 1.5 &&
        x < bounds.maxX + 1.5 &&
        z > bounds.minZ - 1 &&
        z < bounds.maxZ - 2
    ) {
        return false;
    }
    const lx = (x - lake.center.x) / (lake.radiusX + 1.5);
    const lz = (z - lake.center.z) / (lake.radiusZ + 1.5);
    if (lx * lx + lz * lz < 1) return false;
    // Keep the customer road open.
    const road = MAP.customerRoad;
    if (z > road.enterLaneZ - 2.2 && z < road.exitLaneZ + 2.2) return false;
    return true;
}

/** A forest ring around the settlement, split by model for instancing. */
function forest(): Record<"tree-snow-a" | "tree-snow-b" | "tree-snow-c", PropPlacement[]> {
    const result = {
        "tree-snow-a": [] as PropPlacement[],
        "tree-snow-b": [] as PropPlacement[],
        "tree-snow-c": [] as PropPlacement[],
    };
    const kinds = ["tree-snow-a", "tree-snow-b", "tree-snow-c"] as const;
    let i = 0;
    for (let x = -34; x <= 34; x += 3.2) {
        for (let z = -40; z <= 34; z += 3.2) {
            i++;
            const px = x + (hash(i) - 0.5) * 2.4;
            const pz = z + (hash(i + 99) - 0.5) * 2.4;
            if (!isClear(px, pz) || hash(i + 7) < 0.25) continue;
            const kind = kinds[Math.floor(hash(i + 3) * kinds.length)] ?? "tree-snow-a";
            result[kind].push({
                x: px,
                z: pz,
                rotation: hash(i + 5) * Math.PI * 2,
                scale: 0.85 + hash(i + 11) * 0.45,
            });
        }
    }
    return result;
}

export const FOREST = forest();

/** Hand-placed decoration inside the settlement (never on paths or pads). */
export const DECOR: readonly PropPiece[] = [
    { id: "rocks-large", x: -15.5, z: -12, rotation: 0.4 },
    { id: "rocks-medium", x: 14.5, z: -9.5, rotation: 2.1 },
    { id: "rocks-small", x: 12.5, z: -21, rotation: 1.2 },
    { id: "rocks-small", x: -12.5, z: -22, rotation: 2.8 },
    { id: "snow-pile", x: -13.5, z: 4, rotation: 0.3 },
    { id: "snow-pile", x: 13.5, z: 1.5, rotation: 1.9 },
    { id: "snow-pile", x: 9.5, z: -5.5, rotation: 0.9 },
    { id: "snow-bunker", x: 12.5, z: 9.5, rotation: -0.4 },
    { id: "snowman", x: 5.2, z: -1.2, rotation: -0.5 },
    { id: "lantern", x: -3.4, z: 1.4 },
    { id: "lantern", x: 4.6, z: 1.4 },
    { id: "lantern", x: -4.8, z: -8.6 },
    { id: "lantern", x: 5, z: -8.6 },
    { id: "lantern", x: -9.5, z: 10.8 },
    { id: "lantern", x: 9.5, z: 10.8 },
    { id: "bench", x: 9.5, z: 2.5, rotation: -Math.PI / 2 },
    { id: "signpost", x: -13.6, z: 13.4, rotation: 0.3 },
    { id: "barrel", x: 4.6, z: -4.6 },
    { id: "box", x: 4.5, z: -3.6, rotation: 0.4 },
    { id: "sled-long", x: -13.8, z: -4, rotation: 1.4 },
    { id: "campfire-pit", x: 9, z: -2.5 },
];
