"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { getMapLevel } from "@/game/features/terrain";
import { AdditiveBlending, Matrix4, Vector3, type InstancedMesh, type Quaternion } from "three";
import { boothPosition, BOOTHS } from "@/game/content/buildings";
import { cashPilePosition } from "@/game/content/cashPiles";
import { purchasePosition } from "@/game/content/purchases";
import {
    createFlightPool,
    launchFlight,
    type ArcFlight,
} from "@/game/core/render/motion/arcFlights";
import { getCashBundle } from "@/game/core/render/models/cashVisuals";
import { createGlint } from "@/game/core/render/models/glint";
import { interpolateMover, type GroundPose } from "@/game/core/render/motion/interpolate";
import { showInstances } from "@/game/core/render/instancing/instances";
import {
    createTransformScratch,
    type TransformScratch,
} from "@/game/core/render/instancing/transformScratch";
import { getPileCash } from "@/game/features/economy";
import type { Game, RenderClock, SceneProps } from "@/game/state/game";
import { bundlesFor, CASH_FX, CASH_PILE_VISUAL, pileTopFor } from "./cashPileVisuals";

/** How a bill flies: thrown in an arc (a sale, a payment), or popped up and pulled in (collected). */
const THROWN = 0;
const COLLECTED = 1;

interface BillData {
    kind: typeof THROWN | typeof COLLECTED;
    /** Collected bills: where they float before the player pulls them in. */
    readonly hover: Vector3;
    /** Its own flutter timing, so a stream of bills doesn't rock in step. */
    phase: number;
    /** In the air (or waiting to start): its landing still has to burst. */
    live: boolean;
}

/** Bills landing on the player, who may be moving, refresh `to` every frame. */
type BillFlight = ArcFlight<BillData>;

/** A little burst of glints where a bill was pocketed or landed. */
interface Burst {
    at: number;
    readonly where: Vector3;
    size: number;
}

function playerChest(game: Game, clock: RenderClock, pose: GroundPose, out: Vector3): void {
    interpolateMover(game.world.player, clock.alpha, pose);
    out.set(pose.x, CASH_FX.characterHeight, pose.z);
}

/** Up to ±`width`/2 m, so a cascade of bills doesn't stack on one line. */
function scatter(width: number): number {
    return (Math.random() - 0.5) * width;
}

function between([low, high]: readonly [number, number]): number {
    return low + Math.random() * (high - low);
}

const easeOutCubic = (u: number) => 1 - (1 - u) ** 3;
const easeInCubic = (u: number) => u * u * u;
/** Overshoots a little before settling: the pop out of the pile. */
const easeOutBack = (u: number) => 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2;

/** Where a bill is at `t` (0..1) of its flight. Pure, so the sparkle trail can look back. */
function billPosition(flight: BillFlight, t: number, out: Vector3): Vector3 {
    const { from, to, data } = flight;
    const { flutter, collect } = CASH_FX;
    const sway = Math.sin(t * Math.PI * 2 * flutter.rate * flight.duration + data.phase);
    if (data.kind === THROWN) {
        out.lerpVectors(from, to, easeOutCubic(t) * 0.35 + t * 0.65);
        out.y += Math.sin(t * Math.PI) * flight.arc;
        out.x += sway * flutter.drift * Math.sin(t * Math.PI);
        return out;
    }
    if (t < collect.rise) {
        // Popping up out of the pile and slowing to a float.
        out.lerpVectors(from, data.hover, easeOutCubic(t / collect.rise));
        out.x += sway * flutter.drift;
        return out;
    }
    // Pulled in by the player, faster and faster, swooping a little on the way.
    const u = (t - collect.rise) / (1 - collect.rise);
    out.lerpVectors(data.hover, to, easeInCubic(u));
    out.y += Math.sin(u * Math.PI) * 0.3;
    out.x += sway * flutter.drift * (1 - u);
    return out;
}

/** How big a bill is at `t`: popping in, swelling as it floats, shrinking as it is pocketed. */
function billScale(flight: BillFlight, t: number): number {
    if (flight.data.kind === THROWN) return Math.min(1, 0.5 + t * 4);
    const { rise, pop, shrink } = CASH_FX.collect;
    if (t < rise) return 0.45 + (pop - 0.45) * easeOutBack(t / rise);
    const u = (t - rise) / (1 - rise);
    return pop * (1 - shrink * u * u);
}

interface DrawScratch extends TransformScratch {
    /** A glint's twist in its own plane. */
    readonly rotate: Matrix4;
}

function drawBill(flight: BillFlight, t: number, s: DrawScratch): void {
    const { flutter } = CASH_FX;
    billPosition(flight, t, s.position);
    const rock = Math.sin(t * Math.PI * 2 * flutter.rate * flight.duration + flight.data.phase);
    const settle = flight.data.kind === COLLECTED ? 1 - t * 0.6 : 1 - t;
    s.euler.set(
        Math.sin(t * Math.PI) * CASH_FX.tilt + rock * flutter.angle * 0.5 * settle,
        flight.spin + t * CASH_FX.spin,
        rock * flutter.angle * settle,
    );
    s.quaternion.setFromEuler(s.euler);
    s.scale.setScalar(billScale(flight, t));
    s.matrix.compose(s.position, s.quaternion, s.scale);
}

/** A camera-facing glint of `size` at `s.position`, twisted by `turn`. */
function drawGlint(s: DrawScratch, camera: Quaternion, size: number, turn: number): void {
    s.quaternion.copy(camera);
    s.euler.set(0, 0, turn);
    s.scale.setScalar(size);
    s.matrix.compose(s.position, s.quaternion, s.scale);
    s.matrix.multiply(s.rotate.makeRotationFromEuler(s.euler));
}

function startBurst(bursts: readonly Burst[], now: number, where: Vector3, size: number): void {
    let oldest = bursts[0];
    for (const burst of bursts) if (oldest && burst.at < oldest.at) oldest = burst;
    if (!oldest) return;
    oldest.at = now;
    oldest.where.copy(where);
    oldest.size = size;
}

/** What the effect keeps between frames: built once, so drawing a frame allocates nothing. */
interface CashScene {
    readonly flights: readonly BillFlight[];
    readonly bursts: readonly Burst[];
    readonly scratch: DrawScratch;
    readonly chest: (out: Vector3) => void;
}

/** Moves every bill on by `delta` seconds and draws bills, trails and bursts. */
function drawCash(
    c: CashScene,
    billMesh: InstancedMesh,
    glintMesh: InstancedMesh,
    camera: Quaternion,
    now: number,
    delta: number,
): void {
    const { flights, bursts, scratch, chest } = c;
    const { trail, burst } = CASH_FX;
    let billCount = 0;
    let glintCount = 0;
    for (const flight of flights) {
        if (!flight.active) continue;
        flight.t += delta / flight.duration;
        if (flight.data.kind === COLLECTED) chest(flight.to);
        if (flight.t >= 1) {
            flight.active = false;
            if (flight.data.live) {
                flight.data.live = false;
                // Pocketed with a sparkle; landed on the pile or pad with a smaller one.
                startBurst(bursts, now, flight.to, flight.data.kind === COLLECTED ? 1 : 0.6);
            }
            continue;
        }
        if (flight.t < 0) continue;
        drawBill(flight, flight.t, scratch);
        billMesh.setMatrixAt(billCount++, scratch.matrix);
        // The sparkle trail: glints where the bill just was, fading and twinkling.
        for (let i = 1; i <= trail.glints; i++) {
            const back = flight.t - i * trail.gap;
            if (back <= 0) break;
            billPosition(flight, back, scratch.position);
            const twinkle = 0.75 + 0.25 * Math.sin(now * 30 + flight.data.phase + i);
            const size = trail.size * (1 - i / (trail.glints + 1)) * twinkle;
            drawGlint(scratch, camera, size, now * 4 + i + flight.spin);
            glintMesh.setMatrixAt(glintCount++, scratch.matrix);
        }
    }
    for (const b of bursts) {
        const u = (now - b.at) / burst.seconds;
        if (u < 0 || u >= 1) continue;
        for (let i = 0; i < burst.glints; i++) {
            const angle = (i / burst.glints) * Math.PI * 2 + b.at * 7;
            const reach = burst.reach * b.size * easeOutCubic(u);
            scratch.position.set(
                b.where.x + Math.cos(angle) * reach,
                b.where.y + Math.sin(angle) * reach * 0.6 + u * 0.2,
                b.where.z + Math.sin(angle) * reach * 0.4,
            );
            const size = burst.size * b.size * Math.sin(Math.PI * Math.min(1, u * 1.4 + 0.1));
            drawGlint(scratch, camera, Math.max(size, 0), angle + u * 3);
            glintMesh.setMatrixAt(glintCount++, scratch.matrix);
        }
    }
    showInstances(billMesh, billCount);
    showInstances(glintMesh, glintCount);
}

/**
 * Bills in the air, drawn to delight: bursting out of the register onto the pile with every sale
 * (a VIP's showering down as well), fluttering like paper; popping up out of a pile and floating
 * a moment before the player pulls them in while they collect; flying from the player to a pad
 * while they pay. Each trails gold glints and bursts into a few as it is pocketed or lands. A
 * fixed pool in two instanced draw calls (bills, glints); purely visual.
 */
export function CashFx({ game, clock }: SceneProps) {
    const { geometry, material } = getCashBundle();
    const glint = useMemo(() => createGlint(), []);
    useEffect(() => () => glint.dispose(), [glint]);
    const bills = useRef<InstancedMesh>(null);
    const glints = useRef<InstancedMesh>(null);
    const flights = useMemo(
        () =>
            createFlightPool(CASH_FX.poolSize, (): BillData => ({
                kind: THROWN,
                hover: new Vector3(),
                phase: 0,
                live: false,
            })),
        [],
    );
    const bursts = useMemo(
        (): Burst[] =>
            Array.from({ length: CASH_FX.burst.pool }, () => ({
                at: -Infinity,
                where: new Vector3(),
                size: 1,
            })),
        [],
    );
    const glintCapacity =
        CASH_FX.poolSize * CASH_FX.trail.glints + CASH_FX.burst.pool * CASH_FX.burst.glints;
    const scratch = useMemo(
        (): DrawScratch => ({ ...createTransformScratch(), rotate: new Matrix4() }),
        [],
    );
    const chest = useMemo(() => {
        const pose: GroundPose = { x: 0, z: 0, heading: 0 };
        return (out: Vector3) => playerChest(game, clock, pose, out);
    }, [game, clock]);

    useEffect(() => {
        let lastPayment = -Infinity;
        const throwBill = (seconds: number, arc: number, delay: number) => {
            const flight = launchFlight(flights, seconds, arc, delay);
            if (!flight) return null;
            flight.data.kind = THROWN;
            flight.data.phase = Math.random() * Math.PI * 2;
            flight.data.live = true;
            return flight;
        };
        // The payment (already on the pile) bursts out of the register of the counter that
        // sold in a fan of bills; a VIP's also showers down from over their head.
        const offSale = game.events.on("saleCompleted", ({ booth, money, vip, customerSlot }) => {
            const { deposit, vipShower } = CASH_FX;
            const pile = BOOTHS[booth].cashPile;
            const level = getMapLevel(game.store.getState());
            const { x, z } = cashPilePosition(level, pile);
            const counter = boothPosition(level, booth);
            const before = getPileCash(game.store.getState(), pile) - money;
            // One bill per drawn bundle sold; each lands on the height the pile reaches with it.
            const count = Math.min(
                deposit.maxBills,
                Math.max(1, Math.ceil(money / CASH_PILE_VISUAL.dollarsPerBundle)),
            );
            const land = (flight: BillFlight, share: number, width: number) => {
                const landed = before + share * money;
                const floor = bundlesFor(landed) > 0 ? deposit.minLandingHeight : 0;
                flight.to.set(
                    x + scatter(width),
                    Math.max(pileTopFor(landed), floor),
                    z + scatter(width),
                );
            };
            for (let i = 0; i < count; i++) {
                const flight = throwBill(
                    deposit.seconds + i * deposit.secondsStep,
                    deposit.arc + i * deposit.arcStep,
                    i * deposit.staggerSeconds,
                );
                if (!flight) return;
                flight.from.set(counter.x, deposit.startHeight, counter.z);
                land(flight, (i + 1) / count, deposit.scatter);
            }
            const customer = vip ? game.world.customers.slots[customerSlot] : undefined;
            if (!customer) return;
            for (let i = 0; i < vipShower.bills; i++) {
                const flight = throwBill(
                    vipShower.seconds + Math.random() * vipShower.secondsSpread,
                    vipShower.arc + Math.random() * vipShower.arcSpread,
                    i * vipShower.staggerSeconds,
                );
                if (!flight) return;
                flight.from.set(customer.x, vipShower.startHeight, customer.z);
                land(flight, 1, vipShower.scatter);
            }
        });
        const offCollect = game.events.on("cashCollected", ({ pile, remaining }) => {
            const { collect } = CASH_FX;
            const { x, z } = cashPilePosition(getMapLevel(game.store.getState()), pile);
            const count = remaining >= collect.thickFrom ? 2 : 1;
            for (let i = 0; i < count; i++) {
                const flight = launchFlight(flights, collect.seconds, 0);
                if (!flight) return;
                flight.data.kind = COLLECTED;
                flight.data.phase = Math.random() * Math.PI * 2;
                flight.data.live = true;
                flight.from.set(
                    x + scatter(collect.spread),
                    pileTopFor(remaining),
                    z + scatter(collect.spread),
                );
                // Out in any direction, up into a float.
                const angle = Math.random() * Math.PI * 2;
                const out = between(collect.burst);
                flight.data.hover.set(
                    flight.from.x + Math.cos(angle) * out,
                    flight.from.y + between(collect.hover),
                    flight.from.z + Math.sin(angle) * out,
                );
                chest(flight.to);
            }
        });
        const offPay = game.events.on("purchasePaid", ({ purchase }) => {
            const { payment } = CASH_FX;
            const now = performance.now();
            if (now - lastPayment < payment.minIntervalMs) return;
            lastPayment = now;
            const flight = throwBill(payment.seconds, payment.arc, 0);
            if (!flight) return;
            const { x, z } = purchasePosition(getMapLevel(game.store.getState()), purchase);
            chest(flight.from);
            flight.to.set(x, payment.landingHeight, z);
        });
        return () => {
            offSale();
            offCollect();
            offPay();
        };
    }, [game, flights, chest]);

    const scene = useMemo(
        (): CashScene => ({ flights, bursts, scratch, chest }),
        [flights, bursts, scratch, chest],
    );
    useFrame(({ camera, clock: canvasClock }, delta) => {
        if (!bills.current || !glints.current) return;
        drawCash(
            scene,
            bills.current,
            glints.current,
            camera.quaternion,
            canvasClock.elapsedTime,
            delta,
        );
    });

    return (
        <>
            <instancedMesh
                ref={bills}
                args={[geometry, material, CASH_FX.poolSize]}
                frustumCulled={false}
            />
            <instancedMesh
                name="Cash glints"
                ref={glints}
                args={[glint, undefined, glintCapacity]}
                frustumCulled={false}
            >
                <meshBasicMaterial
                    vertexColors
                    transparent
                    blending={AdditiveBlending}
                    depthWrite={false}
                    toneMapped={false}
                />
            </instancedMesh>
        </>
    );
}
