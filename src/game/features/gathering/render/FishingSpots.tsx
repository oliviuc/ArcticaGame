"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    DoubleSide,
    Quaternion,
    Vector3,
    type Group,
    type Mesh,
    type MeshBasicMaterial,
    type MeshStandardMaterial,
} from "three";
import { BALANCE } from "@/game/content/balance";
import { GATHER_SPOTS, type GatherSpotId } from "@/game/content/gatherSpots";
import { WORKER_TYPES, WORKERS } from "@/game/content/workers";
import { GroundPad } from "@/game/core/render/GroundPad";
import { MergedProps } from "@/game/core/render/MergedProps";
import {
    GATHER_SPOT_IDS,
    getPlayerCatchProgress,
    getPlayerFishingSpot,
    isGatherSpotFree,
} from "@/game/features/gathering";
import { POND_WATER_Y } from "@/game/features/terrain";
import type { Game, SceneProps } from "@/game/state/game";
import { DOCK_PIECES, dockPose } from "./dockLayout";

const RIPPLE_SECONDS = 0.6;
const ROD_COLOR = "#7a4a26";
/** The ice ring around each hole. While someone fishes, it fades and refills with the catch. */
const ICE_RING = { inner: 0.55, outer: 0.8, color: "#f4fbff", fadedOpacity: 0.3 } as const;
const CATCH_SEGMENTS = 48;
const STEP_SECONDS = 1 / BALANCE.simulation.stepsPerSecond;

/**
 * 0..1 progress of the catch at a spot, or null while nobody fishes there. `alpha` (the render
 * clock) moves it on between steps so the ring fills smoothly. The player and the spot's
 * fisherman never fish at the same spot.
 */
function getSpotCatchProgress(game: Game, spot: GatherSpotId, alpha: number): number | null {
    if (getPlayerFishingSpot(game) === spot) {
        const stepProgress = STEP_SECONDS / BALANCE.player.fishingInterval;
        return getPlayerCatchProgress(game) + alpha * stepProgress;
    }
    for (const worker of game.world.staff.workers) {
        const def = WORKERS[worker.id];
        if (def.type === "fisherman" && def.spot === spot && worker.phase === "gathering") {
            const interval = WORKER_TYPES[def.type].gatherInterval;
            return (worker.timer + alpha * STEP_SECONDS) / interval;
        }
    }
    return null;
}

/** The rod resting on the dock, as a thin cylinder from its butt to its tip. */
function Rod({ spot }: { spot: GatherSpotId }) {
    const { position, quaternion, length } = useMemo(() => {
        const { rodButt, rodTip } = dockPose(spot);
        const butt = new Vector3(rodButt.x, rodButt.y, rodButt.z);
        const tip = new Vector3(rodTip.x, rodTip.y, rodTip.z);
        const direction = tip.clone().sub(butt);
        return {
            position: butt.clone().add(tip).multiplyScalar(0.5),
            quaternion: new Quaternion().setFromUnitVectors(
                new Vector3(0, 1, 0),
                direction.clone().normalize(),
            ),
            length: direction.length(),
        };
    }, [spot]);
    return (
        <mesh position={position} quaternion={quaternion} castShadow>
            <cylinderGeometry args={[0.035, 0.06, length, 6]} />
            <meshStandardMaterial color={ROD_COLOR} roughness={0.8} />
        </mesh>
    );
}

/**
 * The white ice ring floating around the hole. While the player or the spot's fisherman fishes
 * here it doubles as the catch timer: the ring fades, and a solid copy fills back in clockwise from the top (drawing
 * only the first part of its triangles) until the fish is caught.
 */
function IceRing({ game, clock, spot }: SceneProps & { spot: GatherSpotId }) {
    const { source } = GATHER_SPOTS[spot];
    const base = useRef<MeshStandardMaterial>(null);
    const fill = useRef<Mesh>(null);
    useFrame(() => {
        const f = fill.current;
        if (!f || !base.current) return;
        const progress = getSpotCatchProgress(game, spot, clock.alpha);
        const fishing = progress !== null;
        base.current.opacity = fishing ? ICE_RING.fadedOpacity : 1;
        f.visible = fishing;
        if (!fishing) return;
        const segments = Math.round(Math.min(progress, 1) * CATCH_SEGMENTS);
        f.geometry.setDrawRange(0, segments * 6); // two triangles per segment
    });
    return (
        <group position={[source.x, 0, source.z]}>
            <mesh position-y={POND_WATER_Y + 0.03} rotation-x={-Math.PI / 2} receiveShadow>
                <ringGeometry args={[ICE_RING.inner, ICE_RING.outer, CATCH_SEGMENTS]} />
                <meshStandardMaterial
                    ref={base}
                    color={ICE_RING.color}
                    roughness={0.8}
                    transparent
                    depthWrite={false}
                />
            </mesh>
            {/* Laid face-down (+PI/2) so increasing angles run clockwise on screen. */}
            <mesh
                ref={fill}
                position-y={POND_WATER_Y + 0.035}
                rotation-x={Math.PI / 2}
                visible={false}
                receiveShadow
            >
                <ringGeometry
                    args={[
                        ICE_RING.inner,
                        ICE_RING.outer,
                        CATCH_SEGMENTS,
                        1,
                        -Math.PI / 2,
                        Math.PI * 2,
                    ]}
                />
                <meshStandardMaterial color={ICE_RING.color} roughness={0.8} side={DoubleSide} />
            </mesh>
        </group>
    );
}

function SpotVisual({ game, spot }: SceneProps & { spot: GatherSpotId }) {
    const { source } = GATHER_SPOTS[spot];
    const tip = useMemo(() => {
        const { rodTip } = dockPose(spot);
        return new Vector3(rodTip.x, rodTip.y, rodTip.z);
    }, [spot]);
    const bobber = useRef<Group>(null);
    const line = useRef<Mesh>(null);
    const ripple = useRef<Mesh>(null);
    const rippleMaterial = useRef<MeshBasicMaterial>(null);
    const rippleAge = useRef(RIPPLE_SECONDS);
    const end = useMemo(() => new Vector3(), []);

    useEffect(
        () =>
            game.events.on("resourceGathered", (event) => {
                if (event.spot === spot) rippleAge.current = 0;
            }),
        [game, spot],
    );

    useFrame(({ clock: time }, delta) => {
        const b = bobber.current;
        const l = line.current;
        if (!b || !l) return;
        // The line always hangs into the hole; the bobber floats while someone fishes.
        const fishing = getSpotCatchProgress(game, spot, 0) !== null;
        const bob = fishing ? Math.sin(time.elapsedTime * 5) * 0.04 : 0;
        b.visible = fishing;
        b.position.set(source.x, POND_WATER_Y + 0.05 + bob, source.z);
        end.set(source.x, POND_WATER_Y + 0.08 + bob, source.z);
        l.position.copy(tip).add(end).multiplyScalar(0.5);
        l.lookAt(end);
        l.scale.set(1, 1, tip.distanceTo(end));
        const r = ripple.current;
        if (r && rippleMaterial.current) {
            rippleAge.current = Math.min(rippleAge.current + delta, RIPPLE_SECONDS);
            const t = rippleAge.current / RIPPLE_SECONDS;
            r.visible = t < 1;
            r.scale.setScalar(0.4 + t * 1.4);
            rippleMaterial.current.opacity = 0.8 * (1 - t);
        }
    });

    return (
        <group>
            <Rod spot={spot} />
            {/* Darker water inside the ice ring */}
            <mesh position={[source.x, POND_WATER_Y + 0.02, source.z]} rotation-x={-Math.PI / 2}>
                <circleGeometry args={[ICE_RING.inner, 24]} />
                <meshStandardMaterial color="#2a8cbf" roughness={0.25} />
            </mesh>
            <mesh
                ref={ripple}
                position={[source.x, POND_WATER_Y + 0.05, source.z]}
                rotation-x={-Math.PI / 2}
            >
                <ringGeometry args={[0.32, 0.42, 24]} />
                <meshBasicMaterial
                    ref={rippleMaterial}
                    color="#ffffff"
                    transparent
                    depthWrite={false}
                />
            </mesh>
            <group ref={bobber}>
                <mesh position={[0, 0.06, 0]}>
                    <sphereGeometry args={[0.1, 10, 8]} />
                    <meshStandardMaterial color="#ff4d4d" />
                </mesh>
            </group>
            <mesh ref={line}>
                <boxGeometry args={[0.02, 0.02, 1]} />
                <meshBasicMaterial color="#26323d" />
            </mesh>
        </group>
    );
}

/**
 * Docks on the pond, each with a rod, a barrel and an ice ring around its hole. Docks whose
 * fisherman isn't hired yet show a pad: the player fishes there by standing on it.
 */
export function FishingSpots({ game, clock }: SceneProps) {
    return (
        <group>
            <MergedProps pieces={DOCK_PIECES} />
            {GATHER_SPOT_IDS.map((id) => (
                <group key={id}>
                    <SpotVisual game={game} clock={clock} spot={id} />
                    <IceRing game={game} clock={clock} spot={id} />
                    <GroundPad
                        x={GATHER_SPOTS[id].position.x}
                        z={GATHER_SPOTS[id].position.z}
                        radius={GATHER_SPOTS[id].radius}
                        color="#3fb0ff"
                        isVisible={() => isGatherSpotFree(game.store.getState(), id)}
                        isActive={() => getPlayerFishingSpot(game) === id}
                    />
                </group>
            ))}
        </group>
    );
}
