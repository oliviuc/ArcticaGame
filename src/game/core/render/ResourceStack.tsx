"use client";

import { useMemo } from "react";
import type { ResourceId } from "@/game/content/resources";
import { getPropMesh, useProps } from "./models";
import { RESOURCE_VISUALS, type StackLayout } from "./resourceVisuals";
import { getSeeThroughContentsMaterial, SEE_THROUGH_RENDER_ORDER } from "./seeThrough";
import { UnitStack, type StackUnit } from "./UnitStack";

interface ResourceStackProps {
    readonly resource: ResourceId;
    /** Most units ever shown. */
    readonly capacity: number;
    /** Polled every frame. */
    readonly count: () => number;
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
    insideSeeThrough = false,
}: ResourceStackProps) {
    const visual = RESOURCE_VISUALS[resource];
    const { nodes } = useProps();
    const { geometry, material, matrix } = getPropMesh(nodes, visual.prop);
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
    return (
        <UnitStack
            unit={unit}
            capacity={capacity}
            count={count}
            layout={layout}
            renderOrder={insideSeeThrough ? SEE_THROUGH_RENDER_ORDER.contents : 0}
        />
    );
}
