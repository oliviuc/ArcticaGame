import {
    Color,
    DoubleSide,
    Euler,
    IcosahedronGeometry,
    InstancedMesh,
    Matrix4,
    MeshBasicMaterial,
    MeshStandardMaterial,
    PlaneGeometry,
    Quaternion,
    Vector3,
} from "three";
import { hashNoise } from "@/game/core/random/hashNoise";

/**
 * Celebration bursts (the map growing, the market upgrading): confetti shot up from a point that
 * flutters down, and puffs of snow blown out along the ground. Every piece's path is worked out
 * from its age, so a burst plays the same however the frames fall.
 */
export const CONFETTI = {
    colors: ["#ff5a5f", "#ffc93c", "#4cd964", "#3aa0ff", "#b36bff", "#ff8fd1"],
    /** Big enough to read while the camera pulls back. */
    size: [0.5, 0.3] as const,
    /** Air drag (per second) and the speed pieces flutter down at, in m/s. */
    drag: 2.2,
    fallSpeed: 1.3,
    lifetime: 2.8,
    /** Last seconds of its life a piece shrinks away over. */
    fade: 0.5,
} as const;

const PUFF = { lifetime: 1, size: 0.75 } as const;

/** One burst: confetti shot up and snow puffs blown out from a point, at a moment. */
export interface Burst {
    readonly time: number;
    readonly x: number;
    readonly z: number;
    readonly height: number;
    readonly confetti: number;
    readonly puffs: number;
    /** Where the puffs start and end, out from the point (m). */
    readonly puffRadius: readonly [number, number];
    readonly power: number;
}

interface Particle {
    readonly burst: Burst;
    /** Start velocity (confetti) or direction out (puffs). */
    readonly vx: number;
    readonly vy: number;
    readonly vz: number;
    readonly spinX: number;
    readonly spinY: number;
    /** 0..2π for confetti (where its sway starts); a size factor for puffs. */
    readonly variety: number;
}

function noise(n: number, seed: number): number {
    return hashNoise(n, 12.9898 + seed, 78.233);
}

function makeConfetti(bursts: readonly Burst[]): Particle[] {
    const particles: Particle[] = [];
    for (const burst of bursts) {
        for (let i = 0; i < burst.confetti; i++) {
            const n = particles.length;
            const angle = noise(n, 1) * Math.PI * 2;
            const out = (2 + noise(n, 2) * 5) * burst.power;
            particles.push({
                burst,
                vx: Math.cos(angle) * out,
                vy: (7 + noise(n, 3) * 6) * burst.power,
                vz: Math.sin(angle) * out,
                spinX: (noise(n, 4) - 0.5) * 16,
                spinY: (noise(n, 5) - 0.5) * 12,
                variety: noise(n, 6) * Math.PI * 2,
            });
        }
    }
    return particles;
}

function makePuffs(bursts: readonly Burst[]): Particle[] {
    const particles: Particle[] = [];
    for (const burst of bursts) {
        for (let i = 0; i < burst.puffs; i++) {
            const n = particles.length;
            const angle = ((i + noise(n, 7) * 0.6) / burst.puffs) * Math.PI * 2;
            particles.push({
                burst,
                vx: Math.cos(angle),
                vy: 0.6 + noise(n, 8) * 0.6,
                vz: Math.sin(angle),
                spinX: 0,
                spinY: 0,
                variety: 0.7 + noise(n, 9) * 0.6,
            });
        }
    }
    return particles;
}

const scratch = {
    matrix: new Matrix4(),
    position: new Vector3(),
    quaternion: new Quaternion(),
    euler: new Euler(),
    scale: new Vector3(),
};

/** Writes one instance, or hides it (zero scale) when `size` is 0. */
function place(mesh: InstancedMesh, i: number, size: number): void {
    const { matrix, position, quaternion, scale } = scratch;
    matrix.compose(position, quaternion, scale.setScalar(Math.max(size, 0)));
    mesh.setMatrixAt(i, matrix);
}

/** Confetti at `age` seconds: shot up, slowed by the air, then fluttering down. */
function placeConfetti(mesh: InstancedMesh, i: number, p: Particle, age: number): void {
    const { position, quaternion, euler } = scratch;
    if (age < 0 || age > CONFETTI.lifetime) return place(mesh, i, 0);
    const { drag, fallSpeed } = CONFETTI;
    const slowed = (1 - Math.exp(-drag * age)) / drag;
    const sway = Math.sin(age * 5 + p.variety) * 0.35 * Math.min(age, 1);
    position.set(
        p.burst.x + p.vx * slowed + sway,
        Math.max(p.burst.height + (p.vy + fallSpeed) * slowed - fallSpeed * age, 0.03),
        p.burst.z + p.vz * slowed,
    );
    quaternion.setFromEuler(euler.set(age * p.spinX + p.variety, age * p.spinY, 0));
    place(mesh, i, Math.min((CONFETTI.lifetime - age) / CONFETTI.fade, 1));
}

/** A snow puff at `age` seconds: blown out along the ground, swelling then shrinking away. */
function placePuff(mesh: InstancedMesh, i: number, p: Particle, age: number): void {
    const { position, quaternion } = scratch;
    const t = age / PUFF.lifetime;
    if (t < 0 || t > 1) return place(mesh, i, 0);
    const [from, to] = p.burst.puffRadius;
    const r = from + (to - from) * (1 - Math.exp(-4 * t));
    position.set(p.burst.x + p.vx * r, 0.2 + p.vy * t, p.burst.z + p.vz * r);
    quaternion.identity();
    place(mesh, i, PUFF.size * p.variety * Math.sqrt(Math.sin(Math.PI * t)));
}

/** A set of bursts' pieces, in two instanced meshes (one draw call each). */
export interface BurstEffects {
    readonly confetti: readonly Particle[];
    readonly puffs: readonly Particle[];
    readonly confettiMesh: InstancedMesh;
    readonly puffMesh: InstancedMesh;
}

/** Builds the pieces of `bursts`; the caller disposes of them (`disposeBurstEffects`). */
export function createBurstEffects(bursts: readonly Burst[]): BurstEffects {
    const confetti = makeConfetti(bursts);
    const puffs = makePuffs(bursts);
    const confettiMesh = new InstancedMesh(
        new PlaneGeometry(...CONFETTI.size),
        new MeshBasicMaterial({ side: DoubleSide }),
        confetti.length,
    );
    const color = new Color();
    confetti.forEach((_, i) =>
        confettiMesh.setColorAt(
            i,
            color.set(CONFETTI.colors[i % CONFETTI.colors.length] ?? "#ffffff"),
        ),
    );
    const puffMesh = new InstancedMesh(
        new IcosahedronGeometry(1, 1),
        new MeshStandardMaterial({ color: "#ffffff", roughness: 1, flatShading: true }),
        puffs.length,
    );
    for (const mesh of [confettiMesh, puffMesh]) mesh.frustumCulled = false;
    return { confetti, puffs, confettiMesh, puffMesh };
}

/** Moves every piece to where it is `elapsed` seconds into the bursts' clock. */
export function placeBurstEffects(fx: BurstEffects, elapsed: number): void {
    for (let i = 0; i < fx.confetti.length; i++) {
        const p = fx.confetti[i];
        if (p) placeConfetti(fx.confettiMesh, i, p, elapsed - p.burst.time);
    }
    fx.confettiMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < fx.puffs.length; i++) {
        const p = fx.puffs[i];
        if (p) placePuff(fx.puffMesh, i, p, elapsed - p.burst.time);
    }
    fx.puffMesh.instanceMatrix.needsUpdate = true;
}

export function disposeBurstEffects(fx: BurstEffects): void {
    for (const mesh of [fx.confettiMesh, fx.puffMesh]) {
        mesh.geometry.dispose();
        if (!Array.isArray(mesh.material)) mesh.material.dispose();
        mesh.dispose();
    }
}
