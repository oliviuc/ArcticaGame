"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    BoxGeometry,
    InstancedBufferAttribute,
    MeshStandardMaterial,
    type InstancedMesh,
} from "three";
import { BALANCE } from "@/game/content/balance";
import type { MapLevel } from "@/game/content/mapLevels";
import { shakeCamera } from "@/game/core/render/camera/cameraShake";
import { createTransformScratch } from "@/game/core/render/instancing/transformScratch";
import { showInstances } from "@/game/core/render/instancing/instances";
import { SHADOW_MATERIALS } from "@/game/core/render/instancing/shadowMaterials";
import type { Game } from "@/game/state/game";
import { getForestTrees } from "@/game/features/terrain/forestState";
import { FALL, FOREST_TREES } from "./forestPieces";
import {
    createParticles,
    drawParticles,
    emitFell,
    emitGrow,
    emitHit,
    emitJackpot,
    emitLanding,
    PARTICLE_POOL,
    type Particles,
} from "./forestParticles";
import { nowSeconds } from "./looseTrees";

/** Only trees this close to the player throw anything (off screen otherwise). */
const FX_RANGE = 28;
/** The camera's bump as a nearby tree crashes down (the axe's own blows shake it in gathering). */
const SHAKE = { landing: 0.3, range: 8 } as const;
/** Falls waiting for their tree to land. */
const LANDING_SLOTS = 16;

interface Landing {
    at: number;
    x: number;
    z: number;
    heading: number;
    size: number;
}

/** Remembers a fall, to throw its snow up as it lands; a new fall takes over the oldest. */
function bookLanding(landings: Landing[], x: number, z: number, size: number, heading: number) {
    let slot = landings[0];
    for (const landing of landings) {
        if (landing.at < 0) {
            slot = landing;
            break;
        }
        if (slot && landing.at < slot.at) slot = landing;
    }
    if (!slot) return;
    slot.at = nowSeconds() + FALL.seconds;
    slot.x = x;
    slot.z = z;
    slot.size = size;
    slot.heading = heading;
}

/** A fall whose tree has just landed (taken off the list), or null. */
function takeDueLanding(landings: Landing[], now: number): Landing | null {
    for (const landing of landings) {
        if (landing.at < 0 || now < landing.at) continue;
        landing.at = -1;
        return landing;
    }
    return null;
}

/**
 * The forest's particles, one instanced draw call (`forestParticles.ts`): chips, bark, needles
 * and shaken snow with every axe hit, more with each blow; splinters as the trunk cracks through;
 * a snow cloud and a camera bump as it crashes down; gold sparks and banknotes out of a golden
 * pine; sparkles as a tree grows back.
 */
export function ForestFx({ game, level }: { game: Game; level: MapLevel }) {
    const mesh = useRef<InstancedMesh>(null);
    const particles = useRef<Particles>(createParticles());
    const landings = useRef<Landing[]>(
        Array.from({ length: LANDING_SLOTS }, () => ({ at: -1, x: 0, z: 0, heading: 0, size: 1 })),
    );
    const scratch = useMemo(() => createTransformScratch(), []);
    const { geometry, material } = useMemo(
        () => ({
            geometry: new BoxGeometry(1, 1, 1),
            material: new MeshStandardMaterial({ roughness: 0.85, flatShading: true }),
        }),
        [],
    );
    useEffect(
        () => () => {
            geometry.dispose();
            material.dispose();
        },
        [geometry, material],
    );

    useEffect(() => {
        const isNear = (x: number, z: number) => {
            const { x: px, z: pz } = game.world.player;
            return Math.hypot(x - px, z - pz) < FX_RANGE;
        };
        const offHit = game.events.on("treeChopHit", ({ tree, hit, fromX, fromZ }) => {
            const t = getForestTrees(game)[tree];
            if (!t || !isNear(t.x, t.z)) return;
            const power = hit / BALANCE.forest.chopHits;
            emitHit(particles.current, t.x, t.z, t.size, fromX, fromZ, power);
        });
        const offFelled = game.events.on("treeFelled", ({ tree, golden, fromX, fromZ }) => {
            const piece = FOREST_TREES[level][tree];
            const t = getForestTrees(game)[tree];
            if (!piece || !t || !isNear(t.x, t.z)) return;
            emitHit(particles.current, t.x, t.z, t.size, fromX, fromZ, 1);
            emitFell(particles.current, t.x, t.z, t.size);
            if (golden) emitJackpot(particles.current, t.x, t.z, t.size);
            bookLanding(landings.current, t.x, t.z, t.size, Math.atan2(t.x - fromX, t.z - fromZ));
        });
        const offRegrown = game.events.on("treeRegrown", ({ tree }) => {
            const t = getForestTrees(game)[tree];
            if (t && isNear(t.x, t.z)) emitGrow(particles.current, t.x, t.z, t.size);
        });
        return () => {
            offHit();
            offFelled();
            offRegrown();
        };
    }, [game, level]);

    useFrame((_, delta) => {
        const m = mesh.current;
        if (!m || !m.instanceColor) return;
        const now = nowSeconds();
        const p = particles.current;
        const { x, z } = game.world.player;
        for (let landing = takeDueLanding(landings.current, now); landing;) {
            emitLanding(p, landing.x, landing.z, landing.heading, landing.size);
            const near = Math.max(0, 1 - Math.hypot(landing.x - x, landing.z - z) / SHAKE.range);
            if (near > 0) shakeCamera(SHAKE.landing * near);
            landing = takeDueLanding(landings.current, now);
        }
        const count = drawParticles(p, Math.min(delta, 0.05), m, scratch, x, z);
        showInstances(m, count);
        if (count > 0) m.instanceColor.needsUpdate = true;
    });

    return (
        <instancedMesh
            ref={(m) => {
                mesh.current = m;
                if (m)
                    m.instanceColor ??= new InstancedBufferAttribute(
                        new Float32Array(PARTICLE_POOL * 3),
                        3,
                    );
            }}
            args={[geometry, material, PARTICLE_POOL]}
            castShadow
            customDepthMaterial={SHADOW_MATERIALS.tinted}
            frustumCulled={false}
        />
    );
}
