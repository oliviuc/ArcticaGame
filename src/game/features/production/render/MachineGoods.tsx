"use client";

import type { RefObject } from "react";
import type { Group } from "three";
import { STEP_SECONDS } from "@/game/content/balance";
import { PRODUCTIONS, type ProductionId } from "@/game/content/buildings";
import { useProps } from "@/game/core/render/models/models";
import { getResourceMesh } from "@/game/core/render/stacks/resourceMesh";
import { RESOURCE_VISUALS } from "@/game/core/render/stacks/resourceVisuals";
import { TRANSFER_SECONDS } from "@/game/core/render/stacks/useStackCount";
import { getProductionRuntime } from "@/game/features/production";
import type { Game } from "@/game/state/game";

export const clamp01 = (value: number) => Math.min(Math.max(value, 0), 1);
export const smooth = (value: number) => value * value * (3 - 2 * value);

/**
 * 0..1 through the unit on the machine once its input has flown in from the hopper (it lands
 * `TRANSFER_SECONDS` in), interpolated between steps; -1 with none on it yet.
 */
export function unitProgress(game: Game, building: ProductionId, alpha: number): number {
    const runtime = getProductionRuntime(game, building);
    if (game.store.getState().batches[building] === "idle") return -1;
    const { seconds } = PRODUCTIONS[building];
    const landed = runtime.timer + alpha * STEP_SECONDS - TRANSFER_SECONDS;
    return landed < 0 ? -1 : clamp01(landed / (seconds - TRANSFER_SECONDS));
}

/** Half the height of a good as it lies (its pivot sits this far up). */
export const halfThickness = (resource: keyof typeof RESOURCE_VISUALS) =>
    RESOURCE_VISUALS[resource].thickness / 2;

interface MachineGoodsProps {
    readonly building: ProductionId;
    /** Where the unit is; hidden while there is none. */
    readonly holder: RefObject<Group | null>;
    /** The input as it went in, and what it is made into: each turns about its middle. */
    readonly before: RefObject<Group | null>;
    readonly after: RefObject<Group | null>;
    /** Turn of what is made about y (a can lies across the belt). */
    readonly madeYaw?: number;
}

/**
 * The unit on a machine: its input, and what it becomes, each in a pivot group at its middle
 * with its model resting on the pivot's floor. The machine poses them every frame.
 */
export function MachineGoods({ building, holder, before, after, madeYaw = 0 }: MachineGoodsProps) {
    const { input, output } = PRODUCTIONS[building];
    const { nodes } = useProps();
    const raw = getResourceMesh(nodes, input);
    const made = getResourceMesh(nodes, output);
    const rawHalf = halfThickness(input);
    const madeHalf = halfThickness(output);
    return (
        <group ref={holder} visible={false}>
            <group ref={before} position-y={rawHalf}>
                <mesh
                    geometry={raw.geometry}
                    material={raw.material}
                    position-y={-rawHalf}
                    castShadow
                />
            </group>
            <group ref={after} position-y={madeHalf} visible={false}>
                <mesh
                    geometry={made.geometry}
                    material={made.material}
                    position-y={-madeHalf}
                    rotation-y={madeYaw}
                    castShadow
                />
            </group>
        </group>
    );
}
