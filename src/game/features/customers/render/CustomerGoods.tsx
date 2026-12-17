"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { InstancedMesh } from "three";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { RESOURCE_IDS, type ResourceId } from "@/game/content/resources";
import { instancedMaterial, showInstances } from "@/game/core/render/instancing/instances";
import { createTransformScratch } from "@/game/core/render/instancing/transformScratch";
import { useProps } from "@/game/core/render/models/models";
import { squashWidth } from "@/game/core/render/motion/squash";
import { getResourceMesh } from "@/game/core/render/stacks/resourceMesh";
import { RESOURCE_VISUALS } from "@/game/core/render/stacks/resourceVisuals";
import type { SceneProps } from "@/game/state/game";
import {
    backSlot,
    carriedUnits,
    createBody,
    createBodyScratch,
    landingPop,
    placeCustomerBody,
    type CustomerHauls,
} from "./customerHauls";

interface CustomerGoodsProps extends SceneProps {
    readonly hauls: CustomerHauls;
}

/** One good on every customer's back, in one instanced draw call (no shadow pass). */
function GoodsOnBacks({
    game,
    clock,
    hauls,
    resource,
}: CustomerGoodsProps & { resource: ResourceId }) {
    const visual = RESOURCE_VISUALS[resource];
    const { nodes } = useProps();
    const { geometry, material, matrix } = getResourceMesh(nodes, resource);
    const ref = useRef<InstancedMesh>(null);
    const scratch = useMemo(() => createTransformScratch(), []);
    const body = useMemo(() => createBody(), []);
    const bodyScratch = useMemo(() => createBodyScratch(), []);
    // At most `maxEach` of one good in any customer's order.
    const capacity = game.world.customers.slots.length * BALANCE.customers.order.maxEach;

    useFrame(() => {
        const mesh = ref.current;
        if (!mesh) return;
        const now = game.world.time + clock.alpha * STEP_SECONDS;
        let count = 0;
        for (const customer of game.world.customers.slots) {
            if (customer.phase === "inactive" || customer.order[resource] === 0) continue;
            const haul = hauls[customer.slot];
            if (!haul) continue;
            const carried = carriedUnits(game, customer, haul);
            if (carried === 0) continue;
            placeCustomerBody(game, customer, haul, clock.alpha, body, bodyScratch);
            if (body.size <= 0.01) continue;
            const wide = squashWidth(body.size) * visual.scale;
            const up = body.size * body.stretch * visual.scale;
            const t = landingPop(haul, now);
            for (let i = 0; i < carried && count < capacity; i++) {
                if (haul.units[i] !== resource) continue;
                const yaw = backSlot(body, haul.units, i, scratch.position);
                // The newest unit lands with a squash, a stretch and a settle.
                const pop = i === carried - 1 ? Math.cos(t * Math.PI * 2.7) * (1 - t) ** 2 : 0;
                scratch.euler.set(
                    visual.flat[0],
                    visual.flat[1] + yaw + body.heading,
                    visual.flat[2],
                );
                scratch.quaternion.setFromEuler(scratch.euler);
                scratch.scale.set(
                    wide * (1 + pop * 0.24),
                    up * (1 - pop * 0.36),
                    wide * (1 + pop * 0.24),
                );
                scratch.matrix.compose(scratch.position, scratch.quaternion, scratch.scale);
                mesh.setMatrixAt(count++, scratch.matrix.multiply(matrix));
            }
        }
        showInstances(mesh, count);
    });

    return (
        <instancedMesh
            name={resource + " on customers"}
            ref={ref}
            args={[geometry, instancedMaterial(material), capacity]}
            frustumCulled={false}
        />
    );
}

/**
 * What customers carry away: each unit they buy lands on their back (`TransferFx` flies it
 * there from the counter) and rides there as they walk out. Purely visual.
 */
export function CustomerGoods(props: CustomerGoodsProps) {
    return (
        <>
            {RESOURCE_IDS.map((resource) => (
                <GoodsOnBacks key={resource} resource={resource} {...props} />
            ))}
        </>
    );
}
