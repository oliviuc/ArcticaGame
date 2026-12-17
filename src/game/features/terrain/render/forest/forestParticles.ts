import { Color, type InstancedMesh } from "three";
import type { TransformScratch } from "@/game/core/render/instancing/transformScratch";
import { TREE_HEIGHT } from "./forestPieces";

type Range = readonly [number, number];

/** A particle's proportions: a cube of snow, a slab of wood, a flat banknote. */
const SHAPES = [
    [1, 1, 1],
    [1.7, 0.42, 1],
    [1.9, 0.14, 1],
] as const;
const CUBE = 0;
const SLAB = 1;
const BILL = 2;

/** One kind of particle burst: how many, what colours, and how they fly. */
interface Burst {
    readonly count: number;
    readonly colors: readonly string[];
    readonly size: Range;
    readonly life: Range;
    /** Downward pull (negative floats up) and air drag, per second. */
    readonly gravity: number;
    readonly drag: number;
    readonly shape: number;
    /** After this share of its life it flies to the player instead of falling (0: never). */
    readonly homing?: number;
}

/**
 * Everything the forest throws about, tuned for weight: chips and bark fly, needles and snow
 * drift, a felled trunk bursts into splinters, a golden pine into sparks and banknotes.
 */
const FX = {
    /** Wood chips off the axe's strike, flying back past the chopper. */
    chips: {
        count: 9,
        colors: ["#f6d7a2", "#e2b273", "#ffe9bd", "#c98a4b"],
        size: [0.11, 0.24],
        life: [0.7, 1.2],
        gravity: 13,
        drag: 0.4,
        shape: SLAB,
    },
    /** Slabs of bark knocked off round the cut. */
    bark: {
        count: 3,
        colors: ["#7a4a26", "#5f3a1e", "#8d5a30"],
        size: [0.16, 0.3],
        life: [0.8, 1.3],
        gravity: 15,
        drag: 0.3,
        shape: SLAB,
    },
    /** Needles and twigs shaken out of the crown. */
    needles: {
        count: 5,
        colors: ["#2f8f5b", "#1f7a4c", "#49a86e"],
        size: [0.07, 0.14],
        life: [0.9, 1.5],
        gravity: 4.5,
        drag: 1.2,
        shape: SLAB,
    },
    /** Snow shaken off the branches by each hit, drifting down. */
    shakenSnow: {
        count: 10,
        colors: ["#ffffff", "#e8f2fa"],
        size: [0.13, 0.28],
        life: [1.0, 1.7],
        gravity: 2.2,
        drag: 1.6,
        shape: CUBE,
    },
    /** The trunk cracks through: big splinters thrown out all round the cut. */
    splinters: {
        count: 11,
        colors: ["#ffe9bd", "#f6d7a2", "#e2b273", "#a8653a"],
        size: [0.16, 0.34],
        life: [0.8, 1.4],
        gravity: 14,
        drag: 0.35,
        shape: SLAB,
    },
    /** A ring of snow kicked out along the ground as the trunk gives way. */
    crackPuff: {
        count: 9,
        colors: ["#ffffff", "#eef5fb"],
        size: [0.18, 0.32],
        life: [0.5, 0.85],
        gravity: 3,
        drag: 2.4,
        shape: CUBE,
    },
    /** A cloud of snow thrown up all along a tree as it crashes down. */
    landingSnow: {
        count: 36,
        colors: ["#ffffff", "#eef5fb", "#dde9f3"],
        size: [0.22, 0.44],
        life: [0.9, 1.6],
        gravity: 5,
        drag: 1.3,
        shape: CUBE,
    },
    /** Bright leaves and sparks rising round a tree that grows back. */
    sparkles: {
        count: 22,
        colors: ["#b8f27c", "#fff3a6", "#ffffff", "#7fdc6a"],
        size: [0.09, 0.17],
        life: [0.9, 1.5],
        gravity: -0.8,
        drag: 1.1,
        shape: CUBE,
    },
    /** A ring of snow puffed out along the ground as it springs up. */
    growPuff: {
        count: 14,
        colors: ["#ffffff", "#e8f2fa"],
        size: [0.16, 0.28],
        life: [0.6, 0.9],
        gravity: 3,
        drag: 2.2,
        shape: CUBE,
    },
    /** A golden pine's star bursts: a fountain of gold sparks. */
    goldSparks: {
        count: 44,
        colors: ["#ffd84a", "#fff3a6", "#ffb414", "#ffffff"],
        size: [0.1, 0.22],
        life: [0.9, 1.7],
        gravity: 3.2,
        drag: 0.9,
        shape: CUBE,
    },
    /** Its jackpot: banknotes thrown high, then flying to the player. */
    bills: {
        count: 16,
        colors: ["#3fc45a", "#2fa84a", "#58d873"],
        size: [0.26, 0.34],
        life: [1.15, 1.6],
        gravity: 7,
        drag: 0.6,
        shape: BILL,
        homing: 0.5,
    },
} as const satisfies Record<string, Burst>;

/** Emit at the trunk's near face even when the player is walking past at full reach. */
const STRIKE = { radius: 0.45, height: 0.95 } as const;
/** Where homing particles go: the player's chest. They are gone once this close. */
const HOME = { height: 1.1, reach: 0.45, pull: 7 } as const;
export const PARTICLE_POOL = 760;

export interface Particles {
    readonly position: Float32Array;
    readonly velocity: Float32Array;
    readonly color: Float32Array;
    readonly life: Float32Array;
    readonly maxLife: Float32Array;
    readonly size: Float32Array;
    readonly gravity: Float32Array;
    readonly drag: Float32Array;
    readonly spin: Float32Array;
    readonly shape: Uint8Array;
    /** Life left below which it flies to the player (0: never). */
    readonly homeBelow: Float32Array;
    next: number;
}

export function createParticles(): Particles {
    return {
        position: new Float32Array(PARTICLE_POOL * 3),
        velocity: new Float32Array(PARTICLE_POOL * 3),
        color: new Float32Array(PARTICLE_POOL * 3),
        life: new Float32Array(PARTICLE_POOL),
        maxLife: new Float32Array(PARTICLE_POOL),
        size: new Float32Array(PARTICLE_POOL),
        gravity: new Float32Array(PARTICLE_POOL),
        drag: new Float32Array(PARTICLE_POOL),
        spin: new Float32Array(PARTICLE_POOL),
        shape: new Uint8Array(PARTICLE_POOL),
        homeBelow: new Float32Array(PARTICLE_POOL),
        next: 0,
    };
}

const between = ([from, to]: Range) => from + (to - from) * Math.random();
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)] as T;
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
    p.next = (p.next + 1) % PARTICLE_POOL;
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
    p.shape[i] = burst.shape;
    p.homeBelow[i] = burst.homing ? life * (1 - burst.homing) : 0;
}

/** Throws `count` of `burst` out in a ring round (x, z) at height `y`. */
function emitRing(
    p: Particles,
    burst: Burst,
    count: number,
    x: number,
    y: number,
    z: number,
    radius: number,
    out: Range,
    up: Range,
): void {
    for (let n = 0; n < count; n++) {
        const angle = (n / count) * Math.PI * 2 + Math.random() * 0.5;
        const speed = between(out);
        emit(
            p,
            burst,
            x + Math.sin(angle) * radius,
            y,
            z + Math.cos(angle) * radius,
            Math.sin(angle) * speed,
            between(up),
            Math.cos(angle) * speed,
        );
    }
}

/**
 * An axe hit: chips and bark off the strike (chopper at `fromX/Z`), needles and snow shaken off
 * the branches. `power` (0..1, the later blows) throws more of everything, harder.
 */
export function emitHit(
    p: Particles,
    tx: number,
    tz: number,
    size: number,
    fromX: number,
    fromZ: number,
    power: number,
): void {
    const dx = tx - fromX;
    const dz = tz - fromZ;
    const length = Math.hypot(dx, dz) || 1;
    const ux = dx / length;
    const uz = dz / length;
    const sx = tx - ux * STRIKE.radius * size;
    const sz = tz - uz * STRIKE.radius * size;
    const force = 1 + power * 0.7;
    const chips = Math.round(FX.chips.count * force);
    for (let n = 0; n < chips + FX.bark.count; n++) {
        // Out to both sides of the cut more than back at the chopper, who stays in view.
        const side = (Math.random() < 0.5 ? -1 : 1) * between([1.4, 4]) * force;
        const back = between([0, 1.3]) * force;
        emit(
            p,
            n < chips ? FX.chips : FX.bark,
            sx,
            STRIKE.height + (Math.random() - 0.5) * 0.3,
            sz,
            -uz * side - ux * back,
            between([2.6, 5.2]) * force,
            ux * side - uz * back,
        );
    }
    const shaken = Math.round(FX.shakenSnow.count * force);
    for (let n = 0; n < shaken + FX.needles.count; n++) {
        const angle = Math.random() * Math.PI * 2;
        const r = between([0.5, 1.3]) * size;
        const out = between([0.3, 1.2]) * force;
        emit(
            p,
            n < shaken ? FX.shakenSnow : FX.needles,
            tx + Math.sin(angle) * r,
            between([1.2, 3.6]) * size,
            tz + Math.cos(angle) * r,
            Math.sin(angle) * out,
            between([-0.6, 0.6]),
            Math.cos(angle) * out,
        );
    }
}

/** The felling blow: the trunk bursts into splinters all round, snow kicked out at its foot. */
export function emitFell(p: Particles, tx: number, tz: number, size: number): void {
    emitRing(p, FX.splinters, FX.splinters.count, tx, STRIKE.height, tz, 0.3, [1.6, 4.6], [3, 6.5]);
    emitRing(p, FX.crackPuff, FX.crackPuff.count, tx, 0.2, tz, 0.5 * size, [2.4, 4], [0.6, 1.4]);
}

/** A tree lands (fallen towards `heading`): snow thrown up all along it. */
export function emitLanding(
    p: Particles,
    lx: number,
    lz: number,
    heading: number,
    size: number,
): void {
    const hx = Math.sin(heading);
    const hz = Math.cos(heading);
    const length = TREE_HEIGHT * size * 0.9;
    for (let n = 0; n < FX.landingSnow.count; n++) {
        const along = between([0.15, 1]) * length;
        // Wider where the branches are wide (near the base), narrower towards the tip.
        const across = (Math.random() - 0.5) * 2 * size * (1.3 - along / length);
        const x = lx + hx * along - hz * across;
        const z = lz + hz * along + hx * across;
        const spread = between([0.6, 2.4]) * Math.sign(across || 1);
        emit(p, FX.landingSnow, x, 0.25, z, -hz * spread, between([1.8, 4.4]), hx * spread);
    }
    for (let n = 0; n < FX.needles.count + 4; n++) {
        const along = between([0.3, 1]) * length;
        emit(
            p,
            n < 4 ? FX.chips : FX.needles,
            lx + hx * along,
            0.4,
            lz + hz * along,
            (Math.random() - 0.5) * 3.4,
            between([2, 3.8]),
            (Math.random() - 0.5) * 3.4,
        );
    }
}

/** A tree grows back: sparkles rising round it and a puff of snow along the ground. */
export function emitGrow(p: Particles, tx: number, tz: number, size: number): void {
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
    emitRing(p, FX.growPuff, FX.growPuff.count, tx, 0.15, tz, 0.6 * size, [2, 3.2], [0.6, 1.2]);
}

/** A golden pine is felled: a fountain of gold sparks, and banknotes that fly to the player. */
export function emitJackpot(p: Particles, tx: number, tz: number, size: number): void {
    const top = TREE_HEIGHT * size * 0.55;
    emitRing(p, FX.goldSparks, FX.goldSparks.count, tx, top, tz, 0.4, [0.8, 4.2], [2.5, 7.5]);
    emitRing(p, FX.bills, FX.bills.count, tx, 1.4, tz, 0.3, [1.2, 3.4], [5, 8.5]);
}

/**
 * Moves every live particle on by `dt` and writes it into `mesh`; homing ones fly to
 * (`homeX`, `homeZ`), the player. Returns how many are drawn.
 */
export function drawParticles(
    p: Particles,
    dt: number,
    mesh: InstancedMesh,
    scratch: TransformScratch,
    homeX: number,
    homeZ: number,
): number {
    const colors = mesh.instanceColor;
    if (!colors) return 0;
    let count = 0;
    for (let i = 0; i < PARTICLE_POOL; i++) {
        let left = (p.life[i] ?? 0) - dt;
        if (left <= 0) {
            p.life[i] = 0;
            continue;
        }
        const maxLife = p.maxLife[i] ?? 1;
        let x = p.position[i * 3] ?? 0;
        let y = p.position[i * 3 + 1] ?? 0;
        let z = p.position[i * 3 + 2] ?? 0;
        if (left < (p.homeBelow[i] ?? 0)) {
            // Drawn in to the player, faster and faster; gone as it reaches them.
            const hx = homeX - x;
            const hy = HOME.height - y;
            const hz = homeZ - z;
            const pull = Math.min(1, dt * HOME.pull * (1 + ((p.homeBelow[i] ?? 0) - left) * 9));
            x += hx * pull;
            y += hy * pull;
            z += hz * pull;
            if (hx * hx + hy * hy + hz * hz < HOME.reach * HOME.reach) left = 0;
        } else {
            const keep = Math.max(0, 1 - (p.drag[i] ?? 0) * dt);
            const vx = (p.velocity[i * 3] ?? 0) * keep;
            const vy = ((p.velocity[i * 3 + 1] ?? 0) - (p.gravity[i] ?? 0) * dt) * keep;
            const vz = (p.velocity[i * 3 + 2] ?? 0) * keep;
            if (y + vy * dt < 0.04) {
                // Landed: it lies in the snow until it fades.
                y = 0.04;
                p.velocity[i * 3] = p.velocity[i * 3 + 1] = p.velocity[i * 3 + 2] = 0;
            } else {
                x += vx * dt;
                y += vy * dt;
                z += vz * dt;
                p.velocity[i * 3] = vx;
                p.velocity[i * 3 + 1] = vy;
                p.velocity[i * 3 + 2] = vz;
            }
        }
        p.life[i] = left;
        if (left <= 0) continue;
        p.position[i * 3] = x;
        p.position[i * 3 + 1] = y;
        p.position[i * 3 + 2] = z;
        const age = maxLife - left;
        const turn = (p.spin[i] ?? 0) * age;
        // Pops in, then shrinks away over its last third.
        const fade = Math.min(1, age * 12, (left / maxLife) * 3);
        const shape = SHAPES[p.shape[i] ?? 0] ?? SHAPES[0];
        const size = (p.size[i] ?? 0) * fade;
        scratch.position.set(x, y, z);
        scratch.euler.set(turn, turn * 0.7, turn * 0.3);
        scratch.quaternion.setFromEuler(scratch.euler);
        scratch.scale.set(size * shape[0], size * shape[1], size * shape[2]);
        scratch.matrix.compose(scratch.position, scratch.quaternion, scratch.scale);
        mesh.setMatrixAt(count, scratch.matrix);
        colors.setXYZ(count, p.color[i * 3] ?? 1, p.color[i * 3 + 1] ?? 1, p.color[i * 3 + 2] ?? 1);
        count++;
    }
    return count;
}
