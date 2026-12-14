"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { Group } from "three";
import { RESOURCE_IDS, type ResourceId } from "@/game/content/resources";
import { damp } from "@/game/core/render/motion/interpolate";
import { carryLayout, shownCapacity, stackBase } from "./carriedLayout";
import { ResourceStack } from "./ResourceStack";
import type { StackLayout } from "./UnitStack";

interface CarriedStackProps {
    /** Most units of any one resource ever carried. */
    readonly capacity: number;
    /** Polled every frame: how many of `resource` show as carried. */
    readonly count: (resource: ResourceId) => number;
    /** Polled every frame: the goods carried, bottom first (`getCarryOrder`). */
    readonly order: () => readonly ResourceId[];
    readonly layout: StackLayout;
}

/** How fast a good's stack settles to its new height when one below it grows or shrinks (1/s). */
const SETTLE_RATE = 16;

/**
 * A mixed load on someone's back: each good's stack on top of the goods picked up before it,
 * one draw call per resource. When a good below changes, the stacks above glide to their new
 * height instead of jumping.
 */
export function CarriedStack({ capacity, count, order, layout }: CarriedStackProps) {
    const groups = useRef<(Group | null)[]>([]);
    const placed = useRef(false);
    const layouts = useMemo(
        () => RESOURCE_IDS.map((resource) => carryLayout(resource, layout)),
        [layout],
    );
    useFrame((_, delta) => {
        const goods = order();
        const settle = placed.current ? damp(SETTLE_RATE, delta) : 1;
        for (let i = 0; i < RESOURCE_IDS.length; i++) {
            const resource = RESOURCE_IDS[i];
            const group = groups.current[i];
            if (!resource || !group) continue;
            const base = stackBase(goods, resource, count, capacity, layout);
            // A good just picked up starts where it belongs, under its first unit's flight.
            const empty = count(resource) === 0;
            group.position.y = empty ? base : group.position.y + (base - group.position.y) * settle;
        }
        placed.current = true;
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
