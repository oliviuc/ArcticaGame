"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { RingGeometry, type Mesh, type MeshBasicMaterial } from "three";
import { boothPosition, marketOrigin, marketWidth } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import { shakeCamera } from "@/game/core/render/camera/cameraShake";
import {
    CONFETTI,
    createBurstEffects,
    disposeBurstEffects,
    placeBurstEffects,
    type Burst,
} from "@/game/core/render/effects/celebrationBursts";
import { getMarketLevel } from "@/game/features/marketplace";
import { getMapLevel } from "@/game/features/terrain";
import type { Game, SceneProps } from "@/game/state/game";
import { hallTop } from "./marketHallGeometry";

/**
 * Rush hour's party: confetti cannons at both ends of the hall as the bell rings, then a pop
 * off the roof every `popEvery` seconds, alternating ends, for as long as it lasts.
 */
const RUSH_PARTY = {
    cannon: { confetti: 46, power: 0.85, height: 2.4, puffs: 5, puffRadius: [0.4, 1.7] },
    pop: { confetti: 22, power: 0.65 },
    popEvery: 2.4,
    ringReach: 7,
    shake: 0.28,
} as const;

/** A VIP served: a shower of confetti over the counter they stood at. */
const VIP_PARTY = { confetti: 38, power: 0.62, height: 1.7, ringReach: 3.2, shake: 0.2 } as const;

/** The golden ring that runs out over the snow as a party starts. */
const RING = { seconds: 0.65, opacity: 0.85, color: "#ffc93c" } as const;

/** One party, mounted while it plays: its confetti, and the ring from its middle. */
interface Party {
    readonly id: number;
    readonly x: number;
    readonly z: number;
    readonly bursts: readonly Burst[];
    readonly ringReach: number;
    readonly shake: number;
}

/** Rush hour's bursts round the hall where it stands now. */
function rushParty(game: Game, id: number, seconds: number): Party {
    const state = game.store.getState();
    const market = getMarketLevel(state);
    const origin = marketOrigin(getMapLevel(state));
    const half = marketWidth(market) / 2;
    const x = origin.x + half;
    const z = origin.z - 1.5;
    const { cannon, pop, popEvery } = RUSH_PARTY;
    const bursts: Burst[] = [-1, 1].map((side) => ({
        time: 0,
        x: x + side * (half + 0.4),
        z: origin.z + 0.6,
        height: cannon.height,
        confetti: cannon.confetti,
        puffs: cannon.puffs,
        puffRadius: cannon.puffRadius,
        power: cannon.power,
    }));
    for (let i = 1; i * popEvery < seconds; i++) {
        bursts.push({
            time: i * popEvery,
            x: x + (i % 2 ? -0.5 : 0.5) * half,
            z,
            height: hallTop(market) - 0.6,
            confetti: pop.confetti,
            puffs: 0,
            puffRadius: [0, 0],
            power: pop.power,
        });
    }
    return {
        id,
        x,
        z: origin.z + 1,
        bursts,
        ringReach: half + RUSH_PARTY.ringReach,
        shake: RUSH_PARTY.shake,
    };
}

function Celebrate({ party, onDone }: { party: Party; onDone: () => void }) {
    const fx = useMemo(() => createBurstEffects(party.bursts), [party]);
    useEffect(() => () => disposeBurstEffects(fx), [fx]);
    const ringGeometry = useMemo(() => new RingGeometry(0.9, 1, 72), []);
    useEffect(() => () => ringGeometry.dispose(), [ringGeometry]);
    const ring = useRef<Mesh>(null);
    const ringMaterial = useRef<MeshBasicMaterial>(null);
    const elapsed = useRef(0);
    const done = useRef(false);
    const seconds = useMemo(
        () => Math.max(...party.bursts.map((burst) => burst.time)) + CONFETTI.lifetime,
        [party],
    );

    useFrame((_, delta) => {
        if (elapsed.current === 0) shakeCamera(party.shake);
        elapsed.current += delta;
        const t = elapsed.current;
        placeBurstEffects(fx, t);
        if (ring.current && ringMaterial.current) {
            const p = t / RING.seconds;
            ring.current.visible = p < 1;
            ring.current.scale.setScalar(1 + party.ringReach * (1 - (1 - Math.min(p, 1)) ** 3));
            ringMaterial.current.opacity = RING.opacity * (1 - Math.min(p, 1));
        }
        if (t > seconds && !done.current) {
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
                position={[party.x, 0.08, party.z]}
                rotation-x={-Math.PI / 2}
            >
                <meshBasicMaterial
                    ref={ringMaterial}
                    color={RING.color}
                    transparent
                    depthWrite={false}
                    toneMapped={false}
                />
            </mesh>
        </group>
    );
}

/**
 * The market's own parties: confetti cannons and pops off the roof through rush hour, and a
 * shower over the counter as a VIP is served, each with a golden ring over the snow and a jolt
 * of the camera. Nothing is mounted while none plays.
 */
export function MarketPartyFx({ game }: SceneProps) {
    const [parties, setParties] = useState<readonly Party[]>([]);
    useEffect(() => {
        let next = 0;
        const play = (party: Party) => setParties((now) => [...now.slice(-2), party]);
        const offRush = game.events.on("rushStarted", ({ seconds }) => {
            play(rushParty(game, next++, seconds));
        });
        const offSale = game.events.on("saleCompleted", ({ booth, vip }) => {
            if (!vip) return;
            const { x, z } = boothPosition(getMapLevel(game.store.getState()), booth);
            const front = z + MAP.market.frontOffsetZ;
            const { confetti, power, height, ringReach, shake } = VIP_PARTY;
            const burst: Burst = {
                time: 0,
                x,
                z: front,
                height,
                confetti,
                puffs: 0,
                puffRadius: [0, 0],
                power,
            };
            play({ id: next++, x, z: front, bursts: [burst], ringReach, shake });
        });
        return () => {
            offRush();
            offSale();
        };
    }, [game]);
    return (
        <>
            {parties.map((party) => (
                <Celebrate
                    key={party.id}
                    party={party}
                    onDone={() => setParties((now) => now.filter((other) => other !== party))}
                />
            ))}
        </>
    );
}
