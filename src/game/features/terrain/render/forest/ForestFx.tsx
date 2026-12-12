"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    BoxGeometry,
    Color,
    InstancedBufferAttribute,
    MeshStandardMaterial,
    type InstancedMesh,
} from "three";
import type { MapLevel } from "@/game/content/mapLevels";
import { shakeCamera } from "@/game/core/render/camera/cameraShake";
import { createTransformScratch } from "@/game/core/render/instancing/transformScratch";
import { showInstances } from "@/game/core/render/instancing/instances";
import { SHADOW_MATERIALS } from "@/game/core/render/instancing/shadowMaterials";
import type { Game } from "@/game/state/game";
import { getForestTrees } from "@/game/features/terrain/forestState";
import { FALL, FOREST_TREES, TREE_HEIGHT } from "./forestPieces";
import { nowSeconds } from "./looseTrees";

type Range = readonly [number, number];

/** One kind of particle burst: how many, what colours, and how they fly. */
interface Burst {
    readonly count: number;
    readonly colors: readonly string[];
    readonly size: Range;
    readonly life: Range;
    /** Downward pull (negative floats up) and air drag, per second. */
    readonly gravity: number;
    readonly drag: number;
}

/** Everything the forest throws about, tuned for weight: chips fly, snow drifts, sparkles rise. */
const FX = {
    /** Wood chips off the axe's strike, flying back past the chopper. */
    chips: {
        count: 11,
        colors: ["#f6d7a2", "#e2b273", "#a8653a"],
        size: [0.1, 0.2],
        life: [0.7, 1.1],
        gravity: 13,
        drag: 0.4,
    },
    /** Snow shaken off the branches by each hit, drifting down. */
    shakenSnow: {
        count: 14,
        colors: ["#ffffff", "#e8f2fa"],
        size: [0.13, 0.26],
        life: [1.0, 1.7],
        gravity: 2.2,
        drag: 1.6,
    },
    /** A cloud of snow thrown up all along a tree as it crashes down. */
    landingSnow: {
        count: 34,
        colors: ["#ffffff", "#eef5fb", "#dde9f3"],
        size: [0.2, 0.38],
        life: [0.9, 1.5],
        gravity: 5,
        drag: 1.3,
    },
    /** Bright leaves and sparks rising round a tree that grows back. */
    sparkles: {
        count: 22,
        colors: ["#b8f27c", "#fff3a6", "#ffffff", "#7fdc6a"],
        size: [0.09, 0.17],
        life: [0.9, 1.5],
        gravity: -0.8,
        drag: 1.1,
    },
    /** A ring of snow puffed out along the ground as it springs up. */
    growPuff: {
        count: 14,
        colors: ["#ffffff", "#e8f2fa"],
        size: [0.16, 0.28],
        life: [0.6, 0.9],
        gravity: 3,
        drag: 2.2,
    },
} as const satisfies Record<string, Burst>;

/** The axe meets the trunk this far in front of the chopper, at this height. */
const STRIKE = { reach: 0.8, height: 0.9 } as const;
/** Only trees this close to the player throw anything (off screen otherwise). */
const FX_RANGE = 28;
/** Camera shake (0..1) for the player's own hits and for a tree crashing down beside them. */
const SHAKE = { ownHit: 0.45, nearbyHit: 0.15, landing: 0.75, range: 14 } as const;
const POOL = 360;
/** Falls waiting for their tree to land. */
const LANDING_SLOTS = 4;

interface Particles {
    readonly position: Float32Array;
    readonly velocity: Float32Array;
    readonly color: Float32Array;
    readonly life: Float32Array;
    readonly maxLife: Float32Array;
    readonly size: Float32Array;
    readonly gravity: Float32Array;
    readonly drag: Float32Array;
    readonly spin: Float32Array;
    next: number;
}

interface Landing {
    at: number;
    x: number;
    z: number;
    heading: number;
    size: number;
}

function createParticles(): Particles {
    return {
        position: new Float32Array(POOL * 3),
        velocity: new Float32Array(POOL * 3),
        color: new Float32Array(POOL * 3),
        life: new Float32Array(POOL),
        maxLife: new Float32Array(POOL),
        size: new Float32Array(POOL),
        gravity: new Float32Array(POOL),
        drag: new Float32Array(POOL),
        spin: new Float32Array(POOL),
        next: 0,
    };
}

const between = ([from, to]: Range) => from + (to - from) * Math.random();
const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)] as T;
const scratchColor = new Color();

/** Starts one particle of `burst` at (x, y, z) flying at (vx, vy, vz). */
function emit(
    p: Particles,
    burst: Burst,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
): void {
    const i = p.next;
    p.next = (p.next + 1) % POOL;
    p.position[i * 3] = x;
    p.position[i * 3 + 1] = y;
    p.position[i * 3 + 2] = z;
    p.velocity[i * 3] = vx;
    p.velocity[i * 3 + 1] = vy;
    p.velocity[i * 3 + 2] = vz;
    scratchColor.set(pick(burst.colors)).toArray(p.color, i * 3);
    const life = between(burst.life);
    p.life[i] = life;
    p.maxLife[i] = life;
    p.size[i] = between(burst.size);
    p.gravity[i] = burst.gravity;
    p.drag[i] = burst.drag;
    p.spin[i] = (Math.random() - 0.5) * 24;
}

/** An axe hit: chips off the strike (chopper at `fromX/Z`), snow shaken off the branches. */
function emitHit(p: Particles, tx: number, tz: number, size: number, fromX: number, fromZ: number) {
    const dx = tx - fromX;
    const dz = tz - fromZ;
    const length = Math.hypot(dx, dz) || 1;
    const ux = dx / length;
    const uz = dz / length;
    const reach = Math.min(STRIKE.reach, length);
    const sx = fromX + ux * reach;
    const sz = fromZ + uz * reach;
    for (let n = 0; n < FX.chips.count; n++) {
        const side = (Math.random() - 0.5) * 2 * between([1, 3]);
        const back = between([0.6, 2.2]);
        emit(
            p,
            FX.chips,
            sx,
            STRIKE.height,
            sz,
            -uz * side - ux * back,
            between([2.6, 4.8]),
            ux * side - uz * back,
        );
    }
    for (let n = 0; n < FX.shakenSnow.count; n++) {
        const angle = Math.random() * Math.PI * 2;
        const r = between([0.5, 1.3]) * size;
        const out = between([0.3, 1]);
        emit(
            p,
            FX.shakenSnow,
            tx + Math.sin(angle) * r,
            between([1.2, 3.6]) * size,
            tz + Math.cos(angle) * r,
            Math.sin(angle) * out,
            between([-0.6, 0.4]),
            Math.cos(angle) * out,
        );
    }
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

/** A tree lands: snow thrown up all along it. */
function emitLanding(p: Particles, landing: Landing): void {
    const hx = Math.sin(landing.heading);
    const hz = Math.cos(landing.heading);
    const length = TREE_HEIGHT * landing.size * 0.9;
    for (let n = 0; n < FX.landingSnow.count; n++) {
        const along = between([0.15, 1]) * length;
        // Wider where the branches are wide (near the base), narrower towards the tip.
        const across = (Math.random() - 0.5) * 2 * landing.size * (1.3 - along / length);
        const x = landing.x + hx * along - hz * across;
        const z = landing.z + hz * along + hx * across;
        const spread = between([0.5, 2]) * Math.sign(across || 1);
        emit(p, FX.landingSnow, x, 0.25, z, -hz * spread, between([1.6, 3.8]), hx * spread);
    }
    for (let n = 0; n < 6; n++) {
        emit(
            p,
            FX.chips,
            landing.x,
            0.4,
            landing.z,
            (Math.random() - 0.5) * 3,
            between([2, 3.5]),
            (Math.random() - 0.5) * 3,
        );
    }
}

/** A tree grows back: sparkles rising round it and a puff of snow along the ground. */
function emitGrow(p: Particles, tx: number, tz: number, size: number): void {
    for (let n = 0; n < FX.sparkles.count; n++) {
        const angle = Math.random() * Math.PI * 2;
        const r = between([0.3, 1.3]) * size;
        const out = between([0.5, 1.5]);
        emit(
            p,
            FX.sparkles,
            tx + Math.sin(angle) * r,
            between([0.4, 3.4]) * size,
            tz + Math.cos(angle) * r,
            Math.sin(angle) * out,
            between([0.5, 1.6]),
            Math.cos(angle) * out,
        );
    }
    for (let n = 0; n < FX.growPuff.count; n++) {
        const angle = (n / FX.growPuff.count) * Math.PI * 2 + Math.random() * 0.3;
        const out = between([2, 3.2]);
        emit(
            p,
            FX.growPuff,
            tx + Math.sin(angle) * 0.6 * size,
            0.15,
            tz + Math.cos(angle) * 0.6 * size,
            Math.sin(angle) * out,
            between([0.6, 1.2]),
            Math.cos(angle) * out,
        );
    }
}

/**
 * The forest's particles and impacts, one instanced draw call: chips and shaken snow with every
 * axe hit (the player's own hits jolt the camera), a snow cloud and a thump as a tree crashes
 * down, sparkles as one grows back.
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
        const closeness = (x: number, z: number, range: number) => {
            const { x: px, z: pz } = game.world.player;
            return Math.max(0, 1 - Math.hypot(x - px, z - pz) / range);
        };
        const offHit = game.events.on("treeChopHit", ({ tree, fromX, fromZ }) => {
            const t = getForestTrees(game)[tree];
            if (!t || closeness(t.x, t.z, FX_RANGE) <= 0) return;
            emitHit(particles.current, t.x, t.z, t.size, fromX, fromZ);
            const { player } = game.world;
            const own = fromX === player.x && fromZ === player.z;
            shakeCamera(own ? SHAKE.ownHit : SHAKE.nearbyHit * closeness(t.x, t.z, SHAKE.range));
        });
        const offFelled = game.events.on("treeFelled", ({ tree, fromX, fromZ }) => {
            const piece = FOREST_TREES[level][tree];
            const t = getForestTrees(game)[tree];
            if (!piece || !t || closeness(t.x, t.z, FX_RANGE) <= 0) return;
            bookLanding(landings.current, t.x, t.z, t.size, Math.atan2(t.x - fromX, t.z - fromZ));
        });
        const offRegrown = game.events.on("treeRegrown", ({ tree }) => {
            const t = getForestTrees(game)[tree];
            if (t && closeness(t.x, t.z, FX_RANGE) > 0)
                emitGrow(particles.current, t.x, t.z, t.size);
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
        for (let landing = takeDueLanding(landings.current, now); landing;) {
            emitLanding(p, landing);
            const { x, z } = game.world.player;
            const near = Math.max(0, 1 - Math.hypot(landing.x - x, landing.z - z) / SHAKE.range);
            shakeCamera(SHAKE.landing * near);
            landing = takeDueLanding(landings.current, now);
        }
        const dt = Math.min(delta, 0.05);
        let count = 0;
        for (let i = 0; i < POOL; i++) {
            const left = (p.life[i] ?? 0) - dt;
            if (left <= 0) {
                p.life[i] = 0;
                continue;
            }
            p.life[i] = left;
            const keep = Math.max(0, 1 - (p.drag[i] ?? 0) * dt);
            const vx = (p.velocity[i * 3] ?? 0) * keep;
            const vy = ((p.velocity[i * 3 + 1] ?? 0) - (p.gravity[i] ?? 0) * dt) * keep;
            const vz = (p.velocity[i * 3 + 2] ?? 0) * keep;
            let x = (p.position[i * 3] ?? 0) + vx * dt;
            let y = (p.position[i * 3 + 1] ?? 0) + vy * dt;
            let z = (p.position[i * 3 + 2] ?? 0) + vz * dt;
            if (y < 0.04) {
                // Landed: it lies in the snow until it fades.
                y = 0.04;
                p.velocity[i * 3] = p.velocity[i * 3 + 1] = p.velocity[i * 3 + 2] = 0;
                x = p.position[i * 3] ?? x;
                z = p.position[i * 3 + 2] ?? z;
            } else {
                p.velocity[i * 3] = vx;
                p.velocity[i * 3 + 1] = vy;
                p.velocity[i * 3 + 2] = vz;
            }
            p.position[i * 3] = x;
            p.position[i * 3 + 1] = y;
            p.position[i * 3 + 2] = z;
            const age = (p.maxLife[i] ?? 1) - left;
            const turn = (p.spin[i] ?? 0) * age;
            // Pops in, then shrinks away over its last third.
            const fade = Math.min(1, age * 12, (left / (p.maxLife[i] ?? 1)) * 3);
            scratch.position.set(x, y, z);
            scratch.euler.set(turn, turn * 0.7, turn * 0.3);
            scratch.quaternion.setFromEuler(scratch.euler);
            scratch.scale.setScalar((p.size[i] ?? 0) * fade);
            scratch.matrix.compose(scratch.position, scratch.quaternion, scratch.scale);
            m.setMatrixAt(count, scratch.matrix);
            m.instanceColor.setXYZ(
                count,
                p.color[i * 3] ?? 1,
                p.color[i * 3 + 1] ?? 1,
                p.color[i * 3 + 2] ?? 1,
            );
            count++;
        }
        showInstances(m, count);
        if (count > 0) m.instanceColor.needsUpdate = true;
    });

    return (
        <instancedMesh
            ref={(m) => {
                mesh.current = m;
                if (m)
                    m.instanceColor ??= new InstancedBufferAttribute(new Float32Array(POOL * 3), 3);
            }}
            args={[geometry, material, POOL]}
            castShadow
            customDepthMaterial={SHADOW_MATERIALS.tinted}
            frustumCulled={false}
        />
    );
}
