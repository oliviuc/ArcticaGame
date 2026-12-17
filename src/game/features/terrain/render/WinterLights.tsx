import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    BoxGeometry,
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
import { MAP_LEVELS, type MapLevel } from "@/game/content/mapLevels";
import { MAP_SHAPES } from "../mapShapes";
import { DECOR_BY_LEVEL } from "./sceneryLayout";

import { cottagePoint, COTTAGES } from "@/game/content/neighborhood";
import { FENCE_LAYOUTS } from "./fence/fenceLayout";
const FLAGS = ["#ff5349", "#ffc535", "#10b7b3", "#ff8240"];
const COLORS = ["#fff1b0", "#ffab4b", "#fff5c9", "#ffce62"];

/** Festoon lighting and lanterns. The stakes, cords and bulbs share one unlit mesh. */
function makeLamps(level: MapLevel, leaving: boolean) {
    const parts: BufferGeometry[] = [];
    const halos: BufferGeometry[] = [];
    function light(x: number, y: number, z: number, r: number, color: string) {
        parts.push(placePart(new SphereGeometry(r, 6, 4), color, x, y, z));
        halos.push(
            new PlaneGeometry(r * 11, r * 11).rotateX(-0.92).translate(x, y + 0.06, z + 0.06),
        );
    }
    for (const lamp of DECOR_BY_LEVEL[level]) {
        if (lamp.id === "lantern") light(lamp.x, 2.06, lamp.z, 0.22, "#ffce47");
    }
    const { house } = MAP_LEVELS[level];
    const face = house.center.z + house.halfDepth + 0.14;
    const windowX = house.center.x - 1.25;
    // Fill the open doorway and light the four panes inset in the holiday-kit window.
    parts.push(
        placePart(new BoxGeometry(1.16, 1.96, 0.08), "#9a4930", house.door.x, 0.99, face - 0.57),
    );
    parts.push(
        placePart(new BoxGeometry(0.69, 0.63, 0.05), "#ffb851", house.door.x, 1.43, face - 0.49),
    );
    parts.push(
        placePart(new BoxGeometry(0.067, 0.65, 0.075), "#572d29", house.door.x, 1.43, face - 0.43),
    );
    parts.push(
        placePart(new BoxGeometry(0.7, 0.064, 0.075), "#572d29", house.door.x, 1.43, face - 0.43),
    );
    for (const sign of [-1, 1])
        for (const h of [0.0, 0.45]) {
            parts.push(
                placePart(
                    new BoxGeometry(0.412, 0.397, 0.06),
                    "#ffda78",
                    windowX + sign * 0.236,
                    1.05 + h,
                    face + 0.077,
                ),
            );
        }
    halos.push(new PlaneGeometry(3.35, 3.35).rotateX(-0.92).translate(windowX, 1.43, face + 0.46));
    for (const post of FENCE_LAYOUTS[level].posts)
        halos.push(
            new PlaneGeometry(2.9, 2.9)
                .rotateX(-0.92)
                .translate(post.x, post.height + post.radius * 1.46, post.z + 0.19),
        );
    if (level === 2) {
        for (const x of [house.center.x + 0.15, house.center.x + 2.35])
            light(x, 2.06, house.center.z + 3.5, 0.22, "#ffcf73");
        for (const c of COTTAGES) {
            for (const sign of [-1, 1]) {
                const pane = cottagePoint(c, sign * c.width * 0.305, c.depth / 2 + 0.39);
                halos.push(
                    new PlaneGeometry(2.5, 2.45).rotateX(-0.92).translate(pane.x, 1.46, pane.z),
                );
            }
        }
    }
    // Street lamps show a lit glass body below the metal cap even at a steep camera angle.
    for (const lamp of DECOR_BY_LEVEL[level])
        if (lamp.id === "lantern") {
            parts.push(
                placePart(
                    new CylinderGeometry(0.24, 0.205, 0.39, 8),
                    "#ffce6b",
                    lamp.x,
                    1.95,
                    lamp.z,
                ),
            );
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
                  { anchors: [-24.9, -18.4, -12.9], z: -17.5 },
                  { anchors: [8.25, 13.6, 18.45], z: -10.56 },
                  { anchors: [-8.9, -4.15], z: 10.76 },
                  { anchors: [7.18, 14.4, 21.36], z: 1.47 },
                  { anchors: [-20.25, -14.42], z: -1.92 },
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
                if (k < count && k % 2 === 1) {
                    // Folded pennants face the camera. All share the existing string-light batch.
                    const flag = new ConeGeometry(0.335, 0.67, 4).scale(1, 1, 0.38);
                    parts.push(
                        placePart(
                            flag,
                            FLAGS[(i + (k - 1) / 2) % FLAGS.length]!,
                            x + k * dx,
                            nextY - 0.32,
                            z + 0.14,
                            -0.55,
                            0,
                            Math.PI + dy * 0.65,
                        ),
                    );
                } else if (k < count) {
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
            aura.opacity = 0.135 + 0.024 * Math.sin(2.3 * time);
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
            <mesh geometry={lights.glow} material={lights.aura} renderOrder={14} />
        </>
    );
}

// A camera-following volume, with a fresh layer entering at the top as flakes settle.
const volume = 48;
const flakes = Array.from({ length: 148 }, (_, i) => ({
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
