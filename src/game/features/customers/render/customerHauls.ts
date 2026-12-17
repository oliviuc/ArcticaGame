import { useLayoutEffect, useMemo } from "react";
import type { Vector3 } from "three";
import { STEP_SECONDS } from "@/game/content/balance";
import type { ResourceId } from "@/game/content/resources";
import { interpolateMover, type GroundPose } from "@/game/core/render/motion/interpolate";
import { createSquashMove, squashWidth, type SquashMove } from "@/game/core/render/motion/squash";
import { BACK_STACK, RESOURCE_VISUALS } from "@/game/core/render/stacks/resourceVisuals";
import { stackPosition } from "@/game/core/render/stacks/stackLayout";
import { saleFlightSeconds } from "@/game/core/render/stacks/useStackCount";
import { countUnits, isCustomerAtMarket } from "@/game/features/customers";
import { moveInPlace, moveWithMarket } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { CustomerEntity } from "@/game/state/gameWorld";

/**
 * What one customer has been handed so far, as seen: a bought unit belongs to them at once,
 * but shows on their back only once its flight from the counter lands. Purely visual.
 */
export interface CustomerHaul {
    /** The customer (`CustomerEntity.serial`) these landings belong to. */
    serial: number;
    /** Every unit bought, in the order they were handed over: their order on the back. */
    readonly units: ResourceId[];
    /** World times at which bought units still in the air land, in order. */
    readonly landings: number[];
    /** When the latest unit landed on their back. */
    lastLanding: number;
}

/** One per customer slot. */
export type CustomerHauls = readonly CustomerHaul[];

/** How a customer reacts to what lands on their back. */
const HAUL_FX = {
    /** Each unit landing: they buckle under it and spring back. */
    catch: { seconds: 0.34, squash: 0.17 },
    /** The newest unit on their back pops in. */
    popSeconds: 0.26,
    /**
     * Served everything they asked for, they hop for joy as they turn to leave: `hops` little
     * jumps over `seconds`, the first `height` m high and each one lower, stretching at the top.
     */
    joy: { seconds: 0.62, hops: 2, height: 0.5, stretch: 0.14, bubbleSeconds: 1.1 },
} as const;

/** A customer's body this frame: where they stand and how squashed they are. */
export interface CustomerBody extends GroundPose {
    /** As `CharacterPose.size`: below 1 squashed (the map growing, a unit landing). */
    size: number;
    /** Height off the ground (the hop for joy), and how stretched they are in the air. */
    y: number;
    stretch: number;
}

/** Reused per caller, so placing a body allocates nothing. */
export interface BodyScratch {
    readonly move: SquashMove;
}

export function createBody(): CustomerBody {
    return { x: 0, z: 0, heading: 0, size: 1, y: 0, stretch: 1 };
}

export function createBodyScratch(): BodyScratch {
    return { move: createSquashMove() };
}

function resetHaul(haul: CustomerHaul, serial: number): void {
    haul.serial = serial;
    haul.units.length = 0;
    haul.landings.length = 0;
    haul.lastLanding = -Infinity;
}

/**
 * The hauls of every customer slot, following sales. Subscribes in a layout effect, so before
 * the flights and glints (passive effects), which read the hauls in their own sale handlers.
 */
export function useCustomerHauls(game: Game): CustomerHauls {
    const hauls = useMemo(
        () =>
            game.world.customers.slots.map((): CustomerHaul => ({
                serial: -1,
                units: [],
                landings: [],
                lastLanding: -Infinity,
            })),
        [game],
    );
    useLayoutEffect(
        () =>
            game.events.on("saleCompleted", ({ customerSlot, resource, quantity }) => {
                const haul = hauls[customerSlot];
                const customer = game.world.customers.slots[customerSlot];
                if (!haul || !customer) return;
                if (haul.serial !== customer.serial) resetHaul(haul, customer.serial);
                for (let i = 0; i < quantity; i++) {
                    haul.units.push(resource);
                    haul.landings.push(saleLandingTime(game, i));
                }
            }),
        [game, hauls],
    );
    return hauls;
}

/** When the `index`-th unit of a sale made this step lands (the flights use the same time). */
export function saleLandingTime(game: Game, index: number): number {
    return game.world.time + saleFlightSeconds(index);
}

/**
 * How many bought units show on the customer's back: those whose flight has landed, the first
 * that many of `haul.units`.
 */
export function carriedUnits(game: Game, customer: CustomerEntity, haul: CustomerHaul): number {
    if (haul.serial !== customer.serial) return 0;
    const bought = haul.units.length;
    const now = game.world.time;
    let kept = 0;
    for (const at of haul.landings) {
        if (at > now) haul.landings[kept++] = at;
        else haul.lastLanding = Math.max(haul.lastLanding, at);
    }
    haul.landings.length = kept;
    return Math.max(0, bought - kept);
}

/** The back slot of the unit landing at `landsAt`: after every unit landing before it. */
export function slotLandingAt(haul: CustomerHaul, landsAt: number): number {
    let later = 0;
    for (const at of haul.landings) if (at >= landsAt) later++;
    return Math.max(0, haul.units.length - later);
}

/** Their size as a unit lands on their back: they buckle under it and spring back. */
function catchSquash(haul: CustomerHaul, now: number): number {
    const { seconds, squash } = HAUL_FX.catch;
    const t = (now - haul.lastLanding) / seconds;
    if (t < 0 || t >= 1) return 1;
    return 1 - squash * Math.cos(t * Math.PI * 2.5) * (1 - t) ** 2;
}

/** Whether the customer has everything they came for (they leave happy). */
export function isHappy(customer: CustomerEntity): boolean {
    return (
        customer.phase === "leaving" &&
        countUnits(customer.remaining) === 0 &&
        countUnits(customer.order) > 0
    );
}

/** True for a moment after a customer was served their whole order: their bubble shows it. */
export function showsJoy(customer: CustomerEntity, now: number): boolean {
    return isHappy(customer) && now - customer.servedAt < HAUL_FX.joy.bubbleSeconds;
}

/** Sets how high a just-served customer is in their hop for joy, and how stretched. */
function joyHop(customer: CustomerEntity, now: number, out: CustomerBody): void {
    out.y = 0;
    out.stretch = 1;
    if (!isHappy(customer)) return;
    const { seconds, hops, height, stretch } = HAUL_FX.joy;
    const t = (now - customer.servedAt) / seconds;
    if (t < 0 || t >= 1) return;
    const up = Math.abs(Math.sin(t * Math.PI * hops)) * (1 - t * 0.6);
    out.y = up * height;
    out.stretch = 1 + up * stretch;
}

/**
 * Where a customer shows: where they walk. While the map grows and the market moves, the crowd
 * squashes away with the old market and springs up with the new one; those at it (who moved
 * with it) show at its old place until then, the others where they walk.
 */
export function placeCustomer(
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

/** A customer's body this frame: where they walk, buckling as units land on their back. */
export function placeCustomerBody(
    game: Game,
    customer: CustomerEntity,
    haul: CustomerHaul | undefined,
    alpha: number,
    out: CustomerBody,
    scratch: BodyScratch,
): void {
    placeCustomer(game, customer, alpha, out, scratch.move);
    out.size = scratch.move.size;
    const now = game.world.time + alpha * STEP_SECONDS;
    joyHop(customer, now, out);
    if (!haul || haul.serial !== customer.serial) return;
    out.size *= catchSquash(haul, now);
}

/** 0..1 through the newest unit's pop on the back, or 1 once it has settled. */
export function landingPop(haul: CustomerHaul, now: number): number {
    return Math.min(Math.max((now - haul.lastLanding) / HAUL_FX.popSeconds, 0), 1);
}

/** How tall a good's unit stands in a back stack. */
function unitThickness(resource: ResourceId): number {
    const visual = RESOURCE_VISUALS[resource];
    return visual.thickness * visual.scale;
}

/**
 * Where unit `index` of `units` (a customer's haul, mixed goods in the order handed over) sits on
 * their back, in the world (the centre of a fish, the base of other goods), on top of every unit
 * before it. Returns the unit's yaw relative to the customer.
 */
export function backSlot(
    body: CustomerBody,
    units: readonly ResourceId[],
    index: number,
    out: Vector3,
): number {
    const resource = units[index] ?? "fish";
    const thickness = unitThickness(resource);
    const yaw = stackPosition(out, BACK_STACK, index, 0);
    for (let i = 0; i < index; i++) out.y += unitThickness(units[i] ?? "fish");
    if (resource === "fish") out.y += thickness / 2;
    const wide = squashWidth(body.size);
    const x = out.x * wide;
    const z = out.z * wide;
    const sin = Math.sin(body.heading);
    const cos = Math.cos(body.heading);
    out.set(
        body.x + x * cos + z * sin,
        body.y + out.y * Math.max(body.size, 0) * body.stretch,
        body.z + z * cos - x * sin,
    );
    return yaw;
}
