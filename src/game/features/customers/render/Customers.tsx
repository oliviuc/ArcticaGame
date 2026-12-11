"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Matrix4, type InstancedMesh } from "three";
import { isMoving } from "@/game/core/movement/mover";
import { AnimatedCharacter, type CharacterPose } from "@/game/core/render/AnimatedCharacter";
import { GROUND_MARKER } from "@/game/core/render/groundMarkers";
import { interpolateMover, type GroundPose } from "@/game/core/render/interpolate";
import type { CharacterModelId } from "@/game/core/render/models";
import { RESOURCE_VISUALS } from "@/game/core/render/resourceVisuals";
import { useLiveText } from "@/game/core/render/useLiveText";
import { WorldLabel } from "@/game/core/render/WorldLabel";
import type { SceneProps } from "@/game/state/game";
import type { CustomerEntity } from "@/game/state/gameWorld";

/** Customer looks, picked by pool slot so variety needs no extra models in memory. */
const CUSTOMER_MODELS: readonly CharacterModelId[] = [
    "shopperA",
    "shopperB",
    "shopperC",
    "shopperD",
];

/** Above a customer's head: how many fish they still want. */
const BUBBLE_Y = 2.35;

function OrderBubble({ customer }: { customer: CustomerEntity }) {
    const text = useLiveText(() => customer.remaining, String);
    return (
        <WorldLabel
            y={BUBBLE_Y}
            isVisible={() => customer.phase === "approaching" || customer.phase === "queued"}
        >
            <div className="order-bubble">
                <span aria-hidden>{RESOURCE_VISUALS.fish.icon}</span>
                <span ref={text} />
            </div>
        </WorldLabel>
    );
}

function Customer({ clock, customer }: Pick<SceneProps, "clock"> & { customer: CustomerEntity }) {
    const pose = (out: CharacterPose) => {
        out.visible = customer.phase !== "inactive";
        if (!out.visible) return;
        interpolateMover(customer, clock.alpha, out);
        out.animation = isMoving(customer) ? "walk" : "idle";
    };
    return (
        <AnimatedCharacter
            model={CUSTOMER_MODELS[customer.slot % CUSTOMER_MODELS.length] ?? "shopperA"}
            pose={pose}
            castShadow={false}
        >
            <OrderBubble customer={customer} />
        </AnimatedCharacter>
    );
}

const SHADOW_RADIUS = 0.42;

function drawShadows(
    mesh: InstancedMesh,
    slots: readonly CustomerEntity[],
    alpha: number,
    pose: GroundPose,
    matrix: Matrix4,
    flat: Matrix4,
): void {
    let count = 0;
    for (const customer of slots) {
        if (customer.phase === "inactive") continue;
        interpolateMover(customer, alpha, pose);
        const y = GROUND_MARKER.height.pad;
        mesh.setMatrixAt(count++, matrix.makeTranslation(pose.x, y, pose.z).multiply(flat));
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
}

/**
 * Soft round shadows for the whole crowd in one draw call. Measured: real shadow-map shadows
 * cost 2 draw calls per customer and pushed a busy market over the 150 budget.
 */
function CustomerShadows({ game, clock }: SceneProps) {
    const ref = useRef<InstancedMesh>(null);
    const slots = game.world.customers.slots;
    const scratch = useMemo(
        () => ({
            pose: { x: 0, z: 0, heading: 0 },
            matrix: new Matrix4(),
            flat: new Matrix4().makeRotationX(-Math.PI / 2),
        }),
        [],
    );
    useFrame(() => {
        const mesh = ref.current;
        if (mesh) drawShadows(mesh, slots, clock.alpha, scratch.pose, scratch.matrix, scratch.flat);
    });
    return (
        <instancedMesh ref={ref} args={[undefined, undefined, slots.length]} frustumCulled={false}>
            <circleGeometry args={[SHADOW_RADIUS, 16]} />
            <meshBasicMaterial color="#5c7a96" transparent opacity={0.4} depthWrite={false} />
        </instancedMesh>
    );
}

/** The fixed pool of customer characters; hidden while their slot is free. */
export function Customers({ game, clock }: SceneProps) {
    return (
        <group>
            <CustomerShadows game={game} clock={clock} />
            {game.world.customers.slots.map((customer) => (
                <Customer key={customer.slot} clock={clock} customer={customer} />
            ))}
        </group>
    );
}
