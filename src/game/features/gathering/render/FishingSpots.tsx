"use client";

import { useStore } from "zustand";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    DoubleSide,
    Color,
    Object3D,
    type InstancedMesh,
    Vector3,
    type Group,
    type Mesh,
    type MeshBasicMaterial,
    type MeshStandardMaterial,
} from "three";
import { BALANCE } from "@/game/content/balance";
import { GATHER_SPOT_IDS, GATHER_SPOTS, type GatherSpotId } from "@/game/content/gatherSpots";
import { MAP } from "@/game/content/map";
import { WORKER_TYPES } from "@/game/content/workers";
import { showInstances } from "@/game/core/render/instancing/instances";
import { GroundPad } from "@/game/core/render/ground/GroundPad";
import { MARKER_COLORS } from "@/game/core/render/ground/groundMarkers";
import { progressBetweenSteps } from "@/game/core/render/motion/interpolate";
import { MergedProps } from "@/game/core/render/models/MergedProps";
import {
    RING_SEGMENTS,
    RingFillGeometry,
    setRingFill,
} from "@/game/core/render/ground/ProgressRing";
import {
    getPlayerCatchProgress,
    getPlayerFishingSpot,
    getSpotOwner,
    isGatherSpotFree,
} from "@/game/features/gathering";
import { getGathererCatchProgress } from "@/game/features/staff";
import type { Game, SceneProps } from "@/game/state/game";
import { ALL_DOCKS, DOCK_PIECES, dockPose } from "./dockLayout";

const RIPPLE_SECONDS = 0.6;
const ROD_COLOR = "#7a4a26";
/** The ice ring around each hole. While someone fishes, it fades and refills with the catch. */
const ICE_RING = { inner: 0.55, outer: 0.8, color: "#f4fbff", fadedOpacity: 0.3 } as const;

/**
 * 0..1 progress of the catch at a spot, or null while nobody fishes there. `alpha` (the render
 * clock) moves it on between steps so the ring fills smoothly. The player and the spot's
 * fisherman never fish at the same spot.
 */
function getSpotCatchProgress(game: Game, spot: GatherSpotId, alpha: number): number | null {
    if (getPlayerFishingSpot(game) === spot) {
        const progress = getPlayerCatchProgress(game);
        return progressBetweenSteps(progress, BALANCE.player.fishingInterval, alpha);
    }
    const owner = getSpotOwner(spot);
    const progress = owner ? getGathererCatchProgress(game, owner) : null;
    if (progress === null) return null;
    return progressBetweenSteps(progress, WORKER_TYPES.fisherman.gatherInterval, alpha);
}

const READY = new Color("#66ffff");
const BITE = new Color("#ffcc24");
const UP = new Vector3(0, 1, 0);

/**
 * The white ice ring floating around the hole. While the player or the spot's fisherman fishes
 * here it doubles as the catch timer: the ring fades, and a solid copy fills back in clockwise
 * from the top until the fish is caught.
 */
function IceRing({ game, clock, spot }: SceneProps & { spot: GatherSpotId }) {
    const { source } = GATHER_SPOTS[spot];
    const base = useRef<MeshStandardMaterial>(null);
    const fill = useRef<Mesh>(null);
    const rim = useRef<MeshBasicMaterial>(null);
    useFrame(() => {
        const f = fill.current;
        if (!f || !base.current) return;
        const progress = getSpotCatchProgress(game, spot, clock.alpha);
        base.current.opacity = progress === null ? 1 : ICE_RING.fadedOpacity;
        const t = progress ?? 0;
        const bite = Math.max(0, Math.min(1, (t - 0.68) * 5));
        if (rim.current) rim.current.color.lerpColors(READY, BITE, bite);
        f.scale.setScalar(1 + bite * 0.11 * (1 + Math.sin(t * 39)));
        setRingFill(f, t);
    });
    return (
        <group position={[source.x, 0, source.z]}>
            <mesh position-y={MAP.pond.waterY + 0.03} rotation-x={-Math.PI / 2} receiveShadow>
                <ringGeometry args={[ICE_RING.inner, ICE_RING.outer, RING_SEGMENTS]} />
                <meshStandardMaterial
                    ref={base}
                    color={ICE_RING.color}
                    roughness={0.8}
                    transparent
                    depthWrite={false}
                />
            </mesh>
            <mesh
                ref={fill}
                position-y={MAP.pond.waterY + 0.035}
                rotation-x={Math.PI / 2}
                visible={false}
                receiveShadow
            >
                <RingFillGeometry inner={ICE_RING.inner} outer={ICE_RING.outer} />
                <meshBasicMaterial ref={rim} toneMapped={false} side={DoubleSide} />
            </mesh>
        </group>
    );
}

function SpotVisual({ game, spot, clock }: SceneProps & { spot: GatherSpotId }) {
    const { source } = GATHER_SPOTS[spot];
    const rod = useRef<Mesh>(null);
    const { butt, axis, span, tip } = useMemo(() => {
        const { rodButt, rodTip } = dockPose(spot);
        const butt = new Vector3(rodButt.x, rodButt.y, rodButt.z);
        const span = new Vector3(rodTip.x, rodTip.y, rodTip.z).sub(butt);
        return {
            butt,
            span,
            axis: new Vector3(span.z, 0, -span.x).normalize(),
            tip: new Vector3(),
        };
    }, [spot]);
    const bobber = useRef<Group>(null);
    const line = useRef<Mesh>(null);
    const ripple = useRef<Mesh>(null);
    const rippleMaterial = useRef<MeshBasicMaterial>(null);
    const rippleAge = useRef(RIPPLE_SECONDS);
    const spray = useRef<InstancedMesh>(null);
    const drop = useMemo(() => new Object3D(), []);
    const end = useMemo(() => new Vector3(), []);

    useEffect(
        () =>
            game.events.on("resourceGathered", (event) => {
                if (event.spot === spot) rippleAge.current = 0;
            }),
        [game, spot],
    );

    useFrame((_, delta) => {
        const b = bobber.current;
        const l = line.current;
        const r = rod.current;
        if (!b || !l || !r) return;
        const progress = getSpotCatchProgress(game, spot, clock.alpha);
        const p = progress ?? 0;
        const bite = Math.max(0, (p - 0.7) / 0.3);
        const tug = bite * (0.65 + 0.35 * Math.sin(p * 49));
        rippleAge.current = Math.min(rippleAge.current + delta, RIPPLE_SECONDS);
        const t = rippleAge.current / RIPPLE_SECONDS;
        const snap = Math.cos(t * 10) * (1 - t) ** 3;
        // The rod dips twice and springs up sharply as the fish clears the water.
        tip.copy(span).applyAxisAngle(axis, tug * 0.32 - 0.52 * snap);
        r.position.copy(butt).addScaledVector(tip, 0.5);
        r.quaternion.setFromUnitVectors(UP, end.copy(tip).normalize());
        tip.add(butt);
        const bob = Math.sin(p * 14) * 0.065 - 0.32 * tug + 0.56 * Math.max(0, snap);
        b.visible = progress !== null;
        b.position.set(source.x + tug * 0.18, MAP.pond.waterY + 0.13 + bob, source.z);
        b.scale.setScalar(1 + bite * 0.34);
        end.copy(b.position);
        l.position.copy(tip).add(end).multiplyScalar(0.5);
        l.lookAt(end);
        l.scale.set(1, 1, tip.distanceTo(end));
        if (ripple.current && rippleMaterial.current) {
            ripple.current.visible = t < 1;
            ripple.current.scale.setScalar(0.8 + (1 - (1 - t) ** 2) * 3.8);
            rippleMaterial.current.opacity = (1 - t) ** 1.4;
        }
        const drops = spray.current;
        if (!drops) return;
        let count = 0;
        if (t < 1) {
            for (let i = 0; i < 22; i++) {
                const angle = i * 2.4;
                const age = t * (1 + (i % 4) * 0.15);
                if (age >= 1) continue;
                const radius = 0.28 + age * (0.73 + (i % 5) * 0.25);
                const height = age * (1 - age) * (4.2 + (i % 7) * 0.82);
                const size = (0.07 + (i % 3) * 0.022) * (1 - age * age);
                drop.position.set(Math.sin(angle) * radius, height, Math.cos(angle) * radius);
                drop.rotation.set(0, angle, (age - 0.5) * 2.4, "YXZ");
                drop.scale.set(size, size * (1.4 + Math.abs(0.5 - age) * 3), size);
                drop.updateMatrix();
                drops.setMatrixAt(count++, drop.matrix);
            }
        }
        showInstances(drops, count);
    });

    return (
        <group>
            <mesh ref={rod} castShadow>
                <cylinderGeometry args={[0.04, 0.066, span.length(), 6]} />
                <meshStandardMaterial color={ROD_COLOR} roughness={0.8} />
            </mesh>
            <instancedMesh
                ref={spray}
                name={"Catch splash " + spot}
                frustumCulled={false}
                args={[undefined, undefined, 22]}
                position={[source.x, MAP.pond.waterY, source.z]}
            >
                <octahedronGeometry args={[1, 0]} />
                <meshStandardMaterial
                    color="#bcfbff"
                    emissive="#4ecfff"
                    emissiveIntensity={0.55}
                    roughness={0.25}
                />
            </instancedMesh>
            {/* Darker water inside the ice ring */}
            <mesh position={[source.x, MAP.pond.waterY + 0.02, source.z]} rotation-x={-Math.PI / 2}>
                <circleGeometry args={[ICE_RING.inner, 24]} />
                <meshStandardMaterial color="#2a8cbf" roughness={0.25} />
            </mesh>
            <mesh
                ref={ripple}
                position={[source.x, MAP.pond.waterY + 0.05, source.z]}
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
                <mesh>
                    <sphereGeometry args={[0.18, 10, 8]} />
                    <meshStandardMaterial color="#ff3926" />
                </mesh>
                <mesh position-y={0.022}>
                    <cylinderGeometry args={[0.181, 0.181, 0.068, 10]} />
                    <meshBasicMaterial color="#fffde4" />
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
 * Docks on the pond, each with a rod and an ice ring around its hole (its chair is the
 * fisherman's: staff's `FishermanChairs`). Docks whose
 * fisherman isn't hired yet show a pad: the player fishes there by standing on it.
 */
export function FishingSpots({ game, clock }: SceneProps) {
    const pier = useStore(game.store, (s) => isGatherSpotFree(s, "pier"));
    return (
        <group>
            <MergedProps pieces={pier ? ALL_DOCKS : DOCK_PIECES} />
            {GATHER_SPOT_IDS.map((id) =>
                id === "pier" && !pier ? null : (
                    <group key={id}>
                        <SpotVisual game={game} clock={clock} spot={id} />
                        <IceRing game={game} clock={clock} spot={id} />
                        <GroundPad
                            x={GATHER_SPOTS[id].position.x}
                            z={GATHER_SPOTS[id].position.z}
                            radius={GATHER_SPOTS[id].radius}
                            color={MARKER_COLORS.fish}
                            isVisible={() => isGatherSpotFree(game.store.getState(), id)}
                            isActive={() => getPlayerFishingSpot(game) === id}
                        />
                    </group>
                ),
            )}
        </group>
    );
}
