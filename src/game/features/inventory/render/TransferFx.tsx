"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { InstancedMesh, Matrix4, Vector3 } from "three";
import { LEAP_SECONDS, TRANSFER_SECONDS } from "@/game/core/render/stacks/useStackCount";
import { RewardSparks } from "./RewardSparks";
import { poseFish } from "./fishFlight";
import type { GatherSpotId } from "@/game/content/gatherSpots";
import { RESOURCE_IDS, type ResourceId } from "@/game/content/resources";
import {
    advanceFlight,
    arcPosition,
    createFlightPool,
    launchFlight,
    type ArcFlight,
} from "@/game/core/render/motion/arcFlights";
import { useProps } from "@/game/core/render/models/models";
import { getResourceMesh } from "@/game/core/render/stacks/resourceMesh";
import { RESOURCE_VISUALS, type ResourceVisual } from "@/game/core/render/stacks/resourceVisuals";
import { instancedMaterial, showInstances } from "@/game/core/render/instancing/instances";
import {
    createTransformScratch,
    type TransformScratch,
} from "@/game/core/render/instancing/transformScratch";
import { getCount } from "../inventory";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getForestTrees } from "@/game/features/terrain";
import type { SceneProps } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";

/** Writes the current world position of an inventory's holder of `resource` into `out`. */
export type AnchorResolver = (
    inventory: InventoryId,
    resource: ResourceId,
    out: Vector3,
    units?: number,
) => boolean;
type SourceResolver = (spot: GatherSpotId, out: Vector3) => void;

interface TransferFxProps extends SceneProps {
    readonly resolveAnchor: AnchorResolver;
    readonly resolveSource: SourceResolver;
}

/** Flights land on an inventory's holder, who may be moving: `to` is refreshed every frame. */
type UnitFlight = ArcFlight<{ holder: InventoryId; leap: boolean; units: number | undefined }>;

/** Flying units: pool size, seconds in the air, arc heights (m) and tumbling (rad/flight). */
const TRANSFER_FX = {
    poolSize: 32,
    transfer: { seconds: TRANSFER_SECONDS, arc: 1.1 },
    /** Each extra unit of one catch (or one felled tree) flies a little later and higher, so they separate. */
    catch: { seconds: 0.45, arc: 2.2, extraSeconds: 0.1, extraArc: 0.5 },
    spin: { yaw: 6, roll: 4 },
} as const;

/** Logs leave a felled tree from about this high up its trunk. */
const TRUNK_HEIGHT = 1;

/** Advances every active flight and writes the visible ones into the instanced mesh. */
function drawFlights(
    mesh: InstancedMesh,
    flights: readonly UnitFlight[],
    unit: ResourceVisual,
    resource: ResourceId,
    scratch: TransformScratch,
    delta: number,
    resolveAnchor: AnchorResolver,
    propMatrix: Matrix4,
): void {
    let count = 0;
    for (const flight of flights) {
        if (!flight.active || !advanceFlight(flight, delta)) continue;
        if (!resolveAnchor(flight.data.holder, resource, flight.to, flight.data.units)) {
            flight.active = false;
            continue;
        }
        const { t } = flight;
        arcPosition(flight, scratch.position);
        if (resource === "fish") {
            poseFish(flight, flight.data.leap, scratch);
        } else {
            // A little hang time and a decisive snap into the stack.
            const scale = 1 + 0.22 * Math.sin(Math.PI * t) - 0.44 * t ** 5;
            scratch.scale.setScalar(unit.scale * scale);
            scratch.euler.set(
                unit.flat[0],
                unit.flat[1] + flight.spin + t * TRANSFER_FX.spin.yaw,
                unit.flat[2] + t * TRANSFER_FX.spin.roll,
            );
        }
        scratch.quaternion.setFromEuler(scratch.euler);
        scratch.matrix.compose(scratch.position, scratch.quaternion, scratch.scale);
        mesh.setMatrixAt(count++, scratch.matrix.multiply(propMatrix));
    }
    showInstances(mesh, count);
}

/** One resource's flying units, in one instanced draw call. */
function ResourceFlights({
    game,
    resource,
    resolveAnchor,
    resolveSource,
}: TransferFxProps & { resource: ResourceId }) {
    const unit = RESOURCE_VISUALS[resource];
    const { nodes } = useProps();
    const { geometry, material, matrix } = getResourceMesh(nodes, resource);
    const ref = useRef<InstancedMesh>(null);
    const flights = useMemo(
        () =>
            createFlightPool(TRANSFER_FX.poolSize, (): UnitFlight["data"] => ({
                holder: "player",
                leap: false,
                units: undefined,
            })),
        [],
    );
    const scratch = useMemo(() => {
        const s = createTransformScratch();
        s.scale.setScalar(unit.scale); // the same size as in stacks
        return s;
    }, [unit]);

    useEffect(() => {
        /** A burst of `amount` units from `from` (filled by `place`) to `holder`. */
        const burst = (
            amount: number,
            holder: InventoryId,
            place: (out: Vector3) => void,
            delay = 0,
        ) => {
            const { seconds, arc, extraSeconds, extraArc } = TRANSFER_FX.catch;
            for (let i = 0; i < amount; i++) {
                const flight = launchFlight(
                    flights,
                    (resource === "fish" ? LEAP_SECONDS : seconds) + i * extraSeconds,
                    (resource === "fish" ? 3.15 : arc) + i * extraArc,
                    delay,
                );
                if (!flight) return;
                flight.data.holder = holder;
                flight.data.units = undefined;
                flight.data.leap = resource === "fish";
                place(flight.from);
            }
        };
        const offTransfer = game.events.on("resourceTransferred", ({ from, to, resource: r }) => {
            if (r !== resource) return;
            const { seconds, arc } = TRANSFER_FX.transfer;
            const flight = launchFlight(flights, seconds, resource === "log" ? arc * 1.45 : arc);
            if (!flight) return;
            flight.data.holder = to;
            flight.data.leap = false;
            const state = game.store.getState();
            flight.data.units = getCount(state, to, resource);
            if (!resolveAnchor(from, resource, flight.from, getCount(state, from, resource) + 1))
                flight.active = false;
        });
        const offGather = game.events.on("resourceGathered", (event) => {
            if (event.resource !== resource) return;
            burst(event.amount, event.inventory, (out) => resolveSource(event.spot, out));
        });
        // Cascade clusters into the bag instead of all the logs arriving on top of each other.
        let lastFall = -1;
        let wave = 0;
        const offFelled = game.events.on("treeFelled", ({ tree, inventory, amount }) => {
            const at = getForestTrees(game)[tree];
            if (resource !== "log" || !at || !amount) return;
            wave = lastFall === game.world.time ? wave + 1 : 0;
            lastFall = game.world.time;
            burst(
                amount,
                inventory,
                (out) => out.set(at.x, TRUNK_HEIGHT, at.z),
                Math.min(wave, 4) * 0.075,
            );
        });
        let lastPickup = -1;
        let pickup = 0;
        const offPickup = game.events.on("logPickedUp", ({ x, z }) => {
            if (resource !== "log") return;
            pickup = lastPickup === game.world.time ? pickup + 1 : 0;
            lastPickup = game.world.time;
            const flight = launchFlight(flights, 0.32 + pickup * 0.045, 1.65 + pickup * 0.18);
            if (!flight) return;
            flight.data.holder = PLAYER_INVENTORY;
            flight.data.units = undefined;
            flight.from.set(x, 0.2, z);
        });
        return () => {
            offPickup();
            offTransfer();
            offGather();
            offFelled();
        };
    }, [game, resource, flights, resolveAnchor, resolveSource]);

    useFrame((_, delta) => {
        const mesh = ref.current;
        if (mesh) drawFlights(mesh, flights, unit, resource, scratch, delta, resolveAnchor, matrix);
    });

    return (
        <instancedMesh
            name={resource + " flights"}
            ref={ref}
            args={[geometry, instancedMaterial(material), TRANSFER_FX.poolSize]}
            frustumCulled={false}
        />
    );
}

/**
 * Units flying between holders: storage, booths, characters, fishing holes and
 * felled trees. A fixed pool of flights per resource; purely visual.
 */
export function TransferFx(props: TransferFxProps) {
    return (
        <>
            <RewardSparks {...props} />
            {RESOURCE_IDS.map((resource) => (
                <ResourceFlights key={resource} resource={resource} {...props} />
            ))}
        </>
    );
}
