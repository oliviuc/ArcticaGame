"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import {
    AdditiveBlending,
    MeshBasicMaterial,
    MeshStandardMaterial,
    type Group,
    type Mesh,
} from "three";
import type { MarketLevel } from "@/game/content/buildings";
import { createGlowTexture, LANTERN_GLOW_STOPS } from "@/game/core/render/lighting/glowTexture";
import { leaveScale, popScale } from "@/game/core/render/motion/popIn";
import { applySquash } from "@/game/core/render/motion/squash";
import { SeeThroughMeshes } from "@/game/core/render/seeThrough/SeeThroughMeshes";
import type { StockSource } from "@/game/core/render/signs/stockFace";
import type { SeeThroughPart } from "@/game/core/render/seeThrough/seeThrough";
import { createHallGeometry } from "./marketHallGeometry";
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
    return {
        geometry,
        materials,
        base: seeThrough(geometry.base),
        tower: geometry.tower ? seeThrough(geometry.tower) : null,
        sign,
        dispose() {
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

interface MarketHallProps {
    readonly market: MarketLevel;
    readonly sellsLogs: boolean;
    /** Polled every frame: what the shelves hold, shown on the sign's stock board. */
    readonly stock: StockSource;
    /** The market's name, painted on the sign. */
    readonly label: string;
    /** Builds itself piece by piece (it was just upgraded to) instead of standing there already. */
    readonly celebrate: boolean;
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
        if (base.current) applySquash(base.current, popScale(progress(t, HALL_BUILD.base)));
        if (decor.current) applySquash(decor.current, popScale(progress(t, HALL_BUILD.decor)));
        if (sign.current) {
            const p = progress(t, HALL_BUILD.sign);
            sign.current.visible = p > 0;
            sign.current.position.y = (1 - popScale(p)) * HALL_BUILD.sign.drop;
            // It swings on its posts for a couple of seconds after it lands.
            const landed = t - HALL_BUILD.sign.at - HALL_BUILD.sign.seconds * 0.35;
            const swinging = landed > 0 && landed < SIGN_SWING_SECONDS;
            sign.current.rotation.z = swinging
                ? Math.sin(landed * 11) * HALL_BUILD.sign.swing * Math.exp(-3.5 * landed)
                : 0;
        }
        if (tower.current) {
            const p = progress(t, HALL_BUILD.tower);
            tower.current.visible = p > 0;
            tower.current.position.y = (popScale(p) - 1) * HALL_BUILD.tower.rise;
        }
        if (vane.current) {
            const time = state.clock.elapsedTime;
            vane.current.rotation.y = time * VANE.speed + Math.sin(time * 1.3) * VANE.swing;
        }
        if (lights.current) {
            const light = lightLevel(t);
            const { off } = HALL_BUILD.lights;
            lights.current.glow.color.setScalar(light);
            lights.current.halo.opacity = (HALO_OPACITY * (light - off)) / (1 - off);
        }
    });

    const { geometry, materials } = hall;
    const { width, decor: things, sign: board, towerFoot, vaneAt } = geometry;
    return (
        <group position-x={width / 2}>
            <group ref={whole}>
                <group ref={base} visible={!celebrate}>
                    <SeeThroughMeshes parts={hall.base} />
                    <Glow geometry={geometry.base.glow} material={materials.glow} />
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
