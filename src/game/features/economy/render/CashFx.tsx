"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Euler, Matrix4, Quaternion, Vector3, type InstancedMesh } from "three";
import { CASH_PILES } from "@/game/content/cashPiles";
import { PURCHASES } from "@/game/content/purchases";
import { getCashBundle } from "@/game/core/render/cashVisuals";
import { lerp } from "@/game/core/render/interpolate";
import type { Game, RenderClock, SceneProps } from "@/game/state/game";
import { getPileCash } from "../cashPiles";
import { CASH_FX, pileTopFor } from "./cashRenderConfig";

interface Flight {
    active: boolean;
    t: number;
    duration: number;
    arc: number;
    spin: number;
    from: Vector3;
    to: Vector3;
    /** Lands on the player, who may be moving: `to` is refreshed every frame. */
    toPlayer: boolean;
}

function createScratch() {
    return {
        position: new Vector3(),
        scale: new Vector3(1, 1, 1),
        euler: new Euler(),
        quaternion: new Quaternion(),
        matrix: new Matrix4(),
    };
}

type Scratch = ReturnType<typeof createScratch>;

function createFlights(): Flight[] {
    return Array.from({ length: CASH_FX.poolSize }, () => ({
        active: false,
        t: 0,
        duration: 0.3,
        arc: 0,
        spin: 0,
        from: new Vector3(),
        to: new Vector3(),
        toPlayer: false,
    }));
}

/** Takes a free flight from the pool (or none when every bill is in the air). */
function launch(
    flights: Flight[],
    duration: number,
    arc: number,
    toPlayer: boolean,
): Flight | null {
    const flight = flights.find((f) => !f.active);
    if (!flight) return null;
    flight.active = true;
    flight.t = 0;
    flight.duration = duration;
    flight.arc = arc;
    flight.spin = Math.random() * Math.PI * 2;
    flight.toPlayer = toPlayer;
    return flight;
}

function playerChest(game: Game, clock: RenderClock, out: Vector3): Vector3 {
    const p = game.world.player;
    return out.set(
        lerp(p.prevX, p.x, clock.alpha),
        CASH_FX.characterHeight,
        lerp(p.prevZ, p.z, clock.alpha),
    );
}

function drawFlights(
    mesh: InstancedMesh,
    flights: Flight[],
    scratch: Scratch,
    delta: number,
    game: Game,
    clock: RenderClock,
): void {
    let count = 0;
    for (const flight of flights) {
        if (!flight.active) continue;
        flight.t += delta / flight.duration;
        if (flight.t >= 1) {
            flight.active = false;
            continue;
        }
        if (flight.toPlayer) playerChest(game, clock, flight.to);
        const t = flight.t;
        scratch.position.lerpVectors(flight.from, flight.to, t);
        scratch.position.y += Math.sin(t * Math.PI) * flight.arc;
        scratch.euler.set(Math.sin(t * Math.PI) * 0.6, flight.spin + t * CASH_FX.spin, 0);
        scratch.quaternion.setFromEuler(scratch.euler);
        // Bills shrink a little as they reach a character, like being pocketed.
        scratch.scale.setScalar(flight.toPlayer ? 1 - t * 0.35 : 1);
        scratch.matrix.compose(scratch.position, scratch.quaternion, scratch.scale);
        mesh.setMatrixAt(count++, scratch.matrix);
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
}

/**
 * Bills in the air: dropping onto a pile when a business earns, flying from a pile to the
 * player while they collect, and from the player to a pad while they pay. A fixed pool in
 * one instanced draw call; purely visual.
 */
export function CashFx({ game, clock }: SceneProps) {
    const { geometry, material } = getCashBundle();
    const ref = useRef<InstancedMesh>(null);
    const flights = useMemo(() => createFlights(), []);
    const scratch = useMemo(() => createScratch(), []);

    useEffect(() => {
        let lastPayment = -Infinity;
        const offDeposit = game.events.on("cashDeposited", ({ pile, amount }) => {
            const { deposit } = CASH_FX;
            const flight = launch(flights, deposit.seconds, 0, false);
            if (!flight) return;
            const { x, z } = CASH_PILES[pile].position;
            const top = pileTopFor(getPileCash(game.store.getState(), pile) - amount);
            flight.from.set(x, deposit.dropHeight, z);
            flight.to.set(x, top, z);
        });
        const offCollect = game.events.on("cashCollected", ({ pile, remaining }) => {
            const flight = launch(flights, CASH_FX.collect.seconds, CASH_FX.collect.arc, true);
            if (!flight) return;
            const { x, z } = CASH_PILES[pile].position;
            flight.from.set(x, pileTopFor(remaining), z);
            playerChest(game, clock, flight.to);
        });
        const offPay = game.events.on("purchasePaid", ({ purchase }) => {
            const { payment } = CASH_FX;
            const now = performance.now();
            if (now - lastPayment < payment.minIntervalMs) return;
            lastPayment = now;
            const flight = launch(flights, payment.seconds, payment.arc, false);
            if (!flight) return;
            const { x, z } = PURCHASES[purchase].position;
            playerChest(game, clock, flight.from);
            flight.to.set(x, 0.1, z);
        });
        return () => {
            offDeposit();
            offCollect();
            offPay();
        };
    }, [game, clock, flights]);

    useFrame((_, delta) => {
        if (ref.current) drawFlights(ref.current, flights, scratch, delta, game, clock);
    });

    return (
        <instancedMesh
            ref={ref}
            args={[geometry, material, CASH_FX.poolSize]}
            frustumCulled={false}
        />
    );
}
