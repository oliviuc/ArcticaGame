"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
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

/** Height of `count` units of `resource` stacked in `layout`. */
function stackHeight(resource: ResourceId, count: number, layout: StackLayout): number {
    const visual = RESOURCE_VISUALS[resource];
    const layers = Math.ceil(count / (layout.columns * layout.rows));
    return layers * visual.thickness * visual.scale;
}

/**
 * A mixed load on someone's back: each resource's stack on top of the one before (fish, then
 * logs, then planks), one draw call per resource.
 */
export function CarriedStack({ capacity, count, layout }: CarriedStackProps) {
    const groups = useRef<(Group | null)[]>([]);
    useFrame(() => {
        let y = 0;
        for (let i = 0; i < RESOURCE_IDS.length; i++) {
            const resource = RESOURCE_IDS[i];
            if (!resource) continue;
            const group = groups.current[i];
            if (group) group.position.y = y;
            y += stackHeight(resource, count(resource), layout);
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
                        capacity={capacity}
                        count={() => count(resource)}
                        layout={layout}
                    />
                </group>
            ))}
        </>
    );
}
