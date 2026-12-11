"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { InstancedMesh, Matrix4, Vector3 } from "three";
import type { GatherSpotId } from "@/game/content/gatherSpots";
import {
    advanceFlight,
    arcPosition,
    createFlightPool,
    launchFlight,
    type ArcFlight,
} from "@/game/core/render/arcFlights";
import { getPropMesh, useProps } from "@/game/core/render/models";
import { RESOURCE_VISUALS } from "@/game/core/render/resourceVisuals";
import { createTransformScratch, type TransformScratch } from "@/game/core/render/transformScratch";
import type { SceneProps } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";

/** Writes the current world position of an inventory's holder into `out`. */
type AnchorResolver = (inventory: InventoryId, out: Vector3) => boolean;
type SourceResolver = (spot: GatherSpotId, out: Vector3) => void;

interface TransferFxProps extends SceneProps {
    readonly resolveAnchor: AnchorResolver;
    readonly resolveSource: SourceResolver;
}

/** Flights land on an inventory's holder, who may be moving: `to` is refreshed every frame. */
type UnitFlight = ArcFlight<{ holder: InventoryId }>;

/** Flying units: pool size, seconds in the air, arc heights (m) and tumbling (rad/flight). */
const TRANSFER_FX = {
    poolSize: 48,
    transfer: { seconds: 0.3, arc: 1.1 },
    /** Each extra fish of one catch flies a little later and higher, so they separate. */
    catch: { seconds: 0.45, arc: 2.2, extraSeconds: 0.1, extraArc: 0.5 },
    spin: { yaw: 6, roll: 4 },
} as const;

/** Every unit that moves today is a fish. */
const UNIT = RESOURCE_VISUALS.fish;

/** Advances every active flight and writes the visible ones into the instanced mesh. */
function drawFlights(
    mesh: InstancedMesh,
    flights: readonly UnitFlight[],
    scratch: TransformScratch,
    delta: number,
    resolveAnchor: AnchorResolver,
    propMatrix: Matrix4,
): void {
    let count = 0;
    for (const flight of flights) {
        if (!flight.active || !advanceFlight(flight, delta)) continue;
        if (!resolveAnchor(flight.data.holder, flight.to)) {
            flight.active = false;
            continue;
        }
        const { t } = flight;
        arcPosition(flight, scratch.position);
        scratch.euler.set(
            UNIT.flat[0],
            flight.spin + t * TRANSFER_FX.spin.yaw,
            t * TRANSFER_FX.spin.roll,
        );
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
    const { geometry, material, matrix } = getPropMesh(nodes, UNIT.prop);
    const ref = useRef<InstancedMesh>(null);
    const flights = useMemo(
        () =>
            createFlightPool(TRANSFER_FX.poolSize, (): UnitFlight["data"] => ({
                holder: "player",
            })),
        [],
    );
    const scratch = useMemo(() => {
        const s = createTransformScratch();
        s.scale.setScalar(UNIT.scale); // the same size as in stacks
        return s;
    }, []);

    useEffect(() => {
        const offTransfer = game.events.on("resourceTransferred", ({ from, to }) => {
            const { seconds, arc } = TRANSFER_FX.transfer;
            const flight = launchFlight(flights, seconds, arc);
            if (!flight) return;
            flight.data.holder = to;
            if (!resolveAnchor(from, flight.from)) flight.active = false;
        });
        const offGather = game.events.on("resourceGathered", ({ spot, inventory, amount }) => {
            const { seconds, arc, extraSeconds, extraArc } = TRANSFER_FX.catch;
            for (let i = 0; i < amount; i++) {
                const flight = launchFlight(
                    flights,
                    seconds + i * extraSeconds,
                    arc + i * extraArc,
                );
                if (!flight) return;
                flight.data.holder = inventory;
                resolveSource(spot, flight.from);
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

    return (
        <instancedMesh
            ref={ref}
            args={[geometry, material, TRANSFER_FX.poolSize]}
            frustumCulled={false}
        />
    );
}
