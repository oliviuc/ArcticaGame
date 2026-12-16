import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    CylinderGeometry,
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
import { DECOR_BY_LEVEL } from "./sceneryLayout";

const COLORS = ["#ffb51b", "#ff4f3c", "#20efd2", "#fff58f"];

/** Two strings of lamps between the firs. The stakes, cords and bulbs share one unlit mesh. */
function makeLamps(leaving: boolean) {
    const parts: BufferGeometry[] = [];
    const halos: BufferGeometry[] = [];
    function light(x: number, y: number, z: number, r: number, color: string) {
        parts.push(placePart(new SphereGeometry(r, 8, 6), color, x, y, z));
        halos.push(new PlaneGeometry(r * 9, r * 9).rotateX(-0.92).translate(x, y + 0.06, z + 0.06));
    }
    for (const lamp of DECOR_BY_LEVEL[1]) {
        if (lamp.id === "lantern") light(lamp.x, 2.06, lamp.z, 0.22, "#ffce47");
    }
    const anchors = [-22, -13.35, -5.4, -2.1];
    const z = -4;
    for (let i = 0; i < anchors.length; i++) {
        const x = anchors[i];
        if (x === undefined) continue;
        parts.push(placePart(new CylinderGeometry(0.075, 0.115, 3.85, 8), "#653b36", x, 1.925, z));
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
            aura.opacity = 0.62 + 0.14 * Math.sin(3 * time);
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

export function WinterLights({ leaving }: { leaving: boolean }) {
    const lights = useMemo(() => makeLamps(leaving), [leaving]);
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
