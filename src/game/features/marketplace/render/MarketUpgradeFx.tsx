"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
    Object3D,
    RingGeometry,
    type InstancedMesh,
    type Mesh,
    type MeshBasicMaterial,
} from "three";
import { marketOrigin, marketWidth, type MarketLevel } from "@/game/content/buildings";
import type { MapLevel } from "@/game/content/mapLevels";
import { shakeCamera } from "@/game/core/render/camera/cameraShake";
import {
    CONFETTI,
    createBurstEffects,
    disposeBurstEffects,
    placeBurstEffects,
    type Burst,
} from "@/game/core/render/effects/celebrationBursts";
import { showInstances } from "@/game/core/render/instancing/instances";
import { createGlint } from "@/game/core/render/models/glint";
import { hashNoise } from "@/game/core/random/hashNoise";
import { getMapLevel } from "@/game/features/terrain";
import type { SceneProps } from "@/game/state/game";
import { hallTop } from "./marketHallGeometry";
import { HALL_BUILD } from "./MarketHall";

/** One upgrade's celebration: where the new hall stands, and how big it is. */
interface Celebration {
    readonly id: number;
    readonly x: number;
    readonly z: number;
    readonly width: number;
    readonly top: number;
}

/** A golden ring running out over the snow from the hall as it lands. */
const RING = {
    at: HALL_BUILD.base.at + 0.12,
    seconds: 0.7,
    opacity: 0.9,
    color: "#ffc93c",
} as const;

/** Glints twinkling all over the new hall once it stands, and as its lights come on. */
const GLINTS = { count: 40, from: HALL_BUILD.base.at + 0.3, spread: 1.6, seconds: 0.55, size: 0.5 };

/** The camera jolts as the hall lands, and again (softer) as its tower shoots up. */
const SHAKES = [
    { at: HALL_BUILD.base.at + 0.1, amount: 0.5 },
    { at: HALL_BUILD.tower.at + 0.15, amount: 0.3 },
] as const;

/** Seconds until the last confetti has landed. */
const SECONDS = HALL_BUILD.lights.at + CONFETTI.lifetime;

/**
 * Snow puffs as the old hall squashes, then confetti and puffs as the new one lands, and a
 * second shower of confetti off the roof as its lights come on.
 */
function planBursts(at: Celebration): Burst[] {
    const reach = at.width / 2;
    return [
        {
            time: HALL_BUILD.leave * 0.7,
            x: at.x,
            z: at.z,
            height: 0,
            confetti: 0,
            puffs: 16,
            puffRadius: [reach * 0.6, reach + 2.5],
            power: 0.8,
        },
        {
            time: HALL_BUILD.base.at + 0.15,
            x: at.x,
            z: at.z,
            height: 3,
            confetti: 90,
            puffs: 18,
            puffRadius: [reach * 0.8, reach + 4],
            power: 1,
        },
        {
            time: HALL_BUILD.lights.at,
            x: at.x,
            z: at.z - 1,
            height: at.top - 0.5,
            confetti: 60,
            puffs: 0,
            puffRadius: [0, 0],
            power: 0.75,
        },
    ];
}

/** The new hall's middle, size and top, at the current map level. */
function celebrationAt(id: number, level: MapLevel, market: MarketLevel): Celebration {
    const origin = marketOrigin(level);
    const width = marketWidth(market);
    return { id, x: origin.x + width / 2, z: origin.z - 2, width, top: hallTop(market) };
}

/** Where glint `i` twinkles: somewhere over the hall's front, from the deck up to its roof. */
function glintSpot(at: Celebration, i: number, out: Object3D["position"]): void {
    out.set(
        at.x + (hashNoise(i, 12.9898, 4.1) - 0.5) * (at.width + 1),
        0.6 + hashNoise(i, 78.233, 1.3) * (at.top - 0.4),
        at.z + 1.2 + hashNoise(i, 39.425, 7.7) * 1.6,
    );
}

/** One celebration, mounted while it plays. */
function Celebrate({ at, onDone }: { at: Celebration; onDone: () => void }) {
    const fx = useMemo(() => createBurstEffects(planBursts(at)), [at]);
    useEffect(() => () => disposeBurstEffects(fx), [fx]);
    const ringGeometry = useMemo(() => new RingGeometry(0.9, 1, 96), []);
    const glint = useMemo(() => createGlint(), []);
    useEffect(
        () => () => {
            ringGeometry.dispose();
            glint.dispose();
        },
        [ringGeometry, glint],
    );
    const ring = useRef<Mesh>(null);
    const ringMaterial = useRef<MeshBasicMaterial>(null);
    const glints = useRef<InstancedMesh>(null);
    const pose = useMemo(() => new Object3D(), []);
    const elapsed = useRef(0);
    const shaken = useRef(0);
    const done = useRef(false);

    useFrame(({ camera }, delta) => {
        elapsed.current += delta;
        const t = elapsed.current;
        placeBurstEffects(fx, t);
        const next = SHAKES[shaken.current];
        if (next && t >= next.at) {
            shakeCamera(next.amount);
            shaken.current++;
        }
        if (ring.current && ringMaterial.current) {
            const p = (t - RING.at) / RING.seconds;
            ring.current.visible = p > 0 && p < 1;
            ring.current.scale.setScalar(1 + (at.width / 2 + 6) * (1 - (1 - Math.max(p, 0)) ** 3));
            ringMaterial.current.opacity = RING.opacity * (1 - Math.max(p, 0));
        }
        const stars = glints.current;
        if (stars) {
            let shown = 0;
            for (let i = 0; i < GLINTS.count; i++) {
                const p = (t - GLINTS.from - (i / GLINTS.count) * GLINTS.spread) / GLINTS.seconds;
                if (p < 0 || p >= 1) continue;
                glintSpot(at, i, pose.position);
                pose.quaternion.copy(camera.quaternion);
                pose.rotateZ(p * 2);
                pose.scale.setScalar(GLINTS.size * Math.sin(Math.PI * p));
                pose.updateMatrix();
                stars.setMatrixAt(shown++, pose.matrix);
            }
            showInstances(stars, shown);
        }
        if (t > SECONDS && !done.current) {
            done.current = true;
            onDone();
        }
    });

    return (
        <group>
            <primitive object={fx.confettiMesh} />
            <primitive object={fx.puffMesh} />
            <mesh
                ref={ring}
                geometry={ringGeometry}
                position={[at.x, 0.07, at.z + 1]}
                rotation-x={-Math.PI / 2}
                visible={false}
            >
                <meshBasicMaterial
                    ref={ringMaterial}
                    color={RING.color}
                    transparent
                    depthWrite={false}
                    toneMapped={false}
                />
            </mesh>
            <instancedMesh
                name="Market upgrade glints"
                ref={glints}
                args={[glint, undefined, GLINTS.count]}
                frustumCulled={false}
            >
                <meshBasicMaterial vertexColors toneMapped={false} />
            </instancedMesh>
        </group>
    );
}

/** The market upgrade's celebration around the hall as it rebuilds itself (`MarketHall`). */
export function MarketUpgradeFx({ game }: SceneProps) {
    const [playing, setPlaying] = useState<Celebration | null>(null);
    useEffect(() => {
        let next = 0;
        return game.events.on("marketUpgraded", ({ level }) => {
            const mapLevel = getMapLevel(game.store.getState());
            setPlaying(celebrationAt(next++, mapLevel, level));
        });
    }, [game]);
    if (!playing) return null;
    return <Celebrate key={playing.id} at={playing} onDone={() => setPlaying(null)} />;
}
