"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Euler, Matrix4, Quaternion, Vector3, type InstancedMesh } from "three";
import type { GatherSpotId } from "@/game/content/gatherSpots";
import { getPropMesh, useProps } from "@/game/core/render/models";
import type { SceneProps } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";
import { RESOURCE_VISUALS } from "@/game/core/render/resourceVisuals";

/** Writes the current world position of an inventory's holder into `out`. */
export type AnchorResolver = (inventory: InventoryId, out: Vector3) => boolean;
export type SourceResolver = (spot: GatherSpotId, out: Vector3) => void;

interface TransferFxProps extends SceneProps {
    readonly resolveAnchor: AnchorResolver;
    readonly resolveSource: SourceResolver;
}

interface Flight {
    active: boolean;
    from: Vector3;
    to: InventoryId;
    t: number;
    duration: number;
    arc: number;
    spin: number;
}

const POOL_SIZE = 48;

function createScratch() {
    return {
        target: new Vector3(),
        position: new Vector3(),
        scale: new Vector3(1, 1, 1),
        euler: new Euler(),
        quaternion: new Quaternion(),
        matrix: new Matrix4(),
    };
}

type Scratch = ReturnType<typeof createScratch>;

function launchFlight(
    flights: Flight[],
    to: InventoryId,
    duration: number,
    arc: number,
): Flight | null {
    const flight = flights.find((f) => !f.active);
    if (!flight) return null;
    flight.active = true;
    flight.to = to;
    flight.t = 0;
    flight.duration = duration;
    flight.arc = arc;
    flight.spin = Math.random() * Math.PI;
    return flight;
}

function cancelFlight(flight: Flight): void {
    flight.active = false;
}

/** Advances every active flight and writes the visible ones into the instanced mesh. */
function drawFlights(
    mesh: InstancedMesh,
    flights: Flight[],
    scratch: Scratch,
    delta: number,
    resolveAnchor: AnchorResolver,
    propMatrix: Matrix4,
): void {
    let count = 0;
    for (const flight of flights) {
        if (!flight.active) continue;
        flight.t += delta / flight.duration;
        if (flight.t >= 1 || !resolveAnchor(flight.to, scratch.target)) {
            flight.active = false;
            continue;
        }
        const t = flight.t;
        scratch.position.lerpVectors(flight.from, scratch.target, t);
        scratch.position.y += Math.sin(t * Math.PI) * flight.arc;
        scratch.euler.set(Math.PI / 2, flight.spin + t * 6, t * 4);
        scratch.quaternion.setFromEuler(scratch.euler);
        scratch.matrix.compose(scratch.position, scratch.quaternion, scratch.scale);
        mesh.setMatrixAt(count++, scratch.matrix.multiply(propMatrix));
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
}

/**
 * Units flying between holders: storage, booths, characters and fishing holes.
 * A fixed pool of flights in one instanced draw call; purely visual.
 */
export function TransferFx({ game, resolveAnchor, resolveSource }: TransferFxProps) {
    const { nodes } = useProps();
    const { geometry, material, matrix } = getPropMesh(nodes, RESOURCE_VISUALS.fish.prop);
    const ref = useRef<InstancedMesh>(null);
    const flights = useMemo<Flight[]>(
        () =>
            Array.from({ length: POOL_SIZE }, () => ({
                active: false,
                from: new Vector3(),
                to: "player" as InventoryId,
                t: 0,
                duration: 0.3,
                arc: 1,
                spin: 0,
            })),
        [],
    );
    const scratch = useMemo(() => createScratch(), []);

    useEffect(() => {
        const offTransfer = game.events.on("resourceTransferred", ({ from, to }) => {
            const flight = launchFlight(flights, to, 0.3, 1.1);
            if (flight && !resolveAnchor(from, flight.from)) cancelFlight(flight);
        });
        const offGather = game.events.on("resourceGathered", ({ spot, inventory, amount }) => {
            // One fish per unit caught; each flies a little later and higher so they separate.
            for (let i = 0; i < amount; i++) {
                const flight = launchFlight(flights, inventory, 0.45 + i * 0.1, 2.2 + i * 0.5);
                if (flight) resolveSource(spot, flight.from);
            }
        });
        return () => {
            offTransfer();
            offGather();
        };
    }, [game, flights, resolveAnchor, resolveSource]);

    useFrame((_, delta) => {
        if (ref.current) drawFlights(ref.current, flights, scratch, delta, resolveAnchor, matrix);
    });

    return <instancedMesh ref={ref} args={[geometry, material, POOL_SIZE]} frustumCulled={false} />;
}
