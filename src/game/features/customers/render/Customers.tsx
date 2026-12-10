"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Matrix4, type InstancedMesh } from "three";
import { AnimatedCharacter, type CharacterPose } from "@/game/core/render/AnimatedCharacter";
import { interpolateMover, type GroundPose } from "@/game/core/render/interpolate";
import type { CharacterModelId } from "@/game/core/render/models";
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

function OrderBubble({ customer }: { customer: CustomerEntity }) {
    const text = useRef<HTMLSpanElement>(null);
    const last = useRef(-1);
    useFrame(() => {
        if (customer.remaining === last.current || !text.current) return;
        last.current = customer.remaining;
        text.current.textContent = `${customer.remaining}`;
    });
    return (
        <WorldLabel
            y={2.35}
            isVisible={() => customer.phase === "approaching" || customer.phase === "queued"}
        >
            <div className="order-bubble">
                <span aria-hidden>🐟</span>
                <span ref={text}>{customer.remaining}</span>
            </div>
        </WorldLabel>
    );
}

function Customer({ clock, customer }: Pick<SceneProps, "clock"> & { customer: CustomerEntity }) {
    const ground = useRef<GroundPose>({ x: 0, z: 0, heading: 0 });
    const pose = (out: CharacterPose) => {
        out.visible = customer.phase !== "inactive";
        if (!out.visible) return;
        interpolateMover(customer, clock.alpha, ground.current);
        out.x = ground.current.x;
        out.z = ground.current.z;
        out.heading = ground.current.heading;
        const moving = customer.x !== customer.prevX || customer.z !== customer.prevZ;
        out.animation = moving ? "walk" : "idle";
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
        mesh.setMatrixAt(count++, matrix.makeTranslation(pose.x, 0.03, pose.z).multiply(flat));
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
}

/**
 * Soft round shadows for the whole crowd in one draw call. Measured: real shadow-map shadows
 * for 20 customers cost 40 draw calls and pushed a busy market over the 150 budget.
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
