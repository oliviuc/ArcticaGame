"use client";

import { useMemo } from "react";
import type { ResourceId } from "@/game/content/resources";
import { getPropMesh, useProps } from "./models";
import { RESOURCE_VISUALS, type StackLayout } from "./resourceVisuals";
import { UnitStack, type StackUnit } from "./UnitStack";

interface ResourceStackProps {
    readonly resource: ResourceId;
    /** Most units ever shown. */
    readonly capacity: number;
    /** Polled every frame. */
    readonly count: () => number;
    readonly layout: StackLayout;
}

/** Physically shows a resource quantity as stacked models (one draw call). */
export function ResourceStack({ resource, capacity, count, layout }: ResourceStackProps) {
    const visual = RESOURCE_VISUALS[resource];
    const { nodes } = useProps();
    const { geometry, material, matrix } = getPropMesh(nodes, visual.prop);
    const unit = useMemo<StackUnit>(
        () => ({ geometry, material, matrix, flat: visual.flat, thickness: visual.thickness }),
        [geometry, material, matrix, visual],
    );
    return <UnitStack unit={unit} capacity={capacity} count={count} layout={layout} />;
}
