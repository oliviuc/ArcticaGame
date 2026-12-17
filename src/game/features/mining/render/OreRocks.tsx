"use client";

import { useFrame } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { MeshStandardMaterial, Object3D, type InstancedMesh } from "three";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { WORKER_IDS, WORKERS } from "@/game/content/workers";
import { hitStop } from "@/game/core/loop/hitStop";
import { hashNoise } from "@/game/core/random/hashNoise";
import { shakeCamera } from "@/game/core/render/camera/cameraShake";
import { ImpactFlashes, type SpawnFlash } from "@/game/core/render/effects/ImpactFlashes";
import { showInstances } from "@/game/core/render/instancing/instances";
import { SHADOW_MATERIALS } from "@/game/core/render/instancing/shadowMaterials";
import { createViewCuller } from "@/game/core/render/instancing/viewCulling";
import { RewardTally } from "@/game/core/render/labels/RewardTally";
import { lerp } from "@/game/core/render/motion/interpolate";
import { leaveScale, popScale } from "@/game/core/render/motion/popIn";
import { SwingingTools, type ToolSwing } from "@/game/core/render/tools/SwingingTools";
import {
    getPlayerMiningRock,
    getPlayerPickaxeSwing,
    getRockMetal,
    getRockRegrowProgress,
    getRocks,
    MAX_ROCKS,
} from "@/game/features/mining";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getWorkerEntity } from "@/game/features/staff";
import type { SceneProps } from "@/game/state/game";
import {
    createOreClusterGeometry,
    createOreRockGeometry,
    createPickaxeGeometry,
    ORE_MODEL,
    PICKAXE_MODEL,
} from "./miningModels";

const { hitSeconds } = BALANCE.mining;
const MINERS = WORKER_IDS.filter((id) => WORKERS[id].type === "miner");
/** One cluster of ore shows per metal a rock holds (as many as `metalPerRock`). */
const CLUSTERS = ORE_MODEL.clusters.length;

/**
 * The rocks' first appearance, once the cannery is built: after `delay` each springs up over
 * `seconds`, `ripple` seconds later per metre from the cannery.
 */
const REVEAL = { delay: 0.5, seconds: 0.7, ripple: 0.035 } as const;
const revealDistance = (rock: { x: number; z: number }) =>
    Math.hypot(rock.x - MAP.cannery.center.x, rock.z - MAP.cannery.center.z);

/** How the player's own pickaxe blows feel: the game's hold (seconds) and the camera's knock. */
const IMPACT = { hold: 0.035, shake: 0.09, lastHold: 0.07, lastShake: 0.22 } as const;

/** How a rock answers a hit, and how its ore goes and comes back (seconds). */
const REACTION = {
    shakeSeconds: 0.28,
    shake: 0.07,
    leaveSeconds: 0.26,
    returnSeconds: 0.55,
    /** A mined-out rock's ore sprouts back to this share of its size before it pops in. */
    sprout: 0.4,
    /** A mined cluster flies up this high (in rock radii), spinning, as it shrinks away. */
    leaveLift: 1.3,
    leaveSpin: 9,
} as const;

/** The ore's look: big chunky clusters that breathe and glow, so they call to be mined. */
const ORE_GLOW = {
    size: 2.2,
    breathe: 0.08,
    breatheRate: 3.4,
    glow: 0.4,
    glowPulse: 0.25,
    glowRate: 2.6,
} as const;

/**
 * Rocks are drawn only while within this much (beyond their radius) of the view: they lie all
 * over the forest, so most are off screen. Covers the ore on top and the shadow.
 */
const CULL_MARGIN = 2;

/** A rock's turn about y, the same on every load. */
const yawOf = (rock: number) => hashNoise(rock, 91.7, 3.3) * Math.PI * 2;

/** Where a tool lands on a rock: on its side facing the swinger. */
function strikePoint(
    rock: { x: number; z: number; radius: number },
    fromX: number,
    fromZ: number,
    out: ToolSwing,
): void {
    const dx = fromX - rock.x;
    const dz = fromZ - rock.z;
    const distance = Math.hypot(dx, dz) || 1;
    out.targetX = rock.x + (dx / distance) * rock.radius * 0.75;
    out.targetZ = rock.z + (dz / distance) * rock.radius * 0.75;
    out.targetY = ORE_MODEL.hitY * rock.radius + 0.35;
}

/**
 * The ore rocks (map level 2): boulders that shake at every pickaxe hit and lose one glinting
 * cluster of ore per metal mined, which sprouts back while a mined-out rock regrows and pops in
 * when it is full again. The pickaxes (the player's and the miners'), the sparks of each hit and
 * the player's running "+metal" tally come with them.
 */
export function OreRocks({ game, clock }: SceneProps) {
    const rocksMesh = useRef<InstancedMesh>(null);
    const oreMesh = useRef<InstancedMesh>(null);
    const look = useMemo(
        () => ({
            rock: createOreRockGeometry(),
            ore: createOreClusterGeometry(),
            pickaxe: createPickaxeGeometry(),
            rockMaterial: new MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.95,
                flatShading: true,
            }),
            oreMaterial: new MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.3,
                metalness: 0.35,
                flatShading: true,
                emissive: "#008bf8",
                emissiveIntensity: ORE_GLOW.glow,
            }),
            toolMaterial: new MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.5,
                flatShading: true,
            }),
        }),
        [],
    );
    useEffect(
        () => () => {
            look.rock.dispose();
            look.ore.dispose();
            look.pickaxe.dispose();
            look.rockMaterial.dispose();
            look.oreMaterial.dispose();
            look.toolMaterial.dispose();
        },
        [look],
    );
    const regrownAt = useMemo(() => new Float64Array(MAX_ROCKS).fill(-Infinity), []);
    // The rocks come with the cannery: built during play they burst out of the snow one after
    // another, the quarry's first; in a loaded game they just stand there.
    const revealedAt = useMemo(() => (game.world.time < 1 ? -Infinity : game.world.time), [game]);
    const pose = useMemo(() => new Object3D(), []);
    const view = useMemo(() => createViewCuller(), []);

    useEffect(() => {
        const offRegrow = game.events.on("rockRegrown", ({ rock }) => {
            regrownAt[rock] = game.world.time;
        });
        // The player's own blows land with weight: a short hold and a knock of the camera on
        // each, a bigger one as the last of the ore comes off. Miners' never do.
        const offHit = game.events.on("rockHit", ({ inventory, left }) => {
            if (inventory !== PLAYER_INVENTORY) return;
            hitStop(left === 0 ? IMPACT.lastHold : IMPACT.hold);
            shakeCamera(left === 0 ? IMPACT.lastShake : IMPACT.shake);
        });
        return () => {
            offRegrow();
            offHit();
        };
    }, [game, regrownAt]);

    useFrame(({ camera }) => {
        const rocks = rocksMesh.current;
        const ore = oreMesh.current;
        if (!rocks || !ore) return;
        const defs = getRocks(game);
        const world = game.world.mining;
        const now = game.world.time + clock.alpha * STEP_SECONDS;
        view.update(camera);
        let shownRocks = 0;
        let shownOre = 0;
        for (let i = 0; i < defs.length; i++) {
            const rock = defs[i];
            if (!rock || !view.sees(rock.x, 0, rock.z, rock.radius + CULL_MARGIN)) continue;
            const sinceHit = now - (world.hitAt[i] ?? -Infinity);
            const shaking = sinceHit < REACTION.shakeSeconds;
            const fade = shaking ? 1 - sinceHit / REACTION.shakeSeconds : 0;
            const yaw = yawOf(i);
            const appear = popScale(
                (now - revealedAt - REVEAL.delay - REVEAL.ripple * revealDistance(rock)) /
                    REVEAL.seconds,
            );
            if (appear <= 0) continue;
            // Never hit yet, `sinceHit` is infinite: no jolt (sin(Infinity) is NaN).
            const jolt = shaking ? Math.sin(sinceHit * 70) * REACTION.shake * fade : 0;
            pose.position.set(rock.x + jolt, 0, rock.z - jolt * 0.5);
            pose.rotation.set(0, yaw, 0);
            const squash = 1 - 0.1 * fade * fade;
            pose.scale.set(
                rock.radius * (2 - squash) * appear,
                rock.radius * squash * appear,
                rock.radius * (2 - squash) * appear,
            );
            pose.updateMatrix();
            rocks.setMatrixAt(shownRocks++, pose.matrix);

            // Its ore: a cluster per metal left; the one just mined pops off; a mined-out
            // rock's sprouts back and pops in whole.
            const metal = getRockMetal(game, i);
            const regrow = getRockRegrowProgress(game, i);
            const back = popScale((now - (regrownAt[i] ?? -Infinity)) / REACTION.returnSeconds);
            for (let c = 0; c < CLUSTERS; c++) {
                let size: number;
                let lift = 0;
                let spin = 0;
                if (c < metal) {
                    size = back * appear;
                    size *=
                        1 + ORE_GLOW.breathe * Math.sin(now * ORE_GLOW.breatheRate + c * 2.1 + i);
                } else if (c === metal && sinceHit < REACTION.leaveSeconds) {
                    const t = sinceHit / REACTION.leaveSeconds;
                    size = leaveScale(t);
                    lift = t * REACTION.leaveLift;
                    spin = t * REACTION.leaveSpin;
                } else if (metal === 0 && regrow >= 0) {
                    size = REACTION.sprout * regrow;
                } else {
                    continue;
                }
                if (size <= 0.01) continue;
                const spot = ORE_MODEL.clusters[c];
                if (!spot) continue;
                const angle = spot[0] + yaw;
                const r = rock.radius;
                pose.position.set(
                    rock.x + Math.cos(angle) * r * 0.8,
                    (spot[1] + lift) * r + 0.25,
                    rock.z + Math.sin(angle) * r * 0.8,
                );
                pose.rotation.set(0.4 + spin, -angle + spin, 0.2);
                pose.scale.setScalar(size * Math.max(r, 0.75) * ORE_GLOW.size);
                pose.updateMatrix();
                ore.setMatrixAt(shownOre++, pose.matrix);
            }
        }
        showInstances(rocks, shownRocks);
        showInstances(ore, shownOre);
        // The ore glows, pulsing gently.
        const material = ore.material;
        if (material instanceof MeshStandardMaterial) {
            material.emissiveIntensity =
                ORE_GLOW.glow + ORE_GLOW.glowPulse * Math.sin(now * ORE_GLOW.glowRate);
        }
    });

    const readPickaxe = (index: number, out: ToolSwing) => {
        const alphaSeconds = clock.alpha * STEP_SECONDS;
        let rock = -1;
        if (index === 0) {
            rock = getPlayerMiningRock(game);
            if (rock < 0) return;
            const p = game.world.player;
            out.fromX = lerp(p.prevX, p.x, clock.alpha);
            out.fromZ = lerp(p.prevZ, p.z, clock.alpha);
            out.phase = Math.min(getPlayerPickaxeSwing(game) + alphaSeconds / hitSeconds, 1);
        } else {
            const id = MINERS[index - 1];
            const miner = id && getWorkerEntity(game, id);
            if (!miner || miner.kind !== "miner") return;
            if (miner.phase !== "mining" || miner.rock < 0 || miner.swing <= 0) return;
            rock = miner.rock;
            out.fromX = lerp(miner.prevX, miner.x, clock.alpha);
            out.fromZ = lerp(miner.prevZ, miner.z, clock.alpha);
            out.phase = Math.min((miner.swing + alphaSeconds) / hitSeconds, 1);
        }
        const at = getRocks(game)[rock];
        if (!at) return;
        strikePoint(at, out.fromX, out.fromZ, out);
        out.active = true;
    };

    const flashHits = useCallback(
        (spawn: SpawnFlash) =>
            game.events.on("rockHit", ({ rock, fromX, fromZ, left }) => {
                const at = getRocks(game)[rock];
                if (!at) return;
                const dx = fromX - at.x;
                const dz = fromZ - at.z;
                const distance = Math.hypot(dx, dz) || 1;
                const out = at.radius * 0.95;
                spawn(
                    at.x + (dx / distance) * out,
                    ORE_MODEL.hitY * at.radius + 0.45,
                    at.z + (dz / distance) * out,
                    Math.atan2(dx, dz),
                    left === 0 ? 1.6 : 1,
                );
            }),
        [game],
    );
    const rewardMetal = useCallback(
        (reward: (amount: number) => void) =>
            game.events.on("rockHit", ({ inventory, amount }) => {
                if (inventory === PLAYER_INVENTORY) reward(amount);
            }),
        [game],
    );

    return (
        <>
            <instancedMesh
                name="Ore rocks"
                ref={rocksMesh}
                args={[look.rock, look.rockMaterial, MAX_ROCKS]}
                frustumCulled={false}
                castShadow
                receiveShadow
                customDepthMaterial={SHADOW_MATERIALS.instanced}
            />
            <instancedMesh
                name="Ore"
                ref={oreMesh}
                args={[look.ore, look.oreMaterial, MAX_ROCKS * CLUSTERS]}
                frustumCulled={false}
            />
            <SwingingTools
                name="Pickaxes"
                geometry={look.pickaxe}
                material={look.toolMaterial}
                reach={PICKAXE_MODEL.reach}
                swingers={1 + MINERS.length}
                read={readPickaxe}
                scale={1.3}
            />
            <ImpactFlashes
                game={game}
                clock={clock}
                subscribe={flashHits}
                tipColor="#ff9a1f"
                baseColor="#fff6d0"
            />
            <RewardTally game={game} clock={clock} resource="metal" subscribe={rewardMetal} />
        </>
    );
}
