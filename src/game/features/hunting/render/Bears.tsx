"use client";

import { useFrame } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { Color, MeshStandardMaterial, Object3D, type InstancedMesh } from "three";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { WORKER_IDS, WORKERS } from "@/game/content/workers";
import { hitStop } from "@/game/core/loop/hitStop";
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
import { BearDust } from "./BearDust";
import { BEAR_HEIGHTS, KNOCKOUT, POUNCE } from "./bearMoves";
import { BiteWarnings } from "./BiteWarnings";
import { DodgeTag } from "./DodgeTag";
import {
    CLUB_MODEL,
    createBearGeometry,
    createBearHead,
    createBearLeg,
    createClubGeometry,
} from "./huntingModels";

const { hitSeconds, bearHealth, biteSeconds, bearScale, missSeconds } = BALANCE.hunting;
const HUNTERS = WORKER_IDS.filter((id) => WORKERS[id].type === "hunter");

/** How a hit bear reacts, and how one comes back (seconds, metres, radians). */
const REACTION = {
    flashSeconds: 0.1,
    flash: new Color(2.8, 2.8, 2.8),
    /**
     * A blow lifts it off its paws, flattens it and leaves it reeling for `flinchSeconds` (only
     * a show: it doesn't stop the bear, and one rearing up to pounce just keeps going).
     */
    flinchSeconds: 0.45,
    hopSeconds: 0.34,
    hopHeight: 0.42,
    squash: 0.3,
    reel: 0.2,
    leanBack: 0.3,
    returnSeconds: 0.55,
    /** Body roll and footfalls per metre of travel. */
    bob: 0.024 * bearScale,
    roll: 0.043,
    strideRate: 1.37 / bearScale,
    /** How fast a bear turns to face where it goes (1/s). */
    turnRate: 9,
    /** Rearing up to pounce: back on its hind legs, redder and redder, shaking with it. */
    angry: new Color(1.7, 0.52, 0.42),
    rear: 0.68,
    tremble: 0.035,
    /** Diving out of the pounce nose first, and flattening as it lands. */
    dive: 0.42,
    landSquash: 0.26,
    landSeconds: 0.3,
    /** Winded after a miss: flat on its belly, panting. */
    flop: 0.3,
    pant: 0.05,
    /** The blows that jolt the game: hit stop (s) and camera shake for the player's own. */
    hitStop: 0.055,
    hitShake: 0.34,
    knockStop: 0.09,
    knockShake: 0.55,
    biteStop: 0.07,
    biteShake: 0.66,
    missShake: 0.22,
} as const;
const PLAIN = new Color(1, 1, 1);
const TURN = Math.PI * 2;
/**
 * Bears further than this outside the view are not drawn (nor cast shadows): their trails lie far
 * apart, so most of the bears are off screen. Generous, for shadows reaching into the view and
 * for one sent flying.
 */
const CULL_RADIUS = 5;

/** The shortest way round from angle `from` to angle `to` (radians, -PI..PI). */
function turnBetween(from: number, to: number): number {
    return ((((to - from + Math.PI) % TURN) + TURN) % TURN) - Math.PI;
}

/**
 * Each bear as the renderer sees it: its facing, its gait, where it was last drawn, its last
 * knockout (where, and which way it flew), pounce (where from, and whether it missed) and return.
 */
interface BearFx {
    yaw: number;
    stride: number;
    drawX: number;
    drawZ: number;
    knockAt: number;
    knockX: number;
    knockZ: number;
    knockYaw: number;
    flyX: number;
    flyZ: number;
    pounceAt: number;
    pounceX: number;
    pounceZ: number;
    missAt: number;
    returnAt: number;
}

/**
 * Tips `pose` by `pitch` about a point `up` above and `forward` in front of its origin (its hips
 * when it rears up, its middle when it somersaults), instead of about its paws.
 */
function pitchAbout(pose: Object3D, yaw: number, pitch: number, up: number, forward: number) {
    const sin = Math.sin(pitch);
    const cos = Math.cos(pitch);
    const along = forward * (1 - cos) - up * sin;
    pose.position.x += Math.sin(yaw) * along;
    pose.position.z += Math.cos(yaw) * along;
    pose.position.y += up * (1 - cos) + forward * sin;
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
            drawX: 0,
            drawZ: 0,
            knockAt: -Infinity,
            knockX: 0,
            knockZ: 0,
            knockYaw: 0,
            flyX: 0,
            flyZ: 0,
            pounceAt: -Infinity,
            pounceX: 0,
            pounceZ: 0,
            missAt: -Infinity,
            returnAt: -Infinity,
        })),
    );
    const pose = useMemo(() => new Object3D(), []);
    const tint = useMemo(() => new Color(), []);
    const view = useMemo(() => createViewCuller(), []);
    const at = useMemo(() => ({ x: 0, z: 0 }), []);

    useEffect(() => {
        const offHit = game.events.on("bearHit", ({ inventory }) => {
            if (inventory !== PLAYER_INVENTORY) return;
            hitStop(REACTION.hitStop);
            shakeCamera(REACTION.hitShake);
        });
        const offKnock = game.events.on(
            "bearKnockedOut",
            ({ bear, inventory, x, z, fromX, fromZ }) => {
                const slot = fx.current[bear];
                if (!slot) return;
                const away = Math.hypot(x - fromX, z - fromZ) || 1;
                slot.knockAt = game.world.time;
                slot.knockX = x;
                slot.knockZ = z;
                slot.knockYaw = slot.yaw;
                slot.flyX = (x - fromX) / away;
                slot.flyZ = (z - fromZ) / away;
                if (inventory !== PLAYER_INVENTORY) return;
                hitStop(REACTION.knockStop);
                shakeCamera(REACTION.knockShake);
            },
        );
        const pounce = (bear: number) => {
            const slot = fx.current[bear];
            if (!slot) return;
            slot.pounceAt = game.world.time;
            slot.pounceX = slot.drawX;
            slot.pounceZ = slot.drawZ;
        };
        const offBite = game.events.on("bearBit", ({ bear }) => {
            pounce(bear);
            hitStop(REACTION.biteStop);
            shakeCamera(REACTION.biteShake);
        });
        const offMiss = game.events.on("bearMissed", ({ bear }) => {
            pounce(bear);
            const slot = fx.current[bear];
            if (slot) slot.missAt = game.world.time;
            shakeCamera(REACTION.missShake);
        });
        const offReturn = game.events.on("bearReturned", ({ bear }) => {
            const slot = fx.current[bear];
            if (slot) slot.returnAt = game.world.time;
        });
        return () => {
            offHit();
            offKnock();
            offBite();
            offMiss();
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
            // What the pitch turns about: its paws, its hips (rearing) or its middle (flying).
            let pivotUp = 0;
            let pivotForward = 0;
            // 0..1: reared up on its hind legs, and thrown about (its paws flailing).
            let reared = 0;
            let flail = 0;
            let droop = 0;
            let yaw = slot.yaw;
            let color = PLAIN;
            if (world.health[i] === 0) {
                // Launched away from the blow in a backwards somersault, then a bounce and gone.
                const age = now - slot.knockAt;
                if (age >= KNOCKOUT.seconds) continue;
                const flight = Math.min(1, age / KNOCKOUT.flight);
                const out = 1 - (1 - flight) * (1 - flight);
                pose.position.set(
                    slot.knockX + slot.flyX * KNOCKOUT.distance * out,
                    0,
                    slot.knockZ + slot.flyZ * KNOCKOUT.distance * out,
                );
                yaw = slot.knockYaw;
                pitch = -TURN * KNOCKOUT.turns * out;
                pivotUp = BEAR_HEIGHTS.middle;
                flail = 1;
                if (flight < 1) {
                    lift = 4 * KNOCKOUT.height * flight * (1 - flight);
                    scale = 1 + 0.14 * Math.sin(Math.PI * flight);
                } else {
                    const landed = (age - KNOCKOUT.flight) / (KNOCKOUT.seconds - KNOCKOUT.flight);
                    lift = Math.sin(Math.PI * landed) * KNOCKOUT.bounce * (1 - landed);
                    squashY = 1 - 0.34 * Math.exp(-landed * 5);
                    scale = leaveScale(landed);
                }
                if (age < REACTION.flashSeconds) color = REACTION.flash;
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
                const dazed = sinceHit < REACTION.flinchSeconds && (world.bite[i] ?? 0) === 0;
                const sincePounce = now - slot.pounceAt;
                const pouncing = sincePounce < POUNCE.seconds;
                if (!dazed && !pouncing) {
                    walking = Math.min(1, moved / STEP_SECONDS / 0.75);
                    slot.stride += Math.min(moved / STEP_SECONDS, 4) * dt * REACTION.strideRate;
                    lift = Math.abs(Math.sin(slot.stride * Math.PI)) * REACTION.bob * walking;
                    roll = Math.sin(slot.stride * Math.PI) * REACTION.roll * walking;
                }
                // Rearing up to pounce: up on its hind legs, redder and redder, trembling.
                const windUp = (world.bite[i] ?? 0) / biteSeconds;
                if (windUp > 0) {
                    reared = 1 - (1 - Math.min(1, windUp * 2.2)) ** 3;
                    const fury = windUp * windUp;
                    const pulse = windUp > 0.6 ? 0.5 + 0.5 * Math.sin(now * 38) : 1;
                    color = tint.lerpColors(PLAIN, REACTION.angry, fury * (0.6 + 0.4 * pulse));
                    roll += Math.sin(now * 46) * REACTION.tremble * fury;
                    scale = 1 + 0.08 * fury;
                }
                if (pouncing) {
                    // The leap from where it reared up, nose first, to where it stands now.
                    const leap = sincePounce / POUNCE.seconds;
                    const eased = 1 - (1 - leap) * (1 - leap);
                    pose.position.set(
                        lerp(slot.pounceX, pose.position.x, eased),
                        0,
                        lerp(slot.pounceZ, pose.position.z, eased),
                    );
                    lift += Math.sin(Math.PI * leap) * POUNCE.height;
                    reared = (1 - leap) * (1 - leap);
                    pitch += Math.sin(Math.PI * leap) * REACTION.dive;
                    flail = 1 - leap;
                } else if (sincePounce < POUNCE.seconds + REACTION.landSeconds) {
                    const landed = (sincePounce - POUNCE.seconds) / REACTION.landSeconds;
                    squashY = 1 - REACTION.landSquash * Math.sin(Math.PI * landed) * (1 - landed);
                }
                // Winded after a miss: flat on its belly, panting, slowly getting up.
                const winded =
                    (now - slot.missAt - POUNCE.seconds) / (missSeconds - POUNCE.seconds);
                if (winded > 0 && winded < 1 && !dazed) {
                    const down = Math.min(1, winded * 8) * (1 - winded ** 4);
                    squashY *= 1 - REACTION.flop * down + REACTION.pant * down * Math.sin(now * 17);
                    droop = down;
                }
                if (sinceHit < REACTION.hopSeconds) {
                    const hop = sinceHit / REACTION.hopSeconds;
                    lift += Math.sin(Math.PI * hop) * REACTION.hopHeight;
                    pitch -= REACTION.leanBack * Math.sin(Math.PI * hop);
                    pivotUp = BEAR_HEIGHTS.middle;
                    flail = Math.max(flail, 1 - hop);
                }
                if (dazed) {
                    const wobble = Math.exp(-sinceHit * 7) * Math.cos(sinceHit * 26);
                    squashY = 1 - REACTION.squash * wobble;
                    roll =
                        Math.sin(sinceHit * 21) *
                        REACTION.reel *
                        (1 - sinceHit / REACTION.flinchSeconds);
                    droop = Math.min(1, sinceHit * 6);
                }
                if (sinceHit < REACTION.flashSeconds) color = REACTION.flash;
                const back = now - slot.returnAt;
                if (back < REACTION.returnSeconds) scale *= popScale(back / REACTION.returnSeconds);
                if (reared > 0) {
                    pitch -= REACTION.rear * reared;
                    pivotForward = -BEAR_HEIGHTS.hipsBack;
                }
                slot.drawX = pose.position.x;
                slot.drawZ = pose.position.z;
            }
            if (!view.sees(pose.position.x, 0, pose.position.z, CULL_RADIUS)) continue;
            pose.position.setY(lift);
            if (pitch !== 0) pitchAbout(pose, yaw, pitch, pivotUp, pivotForward);
            pose.rotation.set(pitch, yaw, roll, "YXZ");
            const wide = 1 + (1 - squashY) * 0.6;
            const size = scale * bearScale;
            pose.scale.set(size * wide, size * squashY, size * wide);
            pose.updateMatrix();
            bears.setMatrixAt(count, pose.matrix);
            bears.setColorAt(count, color);
            const phase = slot.stride * Math.PI;
            const sniff = (1 - walking) * (0.5 + 0.5 * Math.sin(now * 1.88 + i));
            joint.position.set(0, 1.04, 0.46);
            joint.rotation.set(
                0.03 +
                    0.25 * sniff * (1 - reared) +
                    0.042 * Math.sin(phase * 2) * walking +
                    0.5 * reared +
                    0.45 * droop,
                0.11 * Math.sin(now * 1.5 + i) * (1 - reared) + roll + 0.2 * droop,
                0,
            );
            joint.scale.setScalar(1 + 0.1 * reared);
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
                // Front paws up and clawing while reared; all four flailing while thrown about.
                const claw = front ? reared * (1.15 + 0.3 * Math.sin(now * 23 + k * 2)) : 0;
                const thrash = flail * 0.7 * Math.sin(now * 31 + k * 1.9);
                joint.rotation.set(
                    -swing * 0.34 - claw + thrash + (front ? -0.9 : 0.9) * droop * 0.5,
                    0.09 * sign,
                    front ? sign * 0.25 * reared : 0,
                );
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
        out.y = BEAR_HEIGHTS.bar;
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
        out.targetY = BEAR_HEIGHTS.hit;
        out.active = true;
    };

    const flashHits = useCallback(
        (spawn: SpawnFlash) => {
            const offHit = game.events.on("bearHit", ({ bear, fromX, fromZ }) => {
                getBearPosition(game, bear, at);
                const angle = Math.atan2(fromX - at.x, fromZ - at.z);
                spawn(at.x, BEAR_HEIGHTS.hit + 0.3, at.z, angle, 2.3);
            });
            const offKnock = game.events.on("bearKnockedOut", ({ x, z }) => {
                spawn(x, BEAR_HEIGHTS.hit + 0.5, z, 0.4, 3.6);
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
            <BiteWarnings game={game} clock={clock} />
            <BearDust game={game} clock={clock} />
            <HealthBars name="BearHealth" count={MAX_BEARS} read={readBar} size={1.5} />
            <SwingingTools
                name="Clubs"
                geometry={look.club}
                material={look.clubMaterial}
                reach={CLUB_MODEL.reach}
                swingers={1 + HUNTERS.length}
                read={readClub}
                scale={2.1}
            />
            <ImpactFlashes
                game={game}
                clock={clock}
                subscribe={flashHits}
                tipColor="#ff4d6a"
                baseColor="#fff1a8"
                seconds={0.26}
            />
            <RewardTally game={game} clock={clock} resource="meat" subscribe={rewardMeat} />
            <DodgeTag game={game} clock={clock} />
        </>
    );
}
