"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { getMapLevel } from "@/game/features/terrain";
import type { InstancedMesh, Vector3 } from "three";
import { boothPosition, BOOTHS } from "@/game/content/buildings";
import { cashPilePosition } from "@/game/content/cashPiles";
import { purchasePosition } from "@/game/content/purchases";
import {
    advanceFlight,
    arcPosition,
    createFlightPool,
    launchFlight,
    type ArcFlight,
} from "@/game/core/render/motion/arcFlights";
import { getCashBundle } from "@/game/core/render/models/cashVisuals";
import { interpolateMover, type GroundPose } from "@/game/core/render/motion/interpolate";
import { showInstances } from "@/game/core/render/instancing/instances";
import {
    createTransformScratch,
    type TransformScratch,
} from "@/game/core/render/instancing/transformScratch";
import { getPileCash } from "@/game/features/economy";
import type { Game, RenderClock, SceneProps } from "@/game/state/game";
import { bundlesFor, CASH_FX, CASH_PILE_VISUAL, pileTopFor } from "./cashPileVisuals";

/** Bills landing on the player, who may be moving, refresh `to` every frame. */
type BillFlight = ArcFlight<{ toPlayer: boolean }>;

function playerChest(game: Game, clock: RenderClock, pose: GroundPose, out: Vector3): void {
    interpolateMover(game.world.player, clock.alpha, pose);
    out.set(pose.x, CASH_FX.characterHeight, pose.z);
}

/** Up to ±`width`/2 m, so a cascade of bills doesn't stack on one line. */
function scatter(width: number): number {
    return (Math.random() - 0.5) * width;
}

function drawFlights(
    mesh: InstancedMesh,
    flights: readonly BillFlight[],
    scratch: TransformScratch,
    delta: number,
    chest: (out: Vector3) => void,
): void {
    let count = 0;
    for (const flight of flights) {
        if (!flight.active || !advanceFlight(flight, delta)) continue;
        if (flight.data.toPlayer) chest(flight.to);
        const { t } = flight;
        arcPosition(flight, scratch.position);
        scratch.euler.set(Math.sin(t * Math.PI) * CASH_FX.tilt, flight.spin + t * CASH_FX.spin, 0);
        scratch.quaternion.setFromEuler(scratch.euler);
        scratch.scale.setScalar(flight.data.toPlayer ? 1 - t * CASH_FX.collect.shrink : 1);
        scratch.matrix.compose(scratch.position, scratch.quaternion, scratch.scale);
        mesh.setMatrixAt(count++, scratch.matrix);
    }
    showInstances(mesh, count);
}

/**
 * Bills in the air: bursting out of the register onto the pile with every sale (a VIP's
 * showering down as well), streaming from a pile to the player while they collect, and from the
 * player to a pad while they pay. A fixed pool in one instanced draw call; purely visual.
 */
export function CashFx({ game, clock }: SceneProps) {
    const { geometry, material } = getCashBundle();
    const ref = useRef<InstancedMesh>(null);
    const flights = useMemo(
        () => createFlightPool(CASH_FX.poolSize, (): BillFlight["data"] => ({ toPlayer: false })),
        [],
    );
    const scratch = useMemo(() => createTransformScratch(), []);
    const chest = useMemo(() => {
        const pose: GroundPose = { x: 0, z: 0, heading: 0 };
        return (out: Vector3) => playerChest(game, clock, pose, out);
    }, [game, clock]);

    useEffect(() => {
        let lastPayment = -Infinity;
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
            const bills = Math.min(
                deposit.maxBills,
                Math.max(1, Math.ceil(money / CASH_PILE_VISUAL.dollarsPerBundle)),
            );
            const land = (flight: BillFlight, share: number, width: number) => {
                const landed = before + share * money;
                const floor = bundlesFor(landed) > 0 ? deposit.minLandingHeight : 0;
                flight.data.toPlayer = false;
                flight.to.set(
                    x + scatter(width),
                    Math.max(pileTopFor(landed), floor),
                    z + scatter(width),
                );
            };
            for (let i = 0; i < bills; i++) {
                const flight = launchFlight(
                    flights,
                    deposit.seconds + i * deposit.secondsStep,
                    deposit.arc + i * deposit.arcStep,
                    i * deposit.staggerSeconds,
                );
                if (!flight) return;
                flight.from.set(counter.x, deposit.startHeight, counter.z);
                land(flight, (i + 1) / bills, deposit.scatter);
            }
            const customer = vip ? game.world.customers.slots[customerSlot] : undefined;
            if (!customer) return;
            for (let i = 0; i < vipShower.bills; i++) {
                const flight = launchFlight(
                    flights,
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
            const bills = remaining >= collect.thickFrom ? 2 : 1;
            for (let i = 0; i < bills; i++) {
                const flight = launchFlight(flights, collect.seconds, collect.arc + i * 0.35);
                if (!flight) return;
                flight.data.toPlayer = true;
                flight.from.set(
                    x + scatter(collect.spread),
                    pileTopFor(remaining),
                    z + scatter(collect.spread),
                );
                chest(flight.to);
            }
        });
        const offPay = game.events.on("purchasePaid", ({ purchase }) => {
            const { payment } = CASH_FX;
            const now = performance.now();
            if (now - lastPayment < payment.minIntervalMs) return;
            lastPayment = now;
            const flight = launchFlight(flights, payment.seconds, payment.arc);
            if (!flight) return;
            const { x, z } = purchasePosition(getMapLevel(game.store.getState()), purchase);
            flight.data.toPlayer = false;
            chest(flight.from);
            flight.to.set(x, payment.landingHeight, z);
        });
        return () => {
            offSale();
            offCollect();
            offPay();
        };
    }, [game, flights, chest]);

    useFrame((_, delta) => {
        if (ref.current) drawFlights(ref.current, flights, scratch, delta, chest);
    });

    return (
        <instancedMesh
            ref={ref}
            args={[geometry, material, CASH_FX.poolSize]}
            frustumCulled={false}
        />
    );
}
