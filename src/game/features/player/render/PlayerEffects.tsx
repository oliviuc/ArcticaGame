import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    CylinderGeometry,
    SphereGeometry,
    IcosahedronGeometry,
    Object3D,
    Color,
    type InstancedMesh,
    type Group,
} from "three";
import { STEP_SECONDS } from "@/game/content/balance";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";
import { showInstances } from "@/game/core/render/instancing/instances";
import { shakeCamera } from "@/game/core/render/camera/cameraShake";
import { lerp } from "@/game/core/render/motion/interpolate";
import type { SceneProps } from "@/game/state/game";

/** In metres relative to the Kenney head joint, scaled back into its rig space. */
export function WinterHat() {
    const hat = useMemo(
        () =>
            mergeParts([
                placePart(
                    new SphereGeometry(0.72, 16, 10).scale(1, 0.94, 1.06),
                    "#ff3423",
                    0,
                    0.64,
                    -0.04,
                ),
                placePart(
                    new CylinderGeometry(0.75, 0.73, 0.2, 20).scale(1, 1, 1.08),
                    "#fff2cb",
                    0,
                    0.57,
                    0.01,
                ),
                placePart(
                    new CylinderGeometry(0.73, 0.75, 0.065, 20).scale(1, 1, 1.08),
                    "#ff9822",
                    0,
                    0.71,
                    0.01,
                ),
                placePart(new IcosahedronGeometry(0.235, 1), "#fff6d5", 0.04, 1.39, -0.11),
                ...[-1, 1].map((side) =>
                    placePart(
                        new SphereGeometry(0.24, 10, 7).scale(0.7, 1, 1),
                        "#ef3023",
                        side * 0.61,
                        0.39,
                        0.03,
                    ),
                ),
            ]),
        [],
    );
    useEffect(() => () => hat.dispose(), [hat]);
    return (
        <mesh geometry={hat} scale={1 / 2.6}>
            <meshStandardMaterial vertexColors roughness={0.88} />
        </mesh>
    );
}

const flakes = 76;
const powder = new Color("#ffffff");
const ice = new Color("#52dfff");

function makeTrail() {
    return {
        index: 0,
        dummy: new Object3D(),
        puffs: Array.from({ length: flakes }, () => ({
            x: 0,
            z: 0,
            dx: 0,
            dz: 0,
            at: -Infinity,
        })),
    };
}

/** A pool of little snowballs kicked out behind the boots. */
export function SnowTrail({ game, clock }: SceneProps) {
    const ring = useRef<Group>(null);
    const mesh = useRef<InstancedMesh>(null);
    const pool = useRef(useMemo(() => makeTrail(), []));
    const p = game.world.player;
    useEffect(() => {
        const trail = pool.current;
        const step = game.events.on("playerStepped", ({ foot }) => burst(foot === "left" ? 1 : -1));
        const reel = game.events.on("reelResult", ({ caught }) => {
            if (caught) shakeCamera(0.33);
        });
        function burst(side: number) {
            const angle = p.heading;
            for (let i = 0; i < 4; i++) {
                const puff = trail.puffs[trail.index];
                trail.index = (trail.index + 1) % flakes;
                if (!puff) continue;
                const spread = Math.sin(i * 23 + trail.index);
                puff.at = game.world.time;
                puff.x = p.x + 0.23 * side * Math.cos(angle);
                puff.z = p.z - 0.23 * side * Math.sin(angle);
                puff.dx = Math.cos(angle) * spread * 0.44 - Math.sin(angle) * 0.65;
                puff.dz = -Math.sin(angle) * spread * 0.44 - Math.cos(angle) * 0.65;
            }
        }
        return () => {
            step();
            reel();
        };
    }, [game, p]);

    useFrame(() => {
        if (!mesh.current || !ring.current) return;
        const x = lerp(p.prevX, p.x, clock.alpha),
            z = lerp(p.prevZ, p.z, clock.alpha);
        ring.current.position.set(x, 0.106, z);
        const now = game.world.time + (clock.alpha - 1) * STEP_SECONDS;
        ring.current.scale.setScalar(1 + 0.036 * Math.sin(now * 4));
        const { dummy, puffs } = pool.current;
        let n = 0;
        for (let i = 0; i < puffs.length; i++) {
            const puff = puffs[i];
            if (!puff) continue;
            const t = (now - puff.at) / 0.29;
            // Sample the actual route, even if the player slides along a wall.
            if (t < 0) {
                puff.x = x;
                puff.z = z;
                continue;
            }
            if (t >= 1) continue;
            const size = (1 - t * t) * 0.105;
            dummy.position.set(
                puff.x + puff.dx * t,
                0.16 + 4 * t * (1 - t) * 0.22,
                puff.z + puff.dz * t,
            );
            dummy.rotation.set(i, t * 4, i);
            dummy.scale.setScalar(size);
            dummy.updateMatrix();
            mesh.current.setMatrixAt(n, dummy.matrix);
            mesh.current.setColorAt(n++, i % 3 === 0 ? ice : powder);
        }
        showInstances(mesh.current, n);
        if (n && mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
    });
    return (
        <>
            <group ref={ring} rotation-x={-Math.PI / 2}>
                <mesh renderOrder={17}>
                    <ringGeometry args={[0.715, 0.82, 48]} />
                    <meshBasicMaterial
                        color="#0272d6"
                        toneMapped={false}
                        transparent
                        opacity={0.9}
                        depthWrite={false}
                    />
                </mesh>
                <mesh renderOrder={18}>
                    <ringGeometry args={[0.63, 0.75, 48]} />
                    <meshBasicMaterial toneMapped={false} transparent depthWrite={false} />
                </mesh>
            </group>
            <instancedMesh ref={mesh} args={[undefined, undefined, flakes]} frustumCulled={false}>
                <icosahedronGeometry args={[1, 0]} />
                <meshBasicMaterial toneMapped={false} />
            </instancedMesh>
        </>
    );
}
