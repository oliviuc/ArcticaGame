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
import type { CharacterModelId } from "@/game/core/render/models/models";
import { BALANCE } from "@/game/content/balance";
import { RESOURCE_IDS } from "@/game/content/resources";
import { showInstances } from "@/game/core/render/instancing/instances";
import { WorldLabel } from "@/game/core/render/labels/WorldLabel";
import { ResourceIcon } from "@/game/core/ui/ResourceIcon";
import type { Game, SceneProps } from "@/game/state/game";
import type { CustomerEntity } from "@/game/state/gameWorld";
import { CustomerGoods } from "./CustomerGoods";
import { VipCrown } from "./VipCrown";
import {
    createBody,
    createBodyScratch,
    placeCustomerBody,
    showsJoy,
    type BodyScratch,
    type CustomerBody,
    type CustomerHaul,
    type CustomerHauls,
} from "./customerHauls";

/** Customer looks, picked by pool slot so variety needs no extra models in memory. */
const CUSTOMER_MODELS: readonly CharacterModelId[] = [
    "shopperA",
    "shopperB",
    "shopperC",
    "shopperD",
];

/** Above a customer's head: what they want and how many they still want. */
const BUBBLE_Y = 2.35;

/** What a served customer's bubble shows, by pool slot. */
const JOY_EMOTES = ["❤️", "😊", "🤩", "👍"] as const;

function OrderBubble({ game, customer }: Pick<SceneProps, "game"> & { customer: CustomerEntity }) {
    // The slot is reused by customers wanting other things: each good's line shows only while
    // they still want some of it, with how many.
    const goods = useRef<(HTMLSpanElement | null)[]>([]);
    const counts = useRef<(HTMLSpanElement | null)[]>([]);
    const shown = useRef<number[]>(RESOURCE_IDS.map(() => -1));
    const bubble = useRef<HTMLDivElement>(null);
    const timer = useRef<HTMLSpanElement>(null);
    const mood = useRef({ happy: false, vip: false, seconds: -1 });
    useFrame(() => {
        // Served their whole order, the bubble turns into a happy face for a moment; a VIP's
        // is gold with a crown and their countdown.
        const happy = showsJoy(customer, game.world.time);
        const vip = customer.vip && customer.phase !== "inactive";
        if (bubble.current && (happy !== mood.current.happy || vip !== mood.current.vip)) {
            mood.current.happy = happy;
            mood.current.vip = vip;
            bubble.current.classList.toggle("is-happy", happy);
            bubble.current.classList.toggle("is-vip", vip);
        }
        if (vip && bubble.current && timer.current) {
            const left = Math.max(0, customer.leaveBy - game.world.time);
            const seconds = Math.ceil(left);
            const limit = BALANCE.customers.vip.timeLimit;
            bubble.current.style.setProperty("--vip-left", String(left / limit));
            if (seconds !== mood.current.seconds) {
                mood.current.seconds = seconds;
                timer.current.textContent = seconds + "s";
                bubble.current.classList.toggle("is-hurry", left <= limit / 4);
            }
        }
        RESOURCE_IDS.forEach((resource, i) => {
            const left = customer.remaining[resource];
            if (shown.current[i] === left) return;
            shown.current[i] = left;
            const good = goods.current[i];
            const count = counts.current[i];
            if (good) good.hidden = left === 0;
            if (count) count.textContent = String(left);
        });
    });
    return (
        <WorldLabel
            y={BUBBLE_Y}
            isVisible={() =>
                customer.phase === "approaching" ||
                customer.phase === "queued" ||
                showsJoy(customer, game.world.time)
            }
        >
            <div className="order-bubble" ref={bubble}>
                <span className="order-bubble__crown">👑</span>
                <span className="order-bubble__joy">
                    {JOY_EMOTES[customer.slot % JOY_EMOTES.length]}
                </span>
                {RESOURCE_IDS.map((resource, i) => (
                    <span
                        key={resource}
                        className="order-bubble__good"
                        hidden
                        ref={(good) => {
                            goods.current[i] = good;
                        }}
                    >
                        <ResourceIcon resource={resource} />
                        <span
                            ref={(count) => {
                                counts.current[i] = count;
                            }}
                        />
                    </span>
                ))}
                <span className="order-bubble__timer" ref={timer} />
            </div>
        </WorldLabel>
    );
}

interface CustomerProps {
    readonly customer: CustomerEntity;
    readonly haul: CustomerHaul | undefined;
}

function Customer({ game, clock, customer, haul }: SceneProps & CustomerProps) {
    const body = useMemo(() => createBody(), []);
    const scratch = useMemo(() => createBodyScratch(), []);
    const pose = (out: CharacterPose) => {
        out.visible = customer.phase !== "inactive";
        if (!out.visible) return;
        placeCustomerBody(game, customer, haul, clock.alpha, body, scratch);
        out.x = body.x;
        out.z = body.z;
        out.heading = body.heading;
        out.size = body.size;
        // The hop for joy is theirs to place exactly; an eased height would smear it.
        out.y = body.y;
        out.snapY = true;
        out.stretch = body.stretch;
        out.animation = isMoving(customer) ? "walk" : "idle";
    };
    return (
        <AnimatedCharacter
            model={CUSTOMER_MODELS[customer.slot % CUSTOMER_MODELS.length] ?? "shopperA"}
            pose={pose}
            castShadow={false}
        >
            <OrderBubble game={game} customer={customer} />
        </AnimatedCharacter>
    );
}

const SHADOW_RADIUS = 0.42;
/** Share of its size a shadow loses per metre its customer is off the ground. */
const SHADOW_LIFT = 0.6;

interface ShadowScratch {
    readonly body: CustomerBody;
    readonly bodyScratch: BodyScratch;
    readonly hauls: CustomerHauls;
    readonly matrix: Matrix4;
    readonly flat: Matrix4;
    readonly scale: Matrix4;
}

function drawShadows(game: Game, mesh: InstancedMesh, alpha: number, s: ShadowScratch): void {
    let count = 0;
    for (const customer of game.world.customers.slots) {
        if (customer.phase === "inactive") continue;
        placeCustomerBody(game, customer, s.hauls[customer.slot], alpha, s.body, s.bodyScratch);
        if (s.body.size <= 0.01) continue;
        const y = GROUND_MARKER.height.pad;
        // The shadow shrinks under a customer in the air.
        const size = Math.min(s.body.size, 1) * (1 - s.body.y * SHADOW_LIFT);
        s.matrix.makeTranslation(s.body.x, y, s.body.z).multiply(s.flat);
        mesh.setMatrixAt(count++, s.matrix.multiply(s.scale.makeScale(size, size, 1)));
    }
    showInstances(mesh, count);
}

/**
 * Soft round shadows for the whole crowd in one draw call. Measured: real shadow-map shadows
 * cost 2 draw calls per customer and pushed a busy market over the 150 budget.
 */
function CustomerShadows({ game, clock, hauls }: CustomersProps) {
    const ref = useRef<InstancedMesh>(null);
    const slots = game.world.customers.slots;
    const scratch = useMemo(
        (): ShadowScratch => ({
            body: createBody(),
            bodyScratch: createBodyScratch(),
            hauls,
            matrix: new Matrix4(),
            flat: new Matrix4().makeRotationX(-Math.PI / 2),
            scale: new Matrix4(),
        }),
        [hauls],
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

interface CustomersProps extends SceneProps {
    /** What each customer has been handed so far (`useCustomerHauls`). */
    readonly hauls: CustomerHauls;
}

/**
 * The fixed pool of customer characters (hidden while their slot is free) and what they carry
 * away. Each unit landing on a back makes them buckle and spring back.
 */
export function Customers({ game, clock, hauls }: CustomersProps) {
    return (
        <group>
            <CustomerShadows game={game} clock={clock} hauls={hauls} />
            <CustomerGoods game={game} clock={clock} hauls={hauls} />
            {game.world.customers.slots.map((customer) => (
                <Customer
                    key={customer.slot}
                    game={game}
                    clock={clock}
                    customer={customer}
                    haul={hauls[customer.slot]}
                />
            ))}
            <VipCrown game={game} clock={clock} hauls={hauls} />
        </group>
    );
}
