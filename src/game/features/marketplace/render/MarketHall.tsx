"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import {
    AdditiveBlending,
    Color,
    MeshBasicMaterial,
    MeshStandardMaterial,
    Object3D,
    SphereGeometry,
    type Group,
    type InstancedMesh,
    type Mesh,
} from "three";
import type { BoothId, MarketLevel } from "@/game/content/buildings";
import { createGlowTexture, LANTERN_GLOW_STOPS } from "@/game/core/render/lighting/glowTexture";
import { leaveScale, popScale } from "@/game/core/render/motion/popIn";
import { applySquash } from "@/game/core/render/motion/squash";
import { SeeThroughMeshes } from "@/game/core/render/seeThrough/SeeThroughMeshes";
import type { StockSource } from "@/game/core/render/signs/stockFace";
import type { SeeThroughPart } from "@/game/core/render/seeThrough/seeThrough";
import { createBellGeometry, createHallGeometry, type HallGeometry } from "./marketHallGeometry";
import { BULB_RADIUS } from "./marketHallRoof";
import type { HallMeshes } from "./marketHallParts";
import { HALL_STYLES } from "./marketHallStyle";
import { createMarketSign } from "./marketSign";

/**
 * How an upgraded hall builds itself, in seconds from the upgrade: the old hall hops and
 * squashes away, the new one springs up, its sign drops onto the roof and swings, the lamp
 * posts, planters and porch spring up round it, the clock tower shoots up out of the roof, and
 * last every light flickers on. Presentation only: the bigger market already works.
 */
export const HALL_BUILD = {
    leave: 0.35,
    base: { at: 0.2, seconds: 0.75 },
    sign: { at: 0.6, seconds: 0.75, drop: 2.6, swing: 0.16 },
    decor: { at: 0.75, seconds: 0.7 },
    tower: { at: 0.95, seconds: 0.9, rise: 3.8 },
    lights: { at: 1.35, flicker: 0.4, off: 0.2 },
} as const;

/** The stock board's count zooms this much as goods land on the shelves, over `seconds`. */
const STOCK_BUMP = { growth: 0.07, seconds: 0.22 } as const;

/** How long the sign swings after it lands. */
const SIGN_SWING_SECONDS = 2;

/** The lanterns' halos at full strength. */
const HALO_OPACITY = 0.55;

/** How fast the weather vane turns (rad/s), and how much it swings in the wind. */
const VANE = { speed: 0.7, swing: 0.5 } as const;

/**
 * The trade going on, as the hall shows it: told by its owner (`Market`), read every frame.
 * Presentation only.
 */
export interface HallBuzz {
    /** 1 as a sale lands (more for a VIP's), easing back to 0: the whole hall jumps. */
    kick: number;
    /** Seconds since each counter last rang up a sale. */
    readonly rung: Record<BoothId, number>;
    /** Rush hour is on: the lights chase and flash. */
    rush: boolean;
}

/**
 * How the hall lives: it jumps with every sale (stretching up by `jump`, wobbling `wobbles`
 * times as it settles), the sign sways gently all the time and rocks with each sale, the lights
 * breathe, and the counter's bell leaps and rings.
 */
const HALL_LIFE = {
    jump: 0.04,
    wobbles: 2.2,
    slim: 0.4,
    sign: { sway: 0.018, swaySpeed: 1.3, bob: 0.03, rock: 0.07, rockSpeed: 26 },
    glow: { breath: 0.1, speed: 2.1, rushFlash: 0.45, rushSpeed: 9 },
    bell: { seconds: 0.5, hop: 0.42, rock: 0.7, rockSpeed: 34, swell: 0.35 },
} as const;

/**
 * The string lights: every bulb twinkles on its own beat; in rush hour a bright wave chases
 * along them instead, `gap` bulbs between crests.
 */
const BULBS = {
    twinkle: 0.28,
    twinkleSpeed: 2.6,
    chaseSpeed: 14,
    gap: 4,
    chaseDim: 0.3,
    chaseBright: 1.9,
} as const;

/** How far into a timed step `age` is (0 before it starts, 1 once it is done). */
const progress = (age: number, step: { at: number; seconds: number }) =>
    Math.min(Math.max((age - step.at) / step.seconds, 0), 1);

/** The lights' brightness: dim, then a few flickers, then on. */
function lightLevel(age: number): number {
    const { at, flicker, off } = HALL_BUILD.lights;
    if (age < at) return off;
    const t = age - at;
    if (t >= flicker) return 1;
    return Math.sin(t * 70) > -0.2 ? 1 : off;
}

function createHall(market: MarketLevel, sellsLogs: boolean, label: string) {
    const geometry = createHallGeometry(market, sellsLogs);
    const style = HALL_STYLES[market];
    const glowMap = geometry.halos ? createGlowTexture(LANTERN_GLOW_STOPS) : null;
    const materials = {
        wood: new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }),
        gold: new MeshStandardMaterial({
            vertexColors: true,
            metalness: 0.35,
            roughness: 0.3,
            emissive: "#6b4300",
            emissiveIntensity: 0.6,
            flatShading: true,
        }),
        glow: new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
        /** The string lights' bulbs, each lit by its instance colour. */
        bulbs: new MeshBasicMaterial({ toneMapped: false }),
        bells: new MeshStandardMaterial({
            vertexColors: true,
            metalness: 0.4,
            roughness: 0.3,
            emissive: "#6b4300",
            emissiveIntensity: 0.5,
            flatShading: true,
        }),
        halo: new MeshBasicMaterial({
            map: glowMap,
            transparent: true,
            opacity: HALO_OPACITY,
            blending: AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
        }),
    };
    /** A group's wood and gold, drawn see-through when they hide the player. */
    const seeThrough = (meshes: HallMeshes): readonly SeeThroughPart[] => {
        const parts: SeeThroughPart[] = [];
        if (meshes.wood) parts.push({ geometry: meshes.wood, material: materials.wood });
        if (meshes.gold) parts.push({ geometry: meshes.gold, material: materials.gold });
        return parts;
    };
    const { width, height } = geometry.sign;
    const sign = createMarketSign(width, height, label, style.stars, style.gold);
    const bulb = new SphereGeometry(BULB_RADIUS, 6, 4);
    const bell = createBellGeometry();
    return {
        geometry,
        materials,
        bulb,
        bell,
        /** Each bulb's own colour at full brightness. */
        bulbColors: geometry.bulbs.map((lit) => new Color(lit.color)),
        base: seeThrough(geometry.base),
        tower: geometry.tower ? seeThrough(geometry.tower) : null,
        sign,
        dispose() {
            bulb.dispose();
            bell.dispose();
            geometry.dispose();
            for (const material of Object.values(materials)) material.dispose();
            glowMap?.dispose();
            sign.dispose();
        },
    };
}

/** A group's glowing lights, if it has any. */
function Glow({
    geometry,
    material,
}: {
    geometry: Mesh["geometry"] | null;
    material: MeshBasicMaterial;
}) {
    return geometry ? <mesh geometry={geometry} material={material} /> : null;
}

/** Reused while writing the bulbs' and bells' instances. */
const scratch = { pose: new Object3D(), color: new Color() };

/** How bright bulb `i` is now: twinkling on its own beat, or riding rush hour's chase. */
function bulbLight(i: number, time: number, rush: boolean): number {
    if (!rush) return 1 + Math.sin(time * BULBS.twinkleSpeed + i * 2.4) * BULBS.twinkle;
    const along = (((i - time * BULBS.chaseSpeed) % BULBS.gap) + BULBS.gap) % BULBS.gap;
    return along < 1 ? BULBS.chaseBright : BULBS.chaseDim;
}

/** Lights each bulb of the string lights (their places never change). */
function lightBulbs(
    mesh: InstancedMesh,
    colors: readonly Color[],
    time: number,
    level: number,
    rush: boolean,
): void {
    for (let i = 0; i < colors.length; i++) {
        const color = colors[i];
        if (!color) continue;
        const light = level * bulbLight(i, time, rush);
        mesh.setColorAt(i, scratch.color.copy(color).multiplyScalar(light));
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

/** Stands each counter's bell on it; one that just rang leaps, rocks and swells. */
function ringBells(mesh: InstancedMesh, bells: HallGeometry["bells"], buzz: HallBuzz | undefined) {
    const { seconds, hop, rock, rockSpeed, swell } = HALL_LIFE.bell;
    const { pose } = scratch;
    for (let i = 0; i < bells.length; i++) {
        const bell = bells[i];
        if (!bell) continue;
        const age = buzz ? buzz.rung[bell.booth] : Infinity;
        const t = age < seconds ? age / seconds : 1;
        const fade = (1 - t) ** 2;
        pose.position.set(bell.x, bell.y + Math.sin(Math.PI * t) * hop * (1 - t * 0.5), bell.z);
        pose.rotation.set(0, 0, t < 1 ? Math.sin(age * rockSpeed) * rock * fade : 0);
        pose.scale.setScalar(1 + swell * fade);
        pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
}

interface MarketHallProps {
    readonly market: MarketLevel;
    readonly sellsLogs: boolean;
    /** Polled every frame: what the shelves hold, shown on the sign's stock board. */
    readonly stock: StockSource;
    /** The market's name, painted on the sign. */
    readonly label: string;
    /** Builds itself piece by piece (it was just upgraded to) instead of standing there already. */
    readonly celebrate: boolean;
    /** The trade going on, which the hall jumps, rings and flashes to; none for a hall leaving. */
    readonly buzz?: HallBuzz;
    /** Squashes away: the hall an upgrade replaced. `onGone` is called once it has. */
    readonly leaving?: boolean;
    readonly onGone?: () => void;
    /** What stands in the hall, in the market's frame (`marketOrigin`): the goods on its shelves. */
    readonly children?: ReactNode;
}

/**
 * The market hall at one level, laid out from the market's origin (the west wall, the counters'
 * line). Its walls, roof, tower and sign turn see-through around the player behind them.
 */
export function MarketHall({
    market,
    sellsLogs,
    stock,
    label,
    celebrate,
    buzz,
    leaving = false,
    onGone,
    children,
}: MarketHallProps) {
    const hall = useMemo(() => createHall(market, sellsLogs, label), [market, sellsLogs, label]);
    // The lights' materials, dimmed and flickered on every frame while it builds.
    const lights = useRef<{ glow: MeshBasicMaterial; halo: MeshBasicMaterial } | null>(null);
    useEffect(() => {
        lights.current = hall.materials;
        return () => {
            lights.current = null;
            hall.dispose();
        };
    }, [hall]);
    const whole = useRef<Group>(null);
    const base = useRef<Group>(null);
    const sign = useRef<Group>(null);
    const decor = useRef<Group>(null);
    const tower = useRef<Group>(null);
    const vane = useRef<Mesh>(null);
    const bulbs = useRef<InstancedMesh>(null);
    const bells = useRef<InstancedMesh>(null);
    // The bulbs never move: placed once (before the first frame draws them), then only lit.
    useLayoutEffect(() => {
        const mesh = bulbs.current;
        if (!mesh) return;
        hall.geometry.bulbs.forEach((bulb, i) => {
            scratch.pose.position.set(bulb.x, bulb.y, bulb.z);
            scratch.pose.rotation.set(0, 0, 0);
            scratch.pose.scale.setScalar(1);
            scratch.pose.updateMatrix();
            mesh.setMatrixAt(i, scratch.pose.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
        lightBulbs(mesh, hall.bulbColors, 0, 1, false);
    }, [hall]);
    // Seconds since the hall went up (far past its build if it was already standing), and
    // since it started to go.
    const age = useRef(celebrate ? 0 : Infinity);
    const leftFor = useRef(0);
    const gone = useRef(false);
    const stockBump = useRef(0);

    useFrame((state, delta) => {
        const board = hall.sign.stock;
        if (board.update(stock) > 0) stockBump.current = 1;
        if (stockBump.current > 0) {
            stockBump.current = Math.max(0, stockBump.current - delta / STOCK_BUMP.seconds);
            board.zoom(1 + STOCK_BUMP.growth * stockBump.current);
        }
        age.current += delta;
        const t = age.current;
        if (leaving) {
            leftFor.current += delta;
            if (whole.current)
                applySquash(whole.current, leaveScale(leftFor.current / HALL_BUILD.leave));
            if (leftFor.current >= HALL_BUILD.leave && !gone.current) {
                gone.current = true;
                onGone?.();
            }
            return;
        }
        const time = state.clock.elapsedTime;
        const kick = buzz?.kick ?? 0;
        if (base.current) applySquash(base.current, popScale(progress(t, HALL_BUILD.base)));
        if (whole.current) {
            // Every sale makes the whole hall jump, sign, tower and all: taller and slimmer,
            // then a wobble back.
            const { jump, wobbles, slim } = HALL_LIFE;
            const up = jump * kick * Math.cos((1 - Math.min(kick, 1)) * Math.PI * wobbles);
            whole.current.scale.set(1 - up * slim, 1 + up, 1 - up * slim);
        }
        if (decor.current) applySquash(decor.current, popScale(progress(t, HALL_BUILD.decor)));
        if (sign.current) {
            const p = progress(t, HALL_BUILD.sign);
            sign.current.visible = p > 0;
            sign.current.position.y = (1 - popScale(p)) * HALL_BUILD.sign.drop;
            // It swings on its posts for a couple of seconds after it lands.
            const landed = t - HALL_BUILD.sign.at - HALL_BUILD.sign.seconds * 0.35;
            const swinging = landed > 0 && landed < SIGN_SWING_SECONDS;
            // Then it sways gently for good, and rocks with every sale.
            const { sway, swaySpeed, bob, rock, rockSpeed } = HALL_LIFE.sign;
            sign.current.rotation.z =
                (swinging
                    ? Math.sin(landed * 11) * HALL_BUILD.sign.swing * Math.exp(-3.5 * landed)
                    : 0) +
                Math.sin(time * swaySpeed) * sway +
                Math.sin(time * rockSpeed) * rock * kick;
            sign.current.position.y += Math.sin(time * swaySpeed * 1.7) * bob + kick * bob * 2;
        }
        if (tower.current) {
            const p = progress(t, HALL_BUILD.tower);
            tower.current.visible = p > 0;
            tower.current.position.y = (popScale(p) - 1) * HALL_BUILD.tower.rise;
        }
        if (vane.current) {
            vane.current.rotation.y = time * VANE.speed + Math.sin(time * 1.3) * VANE.swing;
        }
        const light = lightLevel(t);
        const rush = buzz?.rush ?? false;
        if (lights.current) {
            const { off } = HALL_BUILD.lights;
            // The lights breathe; in rush hour they flash.
            const { breath, speed, rushFlash, rushSpeed } = HALL_LIFE.glow;
            const life = rush
                ? 1 + rushFlash * Math.abs(Math.sin(time * rushSpeed))
                : 1 - breath * (0.5 + 0.5 * Math.sin(time * speed));
            lights.current.glow.color.setScalar(light * life);
            lights.current.halo.opacity = ((HALO_OPACITY * (light - off)) / (1 - off)) * life;
        }
        if (bulbs.current) lightBulbs(bulbs.current, hall.bulbColors, time, light, rush);
        if (bells.current) ringBells(bells.current, hall.geometry.bells, buzz);
    });

    const { geometry, materials } = hall;
    const { width, decor: things, sign: board, towerFoot, vaneAt } = geometry;
    return (
        <group position-x={width / 2}>
            <group ref={whole}>
                <group ref={base} visible={!celebrate}>
                    <SeeThroughMeshes parts={hall.base} />
                    <Glow geometry={geometry.base.glow} material={materials.glow} />
                    {geometry.bulbs.length > 0 && (
                        <instancedMesh
                            name="Market string lights"
                            ref={bulbs}
                            args={[hall.bulb, materials.bulbs, geometry.bulbs.length]}
                        />
                    )}
                    <instancedMesh
                        name="Market bells"
                        ref={bells}
                        args={[hall.bell, materials.bells, geometry.bells.length]}
                        frustumCulled={false}
                    />
                    <group position-x={-width / 2}>{children}</group>
                </group>
                <group position={[0, board.y, board.z]}>
                    <group ref={sign} visible={!celebrate}>
                        <group rotation-x={-board.tilt}>
                            <SeeThroughMeshes parts={hall.sign.parts} />
                        </group>
                    </group>
                </group>
                <group ref={decor} visible={!celebrate}>
                    {things.wood && (
                        <mesh
                            geometry={things.wood}
                            material={materials.wood}
                            castShadow
                            receiveShadow
                        />
                    )}
                    {things.gold && (
                        <mesh geometry={things.gold} material={materials.gold} castShadow />
                    )}
                    <Glow geometry={things.glow} material={materials.glow} />
                    {geometry.halos && (
                        <mesh geometry={geometry.halos} material={materials.halo} renderOrder={2} />
                    )}
                </group>
                {hall.tower && geometry.tower && (
                    <group position={[...towerFoot]}>
                        <group ref={tower} visible={!celebrate}>
                            <SeeThroughMeshes parts={hall.tower} />
                            <Glow geometry={geometry.tower.glow} material={materials.glow} />
                            {geometry.vane && (
                                <mesh
                                    ref={vane}
                                    geometry={geometry.vane}
                                    material={materials.gold}
                                    position-y={vaneAt[1] - towerFoot[1]}
                                    castShadow
                                />
                            )}
                        </group>
                    </group>
                )}
            </group>
        </group>
    );
}
