"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Matrix4, type InstancedMesh } from "three";
import { isMoving } from "@/game/core/movement/mover";
import {
    AnimatedCharacter,
    type CharacterPose,
} from "@/game/core/render/characters/AnimatedCharacter";
import { GROUND_MARKER } from "@/game/core/render/ground/groundMarkers";
import { interpolateMover, type GroundPose } from "@/game/core/render/motion/interpolate";
import type { CharacterModelId } from "@/game/core/render/models/models";
import { RESOURCE_IDS } from "@/game/content/resources";
import { useLiveText } from "@/game/core/render/labels/useLiveText";
import { showInstances } from "@/game/core/render/instancing/instances";
import { WorldLabel } from "@/game/core/render/labels/WorldLabel";
import { ResourceIcon } from "@/game/core/ui/ResourceIcon";
import { createSquashMove, type SquashMove } from "@/game/core/render/motion/squash";
import { isCustomerAtMarket } from "@/game/features/customers";
import { moveInPlace, moveWithMarket } from "@/game/features/terrain";
import type { Game, SceneProps } from "@/game/state/game";
import type { CustomerEntity } from "@/game/state/gameWorld";

/** Customer looks, picked by pool slot so variety needs no extra models in memory. */
const CUSTOMER_MODELS: readonly CharacterModelId[] = [
    "shopperA",
    "shopperB",
    "shopperC",
    "shopperD",
];

/** Above a customer's head: what they want and how many they still want. */
const BUBBLE_Y = 2.35;

function OrderBubble({ customer }: { customer: CustomerEntity }) {
    const text = useLiveText(() => customer.remaining, String);
    // The slot is reused by customers wanting other things: show only the current one's icon.
    const icons = useRef<(HTMLSpanElement | null)[]>([]);
    const shown = useRef<string | null>(null);
    useFrame(() => {
        if (shown.current === customer.resource) return;
        shown.current = customer.resource;
        RESOURCE_IDS.forEach((resource, i) => {
            const icon = icons.current[i];
            if (icon) icon.hidden = resource !== customer.resource;
        });
    });
    return (
        <WorldLabel
            y={BUBBLE_Y}
            isVisible={() => customer.phase === "approaching" || customer.phase === "queued"}
        >
            <div className="order-bubble">
                {RESOURCE_IDS.map((resource, i) => (
                    <span
                        key={resource}
                        className="order-bubble__icon"
                        ref={(icon) => {
                            icons.current[i] = icon;
                        }}
                    >
                        <ResourceIcon resource={resource} />
                    </span>
                ))}
                <span ref={text} />
            </div>
        </WorldLabel>
    );
}

/**
 * Where a customer shows: where they walk. While the map grows and the market moves, the crowd
 * squashes away with the old market and springs up with the new one; those at it (who moved
 * with it) show at its old place until then, the others where they walk.
 */
function placeCustomer(
    game: Game,
    customer: CustomerEntity,
    alpha: number,
    pose: GroundPose,
    move: SquashMove,
): void {
    interpolateMover(customer, alpha, pose);
    if (!isCustomerAtMarket(customer)) {
        moveInPlace(game, alpha, pose.x, pose.z, move);
        return;
    }
    moveWithMarket(game, alpha, pose.x, pose.z, move);
    pose.x += move.offsetX;
    pose.z += move.offsetZ;
}

function Customer({ game, clock, customer }: SceneProps & { customer: CustomerEntity }) {
    const move = useMemo(() => createSquashMove(), []);
    const pose = (out: CharacterPose) => {
        out.visible = customer.phase !== "inactive";
        if (!out.visible) return;
        placeCustomer(game, customer, clock.alpha, out, move);
        out.size = move.size;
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

interface ShadowScratch {
    readonly pose: GroundPose;
    readonly move: SquashMove;
    readonly matrix: Matrix4;
    readonly flat: Matrix4;
    readonly scale: Matrix4;
}

function drawShadows(game: Game, mesh: InstancedMesh, alpha: number, s: ShadowScratch): void {
    let count = 0;
    for (const customer of game.world.customers.slots) {
        if (customer.phase === "inactive") continue;
        placeCustomer(game, customer, alpha, s.pose, s.move);
        if (s.move.size <= 0.01) continue;
        const y = GROUND_MARKER.height.pad;
        const size = Math.min(s.move.size, 1);
        s.matrix.makeTranslation(s.pose.x, y, s.pose.z).multiply(s.flat);
        mesh.setMatrixAt(count++, s.matrix.multiply(s.scale.makeScale(size, size, 1)));
    }
    showInstances(mesh, count);
}

/**
 * Soft round shadows for the whole crowd in one draw call. Measured: real shadow-map shadows
 * cost 2 draw calls per customer and pushed a busy market over the 150 budget.
 */
function CustomerShadows({ game, clock }: SceneProps) {
    const ref = useRef<InstancedMesh>(null);
    const slots = game.world.customers.slots;
    const scratch = useMemo(
        (): ShadowScratch => ({
            pose: { x: 0, z: 0, heading: 0 },
            move: createSquashMove(),
            matrix: new Matrix4(),
            flat: new Matrix4().makeRotationX(-Math.PI / 2),
            scale: new Matrix4(),
        }),
        [],
    );
    useFrame(() => {
        const mesh = ref.current;
        if (mesh) drawShadows(game, mesh, clock.alpha, scratch);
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
                <Customer key={customer.slot} game={game} clock={clock} customer={customer} />
            ))}
        </group>
    );
}
