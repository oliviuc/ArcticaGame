import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    CylinderGeometry,
    IcosahedronGeometry,
    ConeGeometry,
    SphereGeometry,
    PlaneGeometry,
    MeshBasicMaterial,
    type BufferGeometry,
    AdditiveBlending,
    type InstancedMesh,
    Object3D,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";
import { createGlowTexture, LANTERN_GLOW_STOPS } from "@/game/core/render/lighting/glowTexture";
import { hashNoise } from "@/game/core/random/hashNoise";
import { applyReveal } from "./reveal/revealMaterial";
import type { MapLevel } from "@/game/content/mapLevels";
import { MAP_SHAPES } from "../mapShapes";
import { DECOR_BY_LEVEL } from "./sceneryLayout";

const COLORS = ["#ffb51b", "#ff4f3c", "#20efd2", "#fff58f"];

/** Festoon lighting and lanterns. The stakes, cords and bulbs share one unlit mesh. */
function makeLamps(level: MapLevel, leaving: boolean) {
    const parts: BufferGeometry[] = [];
    const halos: BufferGeometry[] = [];
    function light(x: number, y: number, z: number, r: number, color: string) {
        parts.push(placePart(new SphereGeometry(r, 6, 4), color, x, y, z));
        halos.push(new PlaneGeometry(r * 9, r * 9).rotateX(-0.92).translate(x, y + 0.06, z + 0.06));
    }
    for (const lamp of DECOR_BY_LEVEL[level]) {
        if (lamp.id === "lantern") light(lamp.x, 2.06, lamp.z, 0.22, "#ffce47");
    }
    // Lanterns lead out along the three forest paths.
    if (level === 2) {
        for (const gate of MAP_SHAPES[level].gates) {
            if (gate.side === "south") continue;
            for (const side of [-1, 1]) {
                const x = gate.x + side * 3.13 * gate.alongX;
                const z = gate.z + side * 3.13 * gate.alongZ;
                for (let n = 0; n < 3; n++) {
                    const d = 3.8 + n * 3.6;
                    const px = x + gate.outX * d;
                    const pz = z + gate.outZ * d;
                    parts.push(
                        placePart(
                            new CylinderGeometry(0.08, 0.12, 1.18, 6),
                            "#8e4b3b",
                            px,
                            0.59,
                            pz,
                        ),
                        placePart(
                            new CylinderGeometry(0.21, 0.19, 0.09, 8),
                            "#562e37",
                            px,
                            1.05,
                            pz,
                        ),
                        placePart(new ConeGeometry(0.27, 0.24, 8), "#ff4534", px, 1.54, pz),
                        placePart(new ConeGeometry(0.185, 0.17, 8), "#ecfcff", px, 1.62, pz),
                    );
                    light(px, 1.26, pz, 0.203, "#ffcb33");
                }
            }
        }
        // Low clumps of snowberries between trees.
        for (const [i, tree] of MAP_SHAPES[level].trees.entries()) {
            if (i % 3 !== 0) continue;
            const x = tree.x + 1.55 * Math.cos(i * 31);
            const z = tree.z + 1.55 * Math.sin(i * 31);
            parts.push(
                placePart(
                    new IcosahedronGeometry(0.39, 0).scale(1.45, 0.86, 1),
                    "#117775",
                    x,
                    0.16,
                    z,
                ),
                placePart(
                    new IcosahedronGeometry(0.34, 0).scale(1.2, 0.47, 1),
                    "#e4faff",
                    x,
                    0.39,
                    z,
                ),
                placePart(new IcosahedronGeometry(0.1, 0), "#fa3446", x + 0.27, 0.36, z + 0.24),
                placePart(new IcosahedronGeometry(0.08, 0), "#ff7957", x + 0.12, 0.32, z + 0.32),
            );
        }
    }
    const garlands =
        level === 1
            ? [{ anchors: [-22, -13.35, -5.4, -2.1], z: -4 }]
            : [
                  { anchors: [-10, -6.82, -2.92, 0.45], z: -20.95 },
                  { anchors: [-23.6, -16.6, -10.6], z: -17.5 },
                  { anchors: [7.5, 13.6, 19.4], z: -15.5 },
                  { anchors: [-21, -14, -7], z: -6.3 },
              ];
    for (const { anchors, z } of garlands) {
        for (let i = 0; i < anchors.length; i++) {
            const x = anchors[i];
            if (x === undefined) continue;
            parts.push(
                placePart(new CylinderGeometry(0.075, 0.115, 3.85, 8), "#653b36", x, 1.925, z),
            );
            light(x, 3.9, z, 0.165, "#ffdb51");
            const next = anchors[i + 1];
            if (next === undefined) continue;
            const count = Math.round((next - x) / 0.74);
            const dx = (next - x) / count;
            let y = 3.78;
            for (let k = 1; k <= count; k++) {
                const nextY = 3.78 - 0.92 * Math.sin((Math.PI * k) / count);
                const dy = nextY - y;
                parts.push(
                    placePart(
                        new CylinderGeometry(0.024, 0.024, Math.hypot(dx, dy) + 0.015, 5),
                        "#243152",
                        x + (k - 0.5) * dx,
                        y + dy / 2,
                        z,
                        0,
                        0,
                        Math.atan2(-dx, dy),
                    ),
                );
                if (k < count) {
                    parts.push(
                        placePart(
                            new CylinderGeometry(0.052, 0.052, 0.14, 6),
                            "#293450",
                            x + k * dx,
                            nextY - 0.055,
                            z,
                        ),
                    );
                    light(
                        x + k * dx,
                        nextY - 0.19,
                        z,
                        0.134,
                        COLORS[(k + i) % COLORS.length] ?? "#fff",
                    );
                }
                y = nextY;
            }
        }
    }
    const solid = mergeParts(parts);
    const glow = mergeGeometries(halos);
    halos.forEach((part) => part.dispose());
    const map = createGlowTexture(LANTERN_GLOW_STOPS);
    const bulbs = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    const aura = new MeshBasicMaterial({
        map,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
    });
    applyReveal(bulbs, leaving);
    applyReveal(aura, leaving);
    return {
        solid,
        glow,
        bulbs,
        aura,
        twinkle(time: number) {
            aura.opacity = (level === 2 ? 0.34 : 0.52) + 0.095 * Math.sin(3 * time);
        },
        dispose() {
            solid.dispose();
            glow.dispose();
            map.dispose();
            bulbs.dispose();
            aura.dispose();
        },
    };
}

export function WinterLights({ level, leaving }: { level: MapLevel; leaving: boolean }) {
    const lights = useMemo(() => makeLamps(level, leaving), [level, leaving]);
    useEffect(() => () => lights.dispose(), [lights]);
    useFrame(({ clock }) => {
        lights.twinkle(clock.elapsedTime);
    });
    return (
        <>
            <mesh geometry={lights.solid} material={lights.bulbs} />
            <mesh geometry={lights.glow} material={lights.aura} />
        </>
    );
}

// A camera-following volume, with a fresh layer entering at the top as flakes settle.
const volume = 48;
const flakes = Array.from({ length: 390 }, (_, i) => ({
    x: volume * hashNoise(i, 52, 4),
    z: volume * hashNoise(i, 79, 53),
    phase: hashNoise(i, 11, 98),
    speed: 0.09 + 0.1 * hashNoise(i, 38, 24),
}));

function wrap(value: number, focus: number) {
    return value - volume * Math.floor((value - focus) / volume + 0.5);
}

export function Snowfall() {
    const mesh = useRef<InstancedMesh>(null);
    const dummy = useMemo(() => new Object3D(), []);
    useFrame(({ clock, camera }) => {
        if (!mesh.current) return;
        const time = clock.elapsedTime;
        const centerZ = camera.position.z - camera.position.y / Math.tan(-camera.rotation.x);
        dummy.quaternion.copy(camera.quaternion);
        for (let i = 0; i < flakes.length; i++) {
            const flake = flakes[i];
            if (!flake) continue;
            const age = (time * flake.speed + flake.phase) % 1;
            dummy.position.set(
                wrap(flake.x + time * 0.41 + Math.sin(time + flake.z) * 0.39, camera.position.x),
                9 * (1 - age),
                wrap(flake.z + Math.sin(flake.x + time * 0.7) * 0.32, centerZ + 3),
            );
            dummy.scale.setScalar(
                (0.028 + flake.phase ** 3 * 0.065) * Math.min(1, age * 6, (1 - age) * 5),
            );
            dummy.updateMatrix();
            mesh.current.setMatrixAt(i, dummy.matrix);
        }
        mesh.current.instanceMatrix.needsUpdate = true;
    });
    return (
        <instancedMesh
            ref={mesh}
            args={[undefined, undefined, flakes.length]}
            frustumCulled={false}
            renderOrder={22}
        >
            <circleGeometry args={[1, 7]} />
            <meshBasicMaterial transparent opacity={0.85} toneMapped={false} depthWrite={false} />
        </instancedMesh>
    );
}
