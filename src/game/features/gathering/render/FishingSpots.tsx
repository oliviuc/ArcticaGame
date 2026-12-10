"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Vector3, type Group, type Mesh, type MeshBasicMaterial } from "three";
import { GATHER_SPOTS, PLAYER_GATHER_SPOT, type GatherSpotId } from "@/game/content/gatherSpots";
import { WORKERS } from "@/game/content/workers";
import { keysOf } from "@/game/core/records";
import { GroundPad } from "@/game/core/render/GroundPad";
import { lerp } from "@/game/core/render/interpolate";
import { SOURCE_OFFSET_Z } from "@/game/features/gathering";
import type { Mover } from "@/game/core/movement/mover";
import type { Game, SceneProps } from "@/game/state/game";

const SPOT_IDS = keysOf(GATHER_SPOTS);
const RIPPLE_SECONDS = 0.6;

/** The character currently fishing at a spot, if any. */
function fisherAt(game: Game, spot: GatherSpotId): Mover | null {
    if (spot === PLAYER_GATHER_SPOT) {
        return game.world.player.activity === "fishing" ? game.world.player : null;
    }
    for (const worker of game.world.staff.workers) {
        const def = WORKERS[worker.id];
        if (def.type === "fisherman" && def.spot === spot && worker.phase === "gathering") {
            return worker;
        }
    }
    return null;
}

function SpotVisual({ game, clock, spot }: SceneProps & { spot: GatherSpotId }) {
    const { position } = GATHER_SPOTS[spot];
    const hole = useMemo(
        () => new Vector3(position.x, 0.06, position.z + SOURCE_OFFSET_Z),
        [position],
    );
    const bobber = useRef<Group>(null);
    const line = useRef<Mesh>(null);
    const ripple = useRef<Mesh>(null);
    const rippleMaterial = useRef<MeshBasicMaterial>(null);
    const rippleAge = useRef(RIPPLE_SECONDS);
    const hand = useMemo(() => new Vector3(), []);

    useEffect(
        () =>
            game.events.on("resourceGathered", (event) => {
                if (event.spot === spot) rippleAge.current = 0;
            }),
        [game, spot],
    );

    useFrame(({ clock: time }, delta) => {
        const fisher = fisherAt(game, spot);
        const b = bobber.current;
        const l = line.current;
        if (!b || !l) return;
        b.visible = l.visible = fisher !== null;
        if (fisher) {
            const bob = Math.sin(time.elapsedTime * 5) * 0.04;
            b.position.set(hole.x, 0.08 + bob, hole.z);
            // Rod tip: ahead and to the right of the character's raised hand.
            const x = lerp(fisher.prevX, fisher.x, clock.alpha);
            const z = lerp(fisher.prevZ, fisher.z, clock.alpha);
            hand.set(x - 0.55, 2.3, z - 0.9);
            l.position.copy(hand).add(b.position).multiplyScalar(0.5);
            l.lookAt(b.position);
            l.scale.set(1, 1, hand.distanceTo(b.position));
        }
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
            {/* Ice hole */}
            <mesh position={hole} rotation-x={-Math.PI / 2} receiveShadow>
                <circleGeometry args={[0.55, 24]} />
                <meshStandardMaterial color="#1d5f8a" roughness={0.25} />
            </mesh>
            <mesh position={[hole.x, 0.05, hole.z]} rotation-x={-Math.PI / 2}>
                <ringGeometry args={[0.55, 0.78, 24]} />
                <meshStandardMaterial color="#f4fbff" roughness={0.9} />
            </mesh>
            <mesh ref={ripple} position={[hole.x, 0.08, hole.z]} rotation-x={-Math.PI / 2}>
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

/** Ice holes on the lake, with a line and bobber while someone fishes there. */
export function FishingSpots({ game, clock }: SceneProps) {
    const spot = GATHER_SPOTS[PLAYER_GATHER_SPOT];
    return (
        <group>
            {SPOT_IDS.map((id) => (
                <SpotVisual key={id} game={game} clock={clock} spot={id} />
            ))}
            <GroundPad
                x={spot.position.x}
                z={spot.position.z}
                radius={spot.radius}
                color="#3fb0ff"
                isActive={() => game.world.player.activity === "fishing"}
            />
        </group>
    );
}
