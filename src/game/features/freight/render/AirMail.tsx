"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    BoxGeometry,
    CylinderGeometry,
    SphereGeometry,
    type BufferGeometry,
    type Group,
    type Mesh,
} from "three";
import { useStore } from "zustand";
import {
    createBurstEffects,
    disposeBurstEffects,
    placeBurstEffects,
} from "@/game/core/render/effects/celebrationBursts";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";
import { goldBalloon } from "../cup";
import type { SceneProps } from "@/game/state/game";

const cream = "#fff3cb";
const red = "#ff3628";
const honey = "#ffb719";
const iron = "#283656";

/** Sewn gores meeting at an open throat, with the two sides of each seam pinched in. */
function makeBalloon(champion: boolean) {
    const parts: BufferGeometry[] = [];
    const arc = Math.PI / 6;
    for (let n = 0; n < 12; n++) {
        const gore = new SphereGeometry(1.38, 4, 10, n * arc, arc, 0, Math.PI * 0.87);
        const positions = gore.getAttribute("position");
        for (let i = 0; i < positions.count; i++) {
            const bulge = 1 + 0.057 * Math.sin(((i % 5) * Math.PI) / 4);
            const y = positions.getY(i);
            const scale = bulge * (y < 0 ? 1 + y * 0.19 : 1);
            positions.setXYZ(
                i,
                positions.getX(i) * scale,
                y < 0 ? y * 1.47 : y * 1.01,
                positions.getZ(i) * scale,
            );
        }
        gore.computeVertexNormals();
        parts.push(
            placePart(
                gore,
                champion ? (n % 2 ? "#144a96" : "#ffbd19") : n % 2 ? red : cream,
                0,
                3.25,
                0,
            ),
        );
    }
    const band = (y: number, top: number, base: number, h: number, tint: string) =>
        parts.push(placePart(new CylinderGeometry(top, base, h, 12), tint, 0, y, 0));
    band(4.61, 0.28, 0.44, 0.15, honey);
    band(4.72, 0.16, 0.19, 0.1, red);
    band(1.48, 0.59, 0.46, 0.22, honey);
    band(1.34, 0.47, 0.48, 0.09, iron);
    band(1.23, 0.21, 0.18, 0.16, "#ff8420");
    band(0.31, 0.61, 0.51, 0.59, "#b35b23");
    band(0.55, 0.65, 0.65, 0.14, "#ffb237");
    band(0.1, 0.56, 0.55, 0.1, "#69341d");
    for (const sign of [-1, 1]) {
        for (const z of [-0.32, 0.32]) {
            parts.push(
                placePart(
                    new CylinderGeometry(0.036, 0.036, 0.89, 5),
                    iron,
                    sign * 0.338,
                    0.99,
                    z,
                    0,
                    0,
                    sign * 0.11,
                ),
            );
        }
        parts.push(
            placePart(
                new BoxGeometry(0.46, 0.45, 0.48),
                sign === 1 ? "#23b2c6" : "#fd7752",
                sign * 0.219,
                0.68,
                0,
            ),
            placePart(new BoxGeometry(0.085, 0.46, 0.5), cream, sign * 0.219, 0.68, 0),
        );
    }
    return mergeParts(parts);
}

/** A tour earns a working coastal light on the largest western ice floe. */
function makeBeacon() {
    const parts: BufferGeometry[] = [];
    function band(y: number, top: number, bottom: number, h: number, tint: string) {
        parts.push(placePart(new CylinderGeometry(top, bottom, h, 10), tint, 0, y, 0));
    }
    band(0.09, 0.94, 1.07, 0.23, iron);
    for (let i = 0; i < 5; i++)
        band(0.47 + i * 0.55, 0.75 - i * 0.07, 0.82 - i * 0.07, 0.55, i % 2 ? red : cream);
    band(2.99, 0.83, 0.52, 0.24, iron);
    band(3.19, 0.78, 0.79, 0.16, red);
    band(3.57, 0.44, 0.44, 0.62, honey);
    for (let i = 0; i < 6; i++)
        parts.push(
            placePart(
                new CylinderGeometry(0.056, 0.056, 0.7, 5),
                iron,
                0.45 * Math.sin((i * Math.PI) / 3),
                3.56,
                0.45 * Math.cos((i * Math.PI) / 3),
            ),
        );
    band(4, 0.1, 0.76, 0.45, red);
    band(4.35, 0.055, 0.055, 0.42, iron);
    return mergeParts(parts);
}

function Beacon() {
    const tower = useMemo(() => makeBeacon(), []);
    useEffect(() => () => tower.dispose(), [tower]);
    const lens = useRef<Mesh>(null);
    useFrame(({ clock }) => {
        const light = lens.current;
        if (!light) return;
        light.position.set(
            0.46 * Math.sin(clock.elapsedTime * 2),
            3.58,
            0.46 * Math.cos(clock.elapsedTime * 2),
        );
    });
    return (
        <group position={[-24.6, 0, 10.4]}>
            <mesh geometry={tower} castShadow receiveShadow>
                <meshStandardMaterial vertexColors />
            </mesh>
            <mesh ref={lens}>
                <sphereGeometry args={[0.19, 7, 5]} />
                <meshBasicMaterial color="#fffbd0" />
            </mesh>
        </group>
    );
}

/** The balloon bobs at the quay between trips. A launch is staged beside the
 * player, then the balloon sails past the camera and returns to its mooring. */
export function AirMail({ game }: SceneProps) {
    const home = useStore(game.store, (s) => s.terrain.level);
    const beacon = useStore(game.store, (s) => s.freight.tours > 0);
    const balloon = useRef<Mesh>(null);
    const fireworks = useRef<Group>(null);
    const pose = useRef({ at: -100, x: 0, z: 0 });
    const gold = useStore(game.store, goldBalloon);
    const body = useMemo(() => makeBalloon(gold), [gold]);
    const fx = useMemo(
        () =>
            createBurstEffects([
                {
                    time: 0,
                    x: 0,
                    z: 0,
                    height: 0.65,
                    confetti: 42,
                    puffs: 10,
                    puffRadius: [0.3, 1.7],
                    power: 1.2,
                },
            ]),
        [],
    );
    useEffect(() => () => body.dispose(), [body]);
    useEffect(() => () => disposeBurstEffects(fx), [fx]);
    useEffect(
        () =>
            game.events.on("dispatched", () => {
                const { x, z } = game.world.player;
                pose.current = { at: game.world.time, x: x + 2.1, z: z + 1.8 };
            }),
        [game],
    );
    useFrame(({ clock }) => {
        const ship = balloon.current;
        const burst = fireworks.current;
        if (!ship || !burst) return;
        const t = clock.elapsedTime;
        const { at, x, z } = pose.current;
        const age = game.world.time - at;
        burst.visible = age < 2.85;
        if (burst.visible) {
            burst.position.set(x, 0, z);
            placeBurstEffects(fx, age);
        }
        const launching = age < 3;
        const rise = launching ? Math.max(0, age - 0.35) ** 2 : 0;
        if (launching) ship.position.set(x + rise, 0.2 + rise * 2.5, z - 2 * rise);
        else {
            const mx = home === 1 ? -18.65 : -10.3;
            const mz = home === 1 ? -2.12 : -3.65;
            const player = game.world.player;
            // Clear the line of sight as the player walks behind the mooring.
            const proximity = Math.hypot(mx - player.x, (mz - 1.6 - player.z) * 0.65);
            const lift = Math.min(1, Math.max(0, (4 - proximity) / 2));
            ship.position.set(
                mx,
                0.49 + 0.14 * Math.sin(2.4 * t) + 3 * lift * lift * (3 - 2 * lift),
                mz,
            );
        }
        ship.scale.setScalar(
            launching ? Math.min(1, 0.1 + age * 5) : Math.min(1, (age - 3) * 1.55),
        );
        ship.rotation.set(
            0.035 * Math.sin(t * 1.6),
            t * 0.23,
            -0.055 * Math.cos(t * 1.4) - Math.min(0.25, rise * 0.25),
        );
    });
    return (
        <>
            <mesh ref={balloon} geometry={body} castShadow>
                <meshStandardMaterial vertexColors roughness={0.72} />
            </mesh>
            <group ref={fireworks} visible={false}>
                <primitive object={fx.confettiMesh} />
                <primitive object={fx.puffMesh} />
            </group>
            {beacon && <Beacon />}
        </>
    );
}
