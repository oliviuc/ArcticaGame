"use client";

import { useFrame } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { Color, MeshStandardMaterial, Object3D, Vector3, type InstancedMesh } from "three";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { WORKER_IDS, WORKERS } from "@/game/content/workers";
import { shakeCamera } from "@/game/core/render/camera/cameraShake";
import { ImpactFlashes, type SpawnFlash } from "@/game/core/render/effects/ImpactFlashes";
import { showInstances } from "@/game/core/render/instancing/instances";
import { createViewCuller } from "@/game/core/render/instancing/viewCulling";
import { SHADOW_MATERIALS } from "@/game/core/render/instancing/shadowMaterials";
import { RewardTally } from "@/game/core/render/labels/RewardTally";
import { lerp } from "@/game/core/render/motion/interpolate";
import { leaveScale, popScale } from "@/game/core/render/motion/popIn";
import { SwingingTools, type ToolSwing } from "@/game/core/render/tools/SwingingTools";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getWorkerEntity } from "@/game/features/staff";
import type { SceneProps } from "@/game/state/game";
import { HealthBars, type HealthBarRead } from "@/game/core/render/labels/HealthBars";
import {
    getBearPosition,
    getBears,
    getPlayerClubSwing,
    getPlayerHuntTarget,
    MAX_BEARS,
} from "@/game/features/hunting";
import {
    BEAR_MODEL,
    CLUB_MODEL,
    createBearGeometry,
    createBearHead,
    createBearLeg,
    createClubGeometry,
} from "./huntingModels";

const { hitSeconds, dazeSeconds, bearHealth, biteSeconds } = BALANCE.hunting;
const HUNTERS = WORKER_IDS.filter((id) => WORKERS[id].type === "hunter");

/** How a hit bear reacts, and how one goes and comes back (seconds). */
const REACTION = {
    flashSeconds: 0.07,
    flash: new Color(2.6, 2.6, 2.6),
    hopSeconds: 0.26,
    hopHeight: 0.065,
    knockSeconds: 0.5,
    returnSeconds: 0.55,
    /** Body roll and footfalls per metre of travel. */
    bob: 0.024,
    roll: 0.043,
    strideRate: 1.37,
    /** How fast a bear turns to face where it goes (1/s). */
    turnRate: 9,
    /** A bite: lunging forward this far and back over `lungeSeconds`. */
    lunge: 0.55,
    lungeSeconds: 0.32,
    /** Winding up a bite it glows angrier and angrier, and rears up a little. */
    angry: new Color(1.34, 0.79, 0.64),
    rear: 0.12,
} as const;
const PLAIN = new Color(1, 1, 1);
const TURN = Math.PI * 2;
/**
 * Bears further than this outside the view are not drawn (nor cast shadows): their trails lie far
 * apart, so most of the bears are off screen. Generous, for shadows reaching into the view.
 */
const CULL_RADIUS = 3;

/** The shortest way round from angle `from` to angle `to` (radians, -PI..PI). */
function turnBetween(from: number, to: number): number {
    return ((((to - from + Math.PI) % TURN) + TURN) % TURN) - Math.PI;
}

/** Each bear as the renderer sees it: its facing, its gait and its last knockout and return. */
interface BearFx {
    yaw: number;
    stride: number;
    knockAt: number;
    knockX: number;
    knockZ: number;
    knockYaw: number;
    returnAt: number;
}

/** The body, head and four paws share a root transform per animal. Only
 * bears in view are posed and drawn, in three batches including hit tints. */
export function Bears({ game, clock }: SceneProps) {
    const mesh = useRef<InstancedMesh>(null);
    const heads = useRef<InstancedMesh>(null);
    const legs = useRef<InstancedMesh>(null);
    const joint = useMemo(() => new Object3D(), []);
    const look = useMemo(
        () => ({
            bear: createBearGeometry(),
            head: createBearHead(),
            leg: createBearLeg(),
            club: createClubGeometry(),
            material: new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
            clubMaterial: new MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.65,
                flatShading: true,
            }),
        }),
        [],
    );
    useEffect(
        () => () => {
            look.bear.dispose();
            look.head.dispose();
            look.leg.dispose();
            look.club.dispose();
            look.material.dispose();
            look.clubMaterial.dispose();
        },
        [look],
    );
    // Mutated every frame: a ref, not a memo (the React Compiler's rule).
    const fx = useRef<BearFx[]>(
        Array.from({ length: MAX_BEARS }, (): BearFx => ({
            yaw: 0,
            stride: 0,
            knockAt: -Infinity,
            knockX: 0,
            knockZ: 0,
            knockYaw: 0,
            returnAt: -Infinity,
        })),
    );
    const pose = useMemo(() => new Object3D(), []);
    const tint = useMemo(() => new Color(), []);
    const lungeWay = useMemo(() => new Vector3(), []);
    const view = useMemo(() => createViewCuller(), []);
    const at = useMemo(() => ({ x: 0, z: 0 }), []);

    useEffect(() => {
        const offKnock = game.events.on("bearKnockedOut", ({ bear, inventory, x, z }) => {
            const slot = fx.current[bear];
            if (!slot) return;
            slot.knockAt = game.world.time;
            slot.knockX = x;
            slot.knockZ = z;
            slot.knockYaw = slot.yaw;
            if (inventory === PLAYER_INVENTORY) shakeCamera(0.26);
        });
        const offBite = game.events.on("bearBit", () => shakeCamera(0.3));
        const offReturn = game.events.on("bearReturned", ({ bear }) => {
            const slot = fx.current[bear];
            if (slot) slot.returnAt = game.world.time;
        });
        return () => {
            offKnock();
            offBite();
            offReturn();
        };
    }, [game]);

    useFrame(({ camera }, delta) => {
        const bears = mesh.current;
        const head = heads.current,
            leg = legs.current;
        if (!bears || !head || !leg) return;
        const dt = Math.min(delta, 0.1);
        view.update(camera);
        const defs = getBears(game);
        const world = game.world.hunting;
        const now = game.world.time + clock.alpha * STEP_SECONDS;
        let count = 0;
        for (let i = 0; i < defs.length; i++) {
            const slot = fx.current[i];
            if (!defs[i] || !slot) continue;
            let scale = 1;
            let squashY = 1;
            let lift = 0;
            let walking = 0;
            let roll = 0;
            let pitch = 0;
            let yaw = slot.yaw;
            let color = PLAIN;
            if (world.health[i] === 0) {
                // Sink into the snow without spinning.
                const t = (now - slot.knockAt) / REACTION.knockSeconds;
                if (t >= 1) continue;
                pose.position.set(slot.knockX, 0, slot.knockZ);
                yaw = slot.knockYaw;
                roll = t * 0.78;
                lift = -t * 0.18;
                scale = leaveScale(t);
                color = t < 0.15 ? REACTION.flash : PLAIN;
            } else {
                const prevX = world.prevX[i] ?? Number.NaN;
                const x = world.x[i] ?? Number.NaN;
                if (Number.isNaN(x) || Number.isNaN(prevX)) continue;
                const prevZ = world.prevZ[i] ?? 0;
                const z = world.z[i] ?? 0;
                pose.position.set(lerp(prevX, x, clock.alpha), 0, lerp(prevZ, z, clock.alpha));
                const heading = world.heading[i] ?? 0;
                slot.yaw += turnBetween(slot.yaw, heading) * Math.min(1, dt * REACTION.turnRate);
                yaw = slot.yaw;
                const moved = Math.hypot(x - prevX, z - prevZ);

                const sinceHit = now - (world.hitAt[i] ?? -Infinity);
                const dazed = sinceHit < dazeSeconds;
                if (!dazed) {
                    walking = Math.min(1, moved / STEP_SECONDS / 0.75);
                    slot.stride += Math.min(moved / STEP_SECONDS, 3) * dt * REACTION.strideRate;
                    lift = Math.abs(Math.sin(slot.stride * Math.PI)) * REACTION.bob * walking;
                    roll = Math.sin(slot.stride * Math.PI) * REACTION.roll * walking;
                }
                // Winding up a bite: redder and redder, rearing up; then the lunge.
                const windUp = (world.bite[i] ?? 0) / biteSeconds;
                if (windUp > 0) {
                    color = tint.lerpColors(PLAIN, REACTION.angry, windUp * windUp);
                    pitch = -REACTION.rear * windUp * windUp;
                    lift += 0.12 * windUp * windUp;
                }
                const sinceBite = (now - (world.bitAt[i] ?? -Infinity)) / REACTION.lungeSeconds;
                if (sinceBite < 1) {
                    const lunge = Math.sin(Math.PI * sinceBite) * REACTION.lunge;
                    pose.position.addScaledVector(
                        lungeWay.set(Math.sin(yaw), 0, Math.cos(yaw)),
                        lunge,
                    );
                    pitch += Math.sin(Math.PI * sinceBite) * 0.3;
                }
                if (sinceHit < REACTION.hopSeconds) {
                    lift +=
                        Math.sin((Math.PI * sinceHit) / REACTION.hopSeconds) * REACTION.hopHeight;
                }
                if (dazed) {
                    const wobble = Math.exp(-sinceHit * 9) * Math.cos(sinceHit * 30);
                    squashY = 1 - 0.076 * wobble;
                    roll = Math.sin(sinceHit * 22) * 0.07 * (1 - sinceHit / dazeSeconds);
                }
                if (sinceHit < REACTION.flashSeconds) color = REACTION.flash;
                scale = popScale((now - slot.returnAt) / REACTION.returnSeconds);
                if (now - slot.returnAt >= REACTION.returnSeconds) scale = 1;
            }
            if (!view.sees(pose.position.x, 0, pose.position.z, CULL_RADIUS)) continue;
            pose.position.setY(lift);
            pose.rotation.set(pitch, yaw, roll, "YXZ");
            const wide = 1 + (1 - squashY) * 0.6;
            pose.scale.set(scale * wide, scale * squashY, scale * wide);
            pose.updateMatrix();
            bears.setMatrixAt(count, pose.matrix);
            bears.setColorAt(count, color);
            const phase = slot.stride * Math.PI;
            const sniff = (1 - walking) * (0.5 + 0.5 * Math.sin(now * 1.88 + i));
            joint.position.set(0, 1.04, 0.46);
            joint.rotation.set(
                0.03 + 0.25 * sniff + 0.042 * Math.sin(phase * 2) * walking,
                0.11 * Math.sin(now * 1.5 + i) + roll,
                0,
            );
            joint.scale.setScalar(1);
            joint.updateMatrix();
            head.setMatrixAt(count, joint.matrix.premultiply(pose.matrix));
            head.setColorAt(count, color);
            for (let k = 0; k < 4; k++) {
                const front = k < 2;
                const sign = k % 2 === 0 ? 1 : -1;
                // The hind paw leads the front paw on its side by a quarter stride.
                const step = phase + (front ? 0 : Math.PI / 2);
                const swing = Math.sin(step) * sign * walking;
                const up = Math.max(0, Math.cos(step) * sign) * walking;
                joint.position.set(
                    sign * 0.29,
                    0.85 + up * 0.092,
                    (front ? 0.41 : -0.64) + swing * 0.075,
                );
                joint.rotation.set(-swing * 0.34, 0.09 * sign, 0);
                joint.scale.set(front ? 0.94 : 1.09, 1, front ? 0.92 : 1.08);
                joint.updateMatrix();
                leg.setMatrixAt(count * 4 + k, joint.matrix.premultiply(pose.matrix));
                leg.setColorAt(count * 4 + k, color);
            }
            count++;
        }
        if (bears.instanceColor) bears.instanceColor.needsUpdate = true;
        if (head.instanceColor) head.instanceColor.needsUpdate = true;
        if (leg.instanceColor) leg.instanceColor.needsUpdate = true;
        showInstances(head, count);
        showInstances(leg, count * 4);
        showInstances(bears, count);
    });

    /** A health bar over each bear that is hurt or going for the player. */
    const readBar = (index: number, out: HealthBarRead) => {
        const world = game.world.hunting;
        const health = world.health[index] ?? 0;
        if (index >= getBears(game).length || health === 0) return;
        if (health === bearHealth && world.chasing[index] !== 1) return;
        const prevX = world.prevX[index] ?? Number.NaN;
        const x = world.x[index] ?? Number.NaN;
        if (Number.isNaN(prevX) || Number.isNaN(x)) return;
        out.x = lerp(prevX, x, clock.alpha);
        out.z = lerp(world.prevZ[index] ?? 0, world.z[index] ?? 0, clock.alpha);
        out.y = BEAR_MODEL.barY;
        out.share = health / bearHealth;
        out.active = true;
    };

    const readClub = (index: number, out: ToolSwing) => {
        const alphaSeconds = clock.alpha * STEP_SECONDS;
        if (index === 0) {
            const bear = getPlayerHuntTarget(game);
            if (bear < 0) return;
            const p = game.world.player;
            out.fromX = lerp(p.prevX, p.x, clock.alpha);
            out.fromZ = lerp(p.prevZ, p.z, clock.alpha);
            out.phase = Math.min(getPlayerClubSwing(game) + alphaSeconds / hitSeconds, 1);
            aimAt(bear, out);
            return;
        }
        const id = HUNTERS[index - 1];
        const hunter = id && getWorkerEntity(game, id);
        if (!hunter || hunter.kind !== "hunter") return;
        if (hunter.phase !== "hunting" || hunter.bear < 0 || hunter.swing <= 0) return;
        out.fromX = lerp(hunter.prevX, hunter.x, clock.alpha);
        out.fromZ = lerp(hunter.prevZ, hunter.z, clock.alpha);
        out.phase = Math.min((hunter.swing + alphaSeconds) / hitSeconds, 1);
        aimAt(hunter.bear, out);
    };
    const aimAt = (bear: number, out: ToolSwing) => {
        if (game.world.hunting.health[bear] === 0) return;
        getBearPosition(game, bear, at);
        out.targetX = at.x;
        out.targetZ = at.z;
        out.targetY = BEAR_MODEL.hitY;
        out.active = true;
    };

    const flashHits = useCallback(
        (spawn: SpawnFlash) => {
            const offHit = game.events.on("bearHit", ({ bear, fromX, fromZ }) => {
                getBearPosition(game, bear, at);
                spawn(at.x, BEAR_MODEL.hitY + 0.2, at.z, Math.atan2(fromX - at.x, fromZ - at.z), 1);
            });
            const offKnock = game.events.on("bearKnockedOut", ({ x, z }) => {
                spawn(x, BEAR_MODEL.hitY + 0.3, z, 0.4, 1.9);
            });
            return () => {
                offHit();
                offKnock();
            };
        },
        [game, at],
    );
    const rewardMeat = useCallback(
        (reward: (amount: number) => void) =>
            game.events.on("bearKnockedOut", ({ inventory, amount }) => {
                if (inventory === PLAYER_INVENTORY) reward(amount);
            }),
        [game],
    );

    return (
        <>
            <instancedMesh
                name="Bears"
                ref={mesh}
                args={[look.bear, look.material, MAX_BEARS]}
                frustumCulled={false}
                castShadow
                customDepthMaterial={SHADOW_MATERIALS.tinted}
            />
            <instancedMesh
                ref={heads}
                args={[look.head, look.material, MAX_BEARS]}
                frustumCulled={false}
                castShadow
                customDepthMaterial={SHADOW_MATERIALS.tinted}
            />
            <instancedMesh
                ref={legs}
                args={[look.leg, look.material, MAX_BEARS * 4]}
                frustumCulled={false}
                castShadow
                customDepthMaterial={SHADOW_MATERIALS.tinted}
            />
            <HealthBars name="BearHealth" count={MAX_BEARS} read={readBar} />
            <SwingingTools
                name="Clubs"
                geometry={look.club}
                material={look.clubMaterial}
                reach={CLUB_MODEL.reach}
                swingers={1 + HUNTERS.length}
                read={readClub}
                scale={1.5}
            />
            <ImpactFlashes
                game={game}
                clock={clock}
                subscribe={flashHits}
                tipColor="#ff4d6a"
                baseColor="#fff1a8"
            />
            <RewardTally game={game} clock={clock} resource="meat" subscribe={rewardMeat} />
        </>
    );
}
