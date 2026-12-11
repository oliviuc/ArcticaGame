"use client";

import { useMemo } from "react";
import type { ResourceId } from "@/game/content/resources";
import { useProps } from "./models";
import { getResourceMesh } from "./resourceMesh";
import { RESOURCE_VISUALS } from "./resourceVisuals";
import { getSeeThroughContentsMaterial, SEE_THROUGH_RENDER_ORDER } from "./seeThrough";
import { UnitStack, type StackLayout, type StackUnit } from "./UnitStack";

interface ResourceStackProps {
    readonly resource: ResourceId;
    /** Most units ever shown. */
    readonly capacity: number;
    /** Polled every frame. */
    readonly count: () => number;
    /**
     * The count at which the stack is full, when that is more than `capacity`: the stack then
     * grows in proportion (each unit shown stands for several), so a big store still fills up
     * visibly to the top. Labels give the exact count.
     */
    readonly fullAt?: number;
    readonly layout: StackLayout;
    /** Stored inside a see-through building: its cut must not show the stack (seeThrough.ts). */
    readonly insideSeeThrough?: boolean;
}

/** Physically shows a resource quantity as stacked models (one draw call). */
export function ResourceStack({
    resource,
    capacity,
    count,
    layout,
    fullAt,
    insideSeeThrough = false,
}: ResourceStackProps) {
    const visual = RESOURCE_VISUALS[resource];
    const { nodes } = useProps();
    const { geometry, material, matrix } = getResourceMesh(nodes, resource);
    const unit = useMemo<StackUnit>(
        () => ({
            geometry,
            material: insideSeeThrough ? getSeeThroughContentsMaterial(material) : material,
            matrix,
            flat: visual.flat,
            thickness: visual.thickness * visual.scale,
            scale: visual.scale,
        }),
        [geometry, material, matrix, visual, insideSeeThrough],
    );
    const shown =
        fullAt && fullAt > capacity
            ? () => Math.ceil((Math.max(count(), 0) * capacity) / fullAt)
            : count;
    return (
        <UnitStack
            unit={unit}
            capacity={capacity}
            count={shown}
            layout={layout}
            renderOrder={insideSeeThrough ? SEE_THROUGH_RENDER_ORDER.contents : 0}
        />
    );
}
