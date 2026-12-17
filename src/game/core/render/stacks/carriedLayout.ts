import type { ResourceId } from "@/game/content/resources";
import { RESOURCE_VISUALS } from "./resourceVisuals";
import { displayedUnits, type StackLayout } from "./stackLayout";

/** How `resource` rides in `layout`: long wood as a tower, one across the shoulders per layer. */
export function carryLayout(resource: ResourceId, layout: StackLayout): StackLayout {
    if (RESOURCE_VISUALS[resource].towerShown === undefined) return layout;
    return { ...layout, columns: 1, spacingX: 0, rows: 1, spacingZ: 0 };
}

/**
 * Most units of one good shown on a back, unless its visual says otherwise (`towerShown`): a
 * bigger bag (the player's backpack upgrades) packs more into the same tower instead of
 * growing out of the view.
 */
const MOST_SHOWN = 12;

/** Most units of `resource` shown on a back that holds up to `capacity` of it. */
export function shownCapacity(resource: ResourceId, capacity: number): number {
    return Math.min(capacity, RESOURCE_VISUALS[resource].towerShown ?? MOST_SHOWN);
}

/** How many units show for `count` of `resource` carried (a big load grows in proportion). */
export function shownUnits(resource: ResourceId, count: number, capacity: number): number {
    return displayedUnits(count, shownCapacity(resource, capacity), capacity);
}

/** Height of the units shown for `count` of `resource` stacked in `layout`. */
export function stackHeight(
    resource: ResourceId,
    count: number,
    capacity: number,
    layout: StackLayout,
): number {
    const visual = RESOURCE_VISUALS[resource];
    // As `carryLayout`, without building a layout every frame.
    const perLayer = visual.towerShown === undefined ? layout.columns * layout.rows : 1;
    const layers = Math.ceil(shownUnits(resource, count, capacity) / perLayer);
    return layers * visual.thickness * visual.scale;
}

/**
 * How high above the stack's origin `resource` starts on a back: on top of every good picked up
 * before it (`order`, bottom first). A good not in the order goes on top of them all.
 */
export function stackBase(
    order: readonly ResourceId[],
    resource: ResourceId,
    count: (resource: ResourceId) => number,
    capacity: number,
    layout: StackLayout,
): number {
    let base = 0;
    for (const good of order) {
        if (good === resource) return base;
        base += stackHeight(good, count(good), capacity, layout);
    }
    return base;
}
