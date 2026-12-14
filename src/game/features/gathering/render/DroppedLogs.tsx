"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Object3D, Vector3, type InstancedMesh } from "three";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { distanceSq } from "@/game/core/math/vec2";
import { instancedMaterial, showInstances } from "@/game/core/render/instancing/instances";
import { SHADOW_MATERIALS } from "@/game/core/render/instancing/shadowMaterials";
import { getLogMesh } from "@/game/core/render/models/logModel";
import { lerp } from "@/game/core/render/motion/interpolate";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getForestTrees, MAX_TREES } from "@/game/features/terrain";
import type { SceneProps } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";
import { createLogGlint, createLogHalo } from "./logEffects";

const { logsPerTree, dropLifetime } = BALANCE.forest;
// A tree cannot grow back until well after its loose logs have expired.
const MAX_LOGS = MAX_TREES * logsPerTree;
const FLIGHT = 0.48;
const BURSTS = 16;
const RAYS = 7;

interface Props extends SceneProps {
    resolveAnchor: (inventory: InventoryId, resource: "log", out: Vector3) => boolean;
}

/** Loose logs spring off stumps, bounce twice, then twinkle until collected. */
export function DroppedLogs({ game, clock, resolveAnchor }: Props) {
    const timber = useRef<InstancedMesh>(null);
    const halos = useRef<InstancedMesh>(null);
    const glints = useRef<InstancedMesh>(null);
    const { geometry, material } = getLogMesh();
    const halo = useMemo(() => createLogHalo(), []);
    const glint = useMemo(() => createLogGlint(), []);
    const pose = useMemo(() => new Object3D(), []);
    const bursts = useRef(
        Array.from({ length: BURSTS }, () => ({ at: -Infinity, position: new Vector3() })),
    );
    useEffect(
        () => () => {
            halo.dispose();
            glint.dispose();
        },
        [halo, glint],
    );

    useEffect(() => {
        let next = 0;
        const claim = (delay: number) => {
            const burst = bursts.current[next];
            next = (next + 1) % BURSTS;
            if (burst) burst.at = game.world.time + delay;
            return burst;
        };
        const pickup = game.events.on("logPickedUp", ({ x, z }) => {
            claim(0)?.position.set(x, 0.3, z);
        });
        const unload = game.events.on("resourceTransferred", ({ from, to, resource }) => {
            if (resource !== "log" || from !== PLAYER_INVENTORY) return;
            const burst = claim(0.3);
            if (burst && !resolveAnchor(to, "log", burst.position)) burst.at = -Infinity;
        });
        return () => {
            pickup();
            unload();
        };
    }, [game, resolveAnchor]);

    useFrame(({ camera }) => {
        const wood = timber.current;
        const lights = halos.current;
        const stars = glints.current;
        if (!wood || !lights || !stars) return;
        const now = game.world.time + clock.alpha * STEP_SECONDS;
        const { player, gathering } = game.world;
        const trees = getForestTrees(game);
        let count = 0;
        let sparkle = 0;
        for (const log of gathering.droppedLogs) {
            const tree = trees[log.tree];
            if (!tree || distanceSq(player.x, player.z, log.x, log.z) > 28 * 28) continue;
            const age = now - log.at;
            const t = Math.min(1, age / FLIGHT);
            const landed = age - FLIGHT;
            const wave = Math.sin(age * 4.8 + log.heading * 5);
            const remaining = dropLifetime - age;
            const fade = Math.min(1, Math.max(0, remaining * 2));
            const blink = remaining < 4 ? 0.88 + 0.12 * Math.cos(remaining * 13) : 1;
            const size = fade * blink;
            const bounce = landed < 0 ? 0 : Math.abs(Math.sin(landed * 14)) * Math.exp(-landed * 7);
            const x = lerp(tree.x, log.x, t);
            const z = lerp(tree.z, log.z, t);
            const y = 1.3 * (1 - t) + 5.4 * t * (1 - t) + bounce * 0.65 + (1 + wave) * 0.046;
            const squash = landed >= 0 ? 0.36 * Math.exp(-landed * 19) : 0;
            pose.position.set(x, y, z);
            pose.rotation.set(
                (1 - t) * Math.PI * 2,
                log.heading + (1 - t) * 2.6,
                bounce * 0.45,
                "YXZ",
            );
            pose.scale.set(size, size * (1 - squash), size * (1 + squash * 0.35));
            pose.updateMatrix();
            wood.setMatrixAt(count, pose.matrix);

            const pulse = size * (1.04 + wave * 0.07 + squash);
            pose.position.set(log.x, 0.065, log.z);
            pose.rotation.set(0, log.heading, 0);
            pose.scale.set(0.64 * pulse, 1, 1.22 * pulse);
            pose.updateMatrix();
            lights.setMatrixAt(count++, pose.matrix);

            const flash = Math.max(0, wave) ** 4;
            if (flash > 0.02 || bounce > 0.05) {
                pose.position.set(
                    x + 0.3 * Math.sin(log.heading),
                    y + 0.62,
                    z + 0.3 * Math.cos(log.heading),
                );
                pose.quaternion.copy(camera.quaternion);
                pose.rotateZ(wave * 0.35);
                pose.scale.setScalar(size * (0.27 * flash + 0.38 * bounce));
                pose.updateMatrix();
                stars.setMatrixAt(sparkle++, pose.matrix);
            }
        }
        // A crown of sparks stays where the log was picked up or landed in the crib.
        for (const burst of bursts.current) {
            const t = (now - burst.at) / 0.38;
            if (t < 0 || t >= 1) continue;
            for (let i = 0; i < RAYS; i++) {
                const angle = (i * Math.PI * 2) / RAYS + burst.at;
                const radius = Math.sqrt(t) * (1 + (i % 2) * 0.4);
                pose.position.set(
                    burst.position.x + Math.sin(angle) * radius,
                    burst.position.y + 0.35 + Math.sin(t * 2.5) * (0.7 + (i % 3) * 0.38),
                    burst.position.z + Math.cos(angle) * radius,
                );
                pose.quaternion.copy(camera.quaternion);
                pose.rotateZ(t * 1.4);
                pose.scale.setScalar(0.34 * (1 - t * t));
                pose.updateMatrix();
                stars.setMatrixAt(sparkle++, pose.matrix);
            }
        }
        showInstances(wood, count);
        showInstances(lights, count);
        showInstances(stars, sparkle);
    });

    return (
        <>
            <instancedMesh
                name="Loose logs"
                ref={timber}
                args={[geometry, instancedMaterial(material), MAX_LOGS]}
                frustumCulled={false}
                castShadow
                customDepthMaterial={SHADOW_MATERIALS.instanced}
            />
            <instancedMesh
                ref={halos}
                args={[halo, undefined, MAX_LOGS]}
                frustumCulled={false}
                renderOrder={5}
            >
                <meshBasicMaterial vertexColors transparent depthWrite={false} toneMapped={false} />
            </instancedMesh>
            <instancedMesh
                ref={glints}
                args={[glint, undefined, MAX_LOGS + BURSTS * RAYS]}
                frustumCulled={false}
            >
                <meshBasicMaterial vertexColors toneMapped={false} />
            </instancedMesh>
        </>
    );
}
