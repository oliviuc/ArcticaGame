"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { getMapLevel } from "@/game/features/terrain";
import type { InstancedMesh, Vector3 } from "three";
import { BOOTH_IDS, boothPosition, BOOTHS, type BoothId } from "@/game/content/buildings";
import { cashPilePosition, type CashPileId } from "@/game/content/cashPiles";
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

/** Each pile's bills are thrown from its booth's counter line. */
const PILE_BOOTH = new Map<CashPileId, BoothId>(
    BOOTH_IDS.map((booth) => [BOOTHS[booth].cashPile, booth]),
);

function playerChest(game: Game, clock: RenderClock, pose: GroundPose, out: Vector3): void {
    interpolateMover(game.world.player, clock.alpha, pose);
    out.set(pose.x, CASH_FX.characterHeight, pose.z);
}

/** Up to ±scatter/2 m, so a cascade of bills doesn't stack on one line. */
function scatter(): number {
    return (Math.random() - 0.5) * CASH_FX.deposit.scatter;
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
 * Bills in the air: thrown from the counter onto a pile when a business earns, flying from a
 * pile to the player while they collect, and from the player to a pad while they pay. A
 * fixed pool in one instanced draw call; purely visual.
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
        const offDeposit = game.events.on("cashDeposited", ({ pile, amount }) => {
            const { deposit } = CASH_FX;
            const level = getMapLevel(game.store.getState());
            const { x, z } = cashPilePosition(level, pile);
            const booth = PILE_BOOTH.get(pile);
            const counterZ = booth ? boothPosition(level, booth).z : z;
            const before = getPileCash(game.store.getState(), pile) - amount;
            // One bill per drawn bundle sold; each lands on the height the pile reaches with it.
            const bills = Math.min(
                deposit.maxBills,
                Math.max(1, Math.ceil(amount / CASH_PILE_VISUAL.dollarsPerBundle)),
            );
            for (let i = 0; i < bills; i++) {
                const delay = i * deposit.staggerSeconds;
                const flight = launchFlight(flights, deposit.seconds, deposit.arc, delay);
                if (!flight) return;
                flight.data.toPlayer = false;
                flight.from.set(x + scatter(), deposit.startHeight, counterZ);
                const landed = before + ((i + 1) * amount) / bills;
                const floor = bundlesFor(landed) > 0 ? deposit.minLandingHeight : 0;
                flight.to.set(x + scatter(), Math.max(pileTopFor(landed), floor), z);
            }
        });
        const offCollect = game.events.on("cashCollected", ({ pile, remaining }) => {
            const flight = launchFlight(flights, CASH_FX.collect.seconds, CASH_FX.collect.arc);
            if (!flight) return;
            const { x, z } = cashPilePosition(getMapLevel(game.store.getState()), pile);
            flight.data.toPlayer = true;
            flight.from.set(x, pileTopFor(remaining), z);
            chest(flight.to);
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
            offDeposit();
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
