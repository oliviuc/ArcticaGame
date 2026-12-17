import {
    BufferAttribute,
    CircleGeometry,
    Color,
    CylinderGeometry,
    DoubleSide,
    Group,
    InstancedMesh,
    Mesh,
    MeshBasicMaterial,
    Object3D,
    RingGeometry,
    type BufferGeometry,
    type Camera,
    type Material,
} from "three";
import { WORKERS, type WorkerTypeId, type WorkerId } from "@/game/content/workers";
import { getCashBundle } from "@/game/core/render/models/cashVisuals";
import { getLogMesh } from "@/game/core/render/models/logModel";
import { getMeatMesh, getIngotMesh } from "@/game/core/render/models/goodsModels";
import { BALANCE } from "@/game/content/balance";
import type { Point } from "@/game/core/math/vec2";
import { hashNoise } from "@/game/core/random/hashNoise";
import {
    CONFETTI,
    createBurstEffects,
    disposeBurstEffects,
    placeBurstEffects,
} from "@/game/core/render/effects/celebrationBursts";
import { instancedMaterial, showInstances } from "@/game/core/render/instancing/instances";
import { getFishMesh } from "@/game/core/render/models/fishModel";
import { createGlint } from "@/game/core/render/models/glint";
import { DROP } from "./arrivalPose";

/**
 * Everything around a new worker's drop (`arrivalPose.ts`): a golden ring closing on the
 * spot and a beam from the sky; on the touchdown a flash, two shockwaves, snow, confetti and a
 * fountain of goods; then a trail of sparkles as they walk off. Every piece's place is worked
 * out from the seconds since the hire, so it plays the same however the frames fall.
 */
const GOLD = "#ffb81f";
const BEAM = { height: 9, opacity: 0.7 } as const;
const HIRE_EFFECTS = {
    fisherman: { model: getFishMesh, color: "#ffd24a" },
    salesperson: { model: getCashBundle, color: "#a4f568" },
    lumberjack: { model: getLogMesh, color: "#ffba60" },
    hunter: { model: getMeatMesh, color: "#ff8c73" },
    miner: { model: getIngotMesh, color: "#72efff" },
} satisfies Record<
    WorkerTypeId,
    { model: () => { geometry: BufferGeometry; material: Material }; color: string }
>;
const FOUNTAIN = { count: 10, scale: 0.75, gravity: 20, from: 0.6, rest: 0.12 } as const;
/** Glints climbing the beam, bursting out at the touchdown and trailing the walker. */
const RISING = { count: 18, life: 0.4, spread: 0.45, size: 0.3 } as const;
const BURST = { count: 30, life: 0.85, size: 0.55 } as const;
const TRAIL = { count: 16, every: 0.09, life: 0.6, seconds: 1.6, size: 0.3 } as const;
/** Drawn over everything flat on the ground. */
const FX_ORDER = 20;

/** Seconds until the last piece is gone. */
export const ARRIVAL_FX_SECONDS = Math.max(
    BALANCE.hiring.landSeconds + CONFETTI.lifetime,
    BALANCE.hiring.arrivalSeconds + TRAIL.seconds + TRAIL.life,
);

export interface ArrivalFx {
    readonly group: Group;
    /**
     * Places every piece `t` seconds after the hire. `walker` is the worker once they have
     * set off (they leave sparkles behind), else null.
     */
    update(t: number, camera: Camera, walker: Point | null): void;
    dispose(): void;
}

const clamp = (value: number) => Math.min(Math.max(value, 0), 1);
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** A ring or disc flat on the snow, sized and faded by hand (`setGround`). */
function groundShape(geometry: BufferGeometry, color: string, height: number) {
    const mesh = new Mesh(
        geometry,
        new MeshBasicMaterial({ color, transparent: true, depthWrite: false, toneMapped: false }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = height;
    mesh.renderOrder = FX_ORDER;
    return mesh;
}

function setGround(mesh: Mesh<BufferGeometry, MeshBasicMaterial>, size: number, opacity: number) {
    mesh.visible = opacity > 0;
    mesh.scale.setScalar(size);
    mesh.material.opacity = opacity;
}

/** The light from the sky: an open tube, solid at the snow and gone at the top. */
function createBeam(tint: string) {
    const geometry = new CylinderGeometry(0.95, 0.65, BEAM.height, 24, 8, true);
    geometry.translate(0, BEAM.height / 2, 0);
    const position = geometry.getAttribute("position");
    const colors = new Float32Array(position.count * 4);
    const color = new Color(tint);
    for (let i = 0; i < position.count; i++) {
        const fade = (1 - position.getY(i) / BEAM.height) ** 1.4;
        colors.set([color.r, color.g, color.b, fade], i * 4);
    }
    geometry.setAttribute("color", new BufferAttribute(colors, 4));
    const mesh = new Mesh(
        geometry,
        new MeshBasicMaterial({
            vertexColors: true,
            transparent: true,
            depthWrite: false,
            side: DoubleSide,
            forceSinglePass: true,
            toneMapped: false,
        }),
    );
    mesh.renderOrder = FX_ORDER;
    return mesh;
}

/** Goods thrown up on touchdown tumble, bounce and settle into the snow. */
function placeGoods(mesh: InstancedMesh, since: number, pose: Object3D): void {
    let shown = 0;
    for (let i = 0; i < FOUNTAIN.count; i++) {
        const age = since - i * 0.02;
        if (age < 0) continue;
        const angle = ((i + hashNoise(i, 12.9898, 4.1) * 0.6) / FOUNTAIN.count) * Math.PI * 2;
        const up = 6 + hashNoise(i, 78.233, 1.3) * 3;
        const out = 1.5 + hashNoise(i, 39.425, 7.7) * 1.3;
        const rise = Math.sqrt(up * up + 2 * FOUNTAIN.gravity * (FOUNTAIN.from - FOUNTAIN.rest));
        const flight = (up + rise) / FOUNTAIN.gravity;
        const landed = age - flight;
        const size = FOUNTAIN.scale * Math.min(1, age / 0.08) * clamp(1 - (landed - 0.4) / 0.2);
        if (size <= 0) continue;
        const along = Math.min(age / flight, 1) * out;
        const height =
            landed < 0
                ? FOUNTAIN.from + up * age - (FOUNTAIN.gravity * age * age) / 2
                : // Flopping on the snow.
                  FOUNTAIN.rest +
                  0.25 * Math.abs(Math.sin(landed * 14)) * Math.max(0, 1 - landed * 2.5);
        pose.position.set(Math.cos(angle) * along, height, Math.sin(angle) * along);
        const tumble = landed < 0 ? (flight - age) * (9 + i) : 0;
        pose.rotation.set(tumble, -angle, tumble * 0.4);
        pose.scale.setScalar(size);
        pose.updateMatrix();
        mesh.setMatrixAt(shown++, pose.matrix);
    }
    showInstances(mesh, shown);
}

export function createArrivalFx(worker: WorkerId, x: number, z: number): ArrivalFx {
    const { model, color } = HIRE_EFFECTS[WORKERS[worker].type];
    const land = BALANCE.hiring.landSeconds;
    const telegraph = groundShape(new RingGeometry(0.8, 1, 64), GOLD, 0.09);
    const spot = groundShape(new CircleGeometry(1, 40), "#ffe27a", 0.07);
    const shadow = groundShape(new CircleGeometry(1, 32), "#1d2b45", 0.08);
    const flash = groundShape(new CircleGeometry(1, 40), "#fff6cf", 0.1);
    const wave = groundShape(new RingGeometry(0.82, 1, 64), GOLD, 0.11);
    const echo = groundShape(new RingGeometry(0.9, 1, 64), "#ffffff", 0.12);
    const beam = createBeam(color);
    const glintGeometry = createGlint();
    const glints = new InstancedMesh(
        glintGeometry,
        new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
        RISING.count + BURST.count + TRAIL.count,
    );
    glints.name = "Hire glints";
    const { geometry, material } = model();
    const goods = new InstancedMesh(geometry, instancedMaterial(material), FOUNTAIN.count);
    goods.name = `Hire goods: ${worker}`;
    const bursts = createBurstEffects([
        {
            time: land,
            x: 0,
            z: 0,
            height: 1.6,
            confetti: 40,
            puffs: 11,
            // Blown well clear, so the newcomer stays in view.
            puffRadius: [1.3, 3],
            power: 0.7,
        },
    ]);
    for (const mesh of [glints, goods]) mesh.frustumCulled = false;

    const group = new Group();
    group.position.set(x, 0, z);
    const ground = [telegraph, spot, shadow, flash, wave, echo];
    group.add(...ground, beam, glints, goods, bursts.confettiMesh, bursts.puffMesh);

    /** Sparkles left behind the walker: where (local x, z) and when each was dropped. */
    const trail = new Float32Array(TRAIL.count * 3).fill(-1e3);
    let dropped = 0;
    let nextDrop = 0;
    const pose = new Object3D();

    const update: ArrivalFx["update"] = (t, camera, walker) => {
        const since = t - land;
        const aim = clamp(t / land);
        const fall = clamp((t - DROP.appear) / (land - DROP.appear));
        const falling = since < 0;
        setGround(telegraph, 2.8 - 2 * easeOut(aim), falling ? 0.3 + 0.7 * aim : 0);
        setGround(spot, 0.3 + 0.8 * aim, falling ? 0.45 * aim : 0);
        setGround(shadow, 0.2 + 0.5 * fall * fall, falling ? 0.35 * fall : 0);
        const f = since / 0.22;
        setGround(flash, 0.7 + 1.9 * f, f >= 0 && f < 1 ? 0.95 * (1 - f) : 0);
        const w = since / 0.55;
        setGround(wave, 0.7 + 3.2 * easeOut(clamp(w)), w >= 0 && w < 1 ? 1 - w : 0);
        const e = (since - 0.1) / 0.5;
        setGround(echo, 0.5 + 2.4 * easeOut(clamp(e)), e >= 0 && e < 1 ? 1 - e : 0);

        const rise = clamp(t / 0.18);
        const fade = clamp(since / 0.35);
        beam.visible = fade < 1;
        beam.material.opacity = BEAM.opacity * rise * (1 - fade);
        const width = (0.3 + 0.7 * easeOut(rise)) * (1 - 0.75 * fade);
        beam.scale.set(width, 1, width);

        let shown = 0;
        const put = (px: number, py: number, pz: number, size: number, spin: number) => {
            pose.position.set(px, py, pz);
            pose.quaternion.copy(camera.quaternion);
            pose.rotateZ(spin);
            pose.scale.setScalar(size);
            pose.updateMatrix();
            glints.setMatrixAt(shown++, pose.matrix);
        };
        for (let i = 0; i < RISING.count; i++) {
            const p = (t - (i / RISING.count) * RISING.spread) / RISING.life;
            if (p < 0 || p >= 1) continue;
            const angle = i * 2.4 + t * 7;
            const radius = 1.1 - 0.4 * p;
            const size = RISING.size * Math.sin(Math.PI * p);
            put(Math.cos(angle) * radius, 0.2 + p * 2.6, Math.sin(angle) * radius, size, p * 3);
        }
        const b = since / BURST.life;
        for (let i = 0; i < BURST.count && b >= 0 && b < 1; i++) {
            const angle = (i / BURST.count) * Math.PI * 2 + hashNoise(i, 12.9898, 2.2);
            const out = (1.4 + hashNoise(i, 78.233, 5.5) * 2.4) * easeOut(b);
            const up = 1.5 + hashNoise(i, 39.425, 9.1) * 5;
            const height = Math.max(0.15, 0.7 + up * since - 4 * since * since);
            const size = BURST.size * (1 - b) * (0.6 + 0.4 * hashNoise(i, 4.7, 8.8));
            put(Math.cos(angle) * out, height, Math.sin(angle) * out, size, since * 6 + i);
        }
        if (walker && t < BALANCE.hiring.arrivalSeconds + TRAIL.seconds && t >= nextDrop) {
            const i = (dropped++ % TRAIL.count) * 3;
            trail[i] = walker.x - x + (hashNoise(dropped, 3.3, 1.1) - 0.5) * 0.5;
            trail[i + 1] = walker.z - z + (hashNoise(dropped, 7.7, 2.9) - 0.5) * 0.5;
            trail[i + 2] = t;
            nextDrop = t + TRAIL.every;
        }
        for (let i = 0; i < TRAIL.count; i++) {
            const p = (t - (trail[i * 3 + 2] ?? 0)) / TRAIL.life;
            if (p < 0 || p >= 1) continue;
            const size = TRAIL.size * Math.sin(Math.PI * p);
            put(trail[i * 3] ?? 0, 0.35 + p * 0.8, trail[i * 3 + 1] ?? 0, size, p * 4);
        }
        showInstances(glints, shown);

        placeGoods(goods, since, pose);
        placeBurstEffects(bursts, t);
    };

    const dispose = () => {
        for (const mesh of [...ground, beam]) {
            mesh.geometry.dispose();
            mesh.material.dispose();
        }
        glintGeometry.dispose();
        glints.material.dispose();
        glints.dispose();
        // The goods use the game's shared geometry and materials.
        goods.dispose();
        disposeBurstEffects(bursts);
    };

    return { group, update, dispose };
}
