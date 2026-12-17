"use client";

import { boardPosition } from "@/game/features/aurora";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { InstancedMesh, Matrix4, Vector3 } from "three";
import {
    leapSeconds,
    MADE_SECONDS,
    SALE_FLIGHT,
    saleFlightSeconds,
    TRANSFER_SECONDS,
} from "@/game/core/render/stacks/useStackCount";
import { RewardSparks } from "./RewardSparks";
import { poseFish } from "./fishFlight";
import type { ProductionId } from "@/game/content/buildings";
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
/** Where the grill's and the cannery's goods go on and come off their machines. */
export interface MachineAnchors {
    /** Writes where the machine takes its input in ("in") or lets what it made out ("out"). */
    readonly point: (building: ProductionId, end: "in" | "out", out: Vector3) => void;
    /** The inventory the building takes `resource` from to start a unit, if it takes it. */
    readonly ingredientFrom: (building: ProductionId, resource: ResourceId) => InventoryId | null;
}
/**
 * Writes where the unit of `resource` landing at world time `landsAt` sits on the back of the
 * customer in pool slot `slot`; false when that customer is gone.
 */
export type CustomerResolver = (
    slot: number,
    resource: ResourceId,
    landsAt: number,
    out: Vector3,
) => boolean;

interface TransferFxProps extends SceneProps {
    readonly resolveAnchor: AnchorResolver;
    readonly resolveSource: SourceResolver;
    readonly resolveCustomer: CustomerResolver;
    readonly machines: MachineAnchors;
}

/**
 * Flights land on an inventory's holder, or on a customer (`customer` ≥ 0) who bought them, who
 * may be moving: `to` is refreshed every frame. A `fixed` flight lands where it was aimed (a
 * machine).
 */
type UnitFlight = ArcFlight<{
    holder: InventoryId;
    leap: boolean;
    units: number | undefined;
    customer: number;
    landsAt: number;
    fixed: boolean;
}>;

/** Clears a flight's target before it is aimed at an inventory. */
function aimAtInventory(flight: UnitFlight, holder: InventoryId, units?: number): void {
    flight.data.holder = holder;
    flight.data.units = units;
    flight.data.customer = -1;
    flight.data.leap = false;
    flight.data.fixed = false;
}

/** Aims a flight at a fixed point, which the caller writes into `flight.to`. */
function aimAtPoint(flight: UnitFlight): Vector3 {
    aimAtInventory(flight, flight.data.holder);
    flight.data.fixed = true;
    return flight.to;
}

/** Flying units: pool size, seconds in the air, arc heights (m) and tumbling (rad/flight). */
const TRANSFER_FX = {
    poolSize: 32,
    transfer: { seconds: TRANSFER_SECONDS, arc: 1.1 },
    /** Each extra unit of one catch (or one felled tree) flies a little later and higher, so they separate. */
    catch: { seconds: 0.45, arc: 2.2, extraSeconds: 0.1, extraArc: 0.5 },
    /** A chip of metal off an ore rock, and a good hopping off its machine onto its pile. */
    chip: { seconds: 0.4, arc: 1.5 },
    made: { seconds: MADE_SECONDS, arc: 1.3 },
    spin: { yaw: 6, roll: 4 },
} as const;

/** Logs leave a felled tree from about this high up its trunk, meat a bear from its back, and metal a rock from its ore. */
const TRUNK_HEIGHT = 1;
const BEAR_HEIGHT = 0.6;
const ORE_HEIGHT = 0.7;

/** Advances every active flight and writes the visible ones into the instanced mesh. */
function drawFlights(
    mesh: InstancedMesh,
    flights: readonly UnitFlight[],
    unit: ResourceVisual,
    resource: ResourceId,
    scratch: TransformScratch,
    delta: number,
    resolveAnchor: AnchorResolver,
    resolveCustomer: CustomerResolver,
    propMatrix: Matrix4,
): void {
    let count = 0;
    for (const flight of flights) {
        if (!flight.active || !advanceFlight(flight, delta)) continue;
        const { holder, units, customer, landsAt, fixed } = flight.data;
        const aimed =
            fixed ||
            (customer >= 0
                ? resolveCustomer(customer, resource, landsAt, flight.to)
                : resolveAnchor(holder, resource, flight.to, units));
        if (!aimed) {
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
    resolveCustomer,
    machines,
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
                customer: -1,
                landsAt: 0,
                fixed: false,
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
                    resource === "fish" ? leapSeconds(i) : seconds + i * extraSeconds,
                    (resource === "fish" ? 3.15 : arc) + i * extraArc,
                    delay,
                );
                if (!flight) return;
                aimAtInventory(
                    flight,
                    holder,
                    resource === "fish"
                        ? getCount(game.store.getState(), holder, resource) - amount + i + 1
                        : undefined,
                );
                flight.data.leap = resource === "fish";
                place(flight.from);
            }
        };
        const offTransfer = game.events.on("resourceTransferred", ({ from, to, resource: r }) => {
            if (r !== resource) return;
            const { seconds, arc } = TRANSFER_FX.transfer;
            const flight = launchFlight(flights, seconds, resource === "log" ? arc * 1.45 : arc);
            if (!flight) return;
            const state = game.store.getState();
            aimAtInventory(flight, to, getCount(state, to, resource));
            if (!resolveAnchor(from, resource, flight.from, getCount(state, from, resource) + 1))
                flight.active = false;
        });
        const offOrder = game.events.on("orderFilled", ({ resource: ordered, amount }) => {
            if (ordered !== resource) return;
            const left = getCount(game.store.getState(), "player", resource);
            for (let i = 0; i < amount; i++) {
                const flight = launchFlight(flights, 0.36 + i * 0.055, 1.28 + i * 0.22);
                if (!flight) return;
                aimAtPoint(flight).set(boardPosition.x, 1.35, boardPosition.z);
                if (!resolveAnchor("player", resource, flight.from, left + amount - i))
                    flight.active = false;
            }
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
            aimAtInventory(flight, PLAYER_INVENTORY);
            flight.from.set(x, 0.2, z);
        });
        // What a customer buys lifts off the top of the market's shelves, the top unit first,
        // sails over the counter and lands on their back one after another.
        const offSale = game.events.on("saleCompleted", (sale) => {
            if (sale.resource !== resource) return;
            const display = sale.from;
            const left = getCount(game.store.getState(), display, resource);
            for (let i = 0; i < sale.quantity; i++) {
                const seconds = saleFlightSeconds(i);
                const arc = SALE_FLIGHT.arc + i * SALE_FLIGHT.extraArc;
                const flight = launchFlight(flights, seconds, arc);
                if (!flight) return;
                aimAtInventory(flight, display);
                flight.data.customer = sale.customerSlot;
                flight.data.landsAt = game.world.time + seconds;
                if (!resolveAnchor(display, resource, flight.from, left + sale.quantity - i))
                    flight.active = false;
            }
        });
        // A knocked-out bear's meat bursts out of it; each pickaxe blow chips metal off its rock.
        const offBear = game.events.on("bearKnockedOut", ({ inventory, amount, x, z }) => {
            if (resource === "meat") burst(amount, inventory, (out) => out.set(x, BEAR_HEIGHT, z));
        });
        const offRock = game.events.on("rockHit", ({ inventory, x, z, amount }) => {
            if (resource !== "metal") return;
            if (amount > 1) return burst(amount, inventory, (out) => out.set(x, ORE_HEIGHT, z));
            const { seconds, arc } = TRANSFER_FX.chip;
            const flight = launchFlight(flights, seconds, arc);
            if (!flight) return;
            aimAtInventory(flight, inventory);
            flight.from.set(x, ORE_HEIGHT, z);
        });
        // A machine takes its input from the top of its hopper's pile (and the cannery a fish
        // from the basket) onto itself; what it made hops off onto its pile in the storage.
        const offStarted = game.events.on("productionStarted", ({ building }) => {
            const from = machines.ingredientFrom(building, resource);
            if (!from) return;
            const { seconds, arc } = TRANSFER_FX.transfer;
            const flight = launchFlight(flights, seconds, arc);
            if (!flight) return;
            machines.point(building, "in", aimAtPoint(flight));
            const left = getCount(game.store.getState(), from, resource);
            if (!resolveAnchor(from, resource, flight.from, left + 1)) flight.active = false;
        });
        const offMade = game.events.on("productionFinished", (event) => {
            if (event.resource !== resource) return;
            const { seconds, arc } = TRANSFER_FX.made;
            const flight = launchFlight(flights, seconds, arc);
            if (!flight) return;
            const state = game.store.getState();
            aimAtInventory(flight, event.inventory, getCount(state, event.inventory, resource));
            machines.point(event.building, "out", flight.from);
        });
        return () => {
            offBear();
            offRock();
            offStarted();
            offMade();
            offSale();
            offPickup();
            offTransfer();
            offOrder();
            offGather();
            offFelled();
        };
    }, [game, resource, flights, resolveAnchor, resolveSource, resolveCustomer, machines]);

    useFrame((_, delta) => {
        const mesh = ref.current;
        if (mesh)
            drawFlights(
                mesh,
                flights,
                unit,
                resource,
                scratch,
                delta,
                resolveAnchor,
                resolveCustomer,
                matrix,
            );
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
 * Units flying between holders: storage, the market, characters, fishing holes, felled trees,
 * knocked-out bears, ore rocks, the grill's and the cannery's machines, and from the market's
 * shelves onto the customer who bought them. A fixed pool of flights per resource; purely visual.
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
