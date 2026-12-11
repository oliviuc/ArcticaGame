"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { Group } from "three";
import { RESOURCE_IDS, type ResourceId } from "@/game/content/resources";
import { ResourceStack } from "./ResourceStack";
import { RESOURCE_VISUALS } from "./resourceVisuals";
import type { StackLayout } from "./UnitStack";

interface CarriedStackProps {
    /** Most units of all resources together ever shown. */
    readonly capacity: number;
    /** Polled every frame: how many of `resource` are carried. */
    readonly count: (resource: ResourceId) => number;
    readonly layout: StackLayout;
}

/** How `resource` rides in `layout`: long wood as a tower, one across the shoulders per layer. */
function carryLayout(resource: ResourceId, layout: StackLayout): StackLayout {
    if (RESOURCE_VISUALS[resource].towerShown === undefined) return layout;
    return { ...layout, columns: 1, spacingX: 0, rows: 1, spacingZ: 0 };
}

/** Most units of `resource` shown on a back that holds `capacity`. */
function shownCapacity(resource: ResourceId, capacity: number): number {
    return Math.min(capacity, RESOURCE_VISUALS[resource].towerShown ?? capacity);
}

/** Height of the units shown for `count` of `resource` stacked in `layout`. */
function stackHeight(
    resource: ResourceId,
    count: number,
    capacity: number,
    layout: StackLayout,
): number {
    const visual = RESOURCE_VISUALS[resource];
    const shown = shownCapacity(resource, capacity);
    const units = shown < capacity ? Math.ceil((count * shown) / capacity) : count;
    const layers = Math.ceil(units / (layout.columns * layout.rows));
    return layers * visual.thickness * visual.scale;
}

/**
 * A mixed load on someone's back: each resource's stack on top of the one before (fish, then
 * logs, then planks), one draw call per resource.
 */
export function CarriedStack({ capacity, count, layout }: CarriedStackProps) {
    const groups = useRef<(Group | null)[]>([]);
    const layouts = useMemo(
        () => RESOURCE_IDS.map((resource) => carryLayout(resource, layout)),
        [layout],
    );
    useFrame(() => {
        let y = 0;
        for (let i = 0; i < RESOURCE_IDS.length; i++) {
            const resource = RESOURCE_IDS[i];
            if (!resource) continue;
            const group = groups.current[i];
            if (group) group.position.y = y;
            y += stackHeight(resource, count(resource), capacity, layouts[i] ?? layout);
        }
    });
    return (
        <>
            {RESOURCE_IDS.map((resource, i) => (
                <group
                    key={resource}
                    ref={(group) => {
                        groups.current[i] = group;
                    }}
                >
                    <ResourceStack
                        resource={resource}
                        capacity={shownCapacity(resource, capacity)}
                        fullAt={capacity}
                        count={() => count(resource)}
                        layout={layouts[i] ?? layout}
                    />
                </group>
            ))}
        </>
    );
}
