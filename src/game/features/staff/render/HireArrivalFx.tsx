"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import type { WorkerId } from "@/game/content/workers";
import { shakeCamera } from "@/game/core/render/camera/cameraShake";
import { getWorkerEntity } from "@/game/features/staff";
import type { SceneProps } from "@/game/state/game";
import { ARRIVAL_FX_SECONDS, createArrivalFx } from "./arrivalFx";

/** How hard the camera jolts as a new fisherman hits the snow. */
const SHAKE = 0.55;

/** One fisherman's drop: who, where, and when they were hired (simulation time). */
interface Arrival {
    readonly worker: WorkerId;
    readonly x: number;
    readonly z: number;
    readonly at: number;
}

/** One arrival's effects, mounted while they play. */
function Arriving({
    game,
    clock,
    arrival,
    onDone,
}: SceneProps & { arrival: Arrival; onDone: () => void }) {
    const fx = useMemo(() => createArrivalFx(arrival.x, arrival.z), [arrival]);
    useEffect(() => () => fx.dispose(), [fx]);
    const shaken = useRef(false);

    useFrame(({ camera }) => {
        // The simulation's clock, drawn between steps like the fisherman: the two stay together.
        const t = game.world.time - arrival.at + clock.alpha * STEP_SECONDS;
        const entity = getWorkerEntity(game, arrival.worker);
        fx.update(t, camera, entity && entity.phase !== "arriving" ? entity : null);
        if (!shaken.current && t >= BALANCE.hiring.landSeconds) {
            shaken.current = true;
            shakeCamera(SHAKE);
        }
        if (t > ARRIVAL_FX_SECONDS) onDone();
    });

    return <primitive object={fx.group} />;
}

/** The fanfare around each fisherman dropping in at the hire stop. */
export function HireArrivalFx({ game, clock }: SceneProps) {
    const [arrival, setArrival] = useState<Arrival | null>(null);
    useEffect(
        () =>
            game.events.on("workerArriving", ({ worker, x, z }) =>
                setArrival({ worker, x, z, at: game.world.time }),
            ),
        [game],
    );
    if (!arrival) return null;
    return (
        <Arriving
            key={arrival.worker}
            game={game}
            clock={clock}
            arrival={arrival}
            onDone={() => setArrival(null)}
        />
    );
}
