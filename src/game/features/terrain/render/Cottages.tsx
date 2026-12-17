import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    BoxGeometry,
    CylinderGeometry,
    MeshStandardMaterial,
    Object3D,
    type BufferGeometry,
    type Group,
    type InstancedMesh,
} from "three";
import { cottagePoint, COTTAGES } from "@/game/content/neighborhood";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";
import { SeeThroughMeshes } from "@/game/core/render/seeThrough/SeeThroughMeshes";
import { arrivingSize } from "../mapTransition";
import type { RevealClock } from "./reveal/useMapReveal";

const SIDING = ["#b9533d", "#9f4436", "#367388", "#c17a3d", "#517662", "#ae4138"];
const TRIM = "#ffedca";
const TIMBER = "#572e25";
const SNOW = "#f5faff";
const SMOKE = 5;
/** Where each chimney stands: the cottages', then the cabin's, which smokes with them. */
const STACKS = [
    ...COTTAGES.map((home) => cottagePoint(home, home.width * 0.28, -0.48)),
    { x: 2.35, z: -6.6 },
];

function neighborhood() {
    const parts: BufferGeometry[] = [];
    for (const [i, home] of COTTAGES.entries()) {
        const { x, z, width, depth } = home;
        const first = parts.length;
        const side = width / 2;
        const front = depth / 2;
        const height = 2.35 + (i % 3) * 0.14;
        const color = SIDING[i] ?? TIMBER;
        const pitch = 0.61 + (i % 2) * 0.09;
        const ridge = height + side * Math.tan(pitch);
        const beam = (
            w: number,
            h: number,
            d: number,
            paint: string,
            dx: number,
            y: number,
            dz: number,
            tilt = 0,
        ) => {
            const part = placePart(new BoxGeometry(w, h, d), paint, x + dx, y, z + dz, 0, 0, tilt);
            parts.push(part);
            return part;
        };
        // Narrow weatherboards, white corner posts and the stepped stone foundation.
        beam(width + 0.16, 0.34, depth + 0.16, "#625867", 0, 0.17, 0);
        for (let j = 0; j < 8; j++) {
            const h = (height - 0.26) / 8;
            beam(width, h + 0.012, depth + (j % 2) * 0.044, color, 0, 0.26 + (j + 0.5) * h, 0);
        }
        const rows = 7;
        const rise = (ridge - height) / rows;
        for (let j = 0; j < rows; j++)
            beam(
                width * (1 - (j + 0.68) / rows),
                rise + 0.015,
                depth,
                color,
                0,
                height + rise * (j + 0.5),
                0,
            );
        for (const sign of [-1, 1]) {
            beam(0.18, height, 0.16, TRIM, sign * (side - 0.08), height / 2, front);
            // A deep fascia under a pair of overhanging snow-covered eaves.
            const span = (side + 0.32) / Math.cos(pitch);
            const dx = (sign * (side + 0.32)) / 2;
            const y = ridge - ((side + 0.32) * Math.tan(pitch)) / 2;
            beam(span, 0.24, depth + 0.64, TIMBER, dx, y, 0, -sign * pitch);
            beam(span + 0.07, 0.19, depth + 0.72, SNOW, dx, y + 0.235, 0, -sign * pitch);
            beam(span, 0.065, 0.045, TRIM, dx, y, front + 0.34, -sign * pitch);
            for (let j = 0; j < 5; j++) {
                const len = 0.11 + 0.12 * Math.cos(i + j) ** 2;
                parts.push(
                    placePart(
                        new CylinderGeometry(0.051, 0.014, len, 4),
                        SNOW,
                        x + dx * (0.65 + 0.26 * j),
                        ridge - Math.abs(dx) * (0.65 + 0.26 * j) * Math.tan(pitch) - 0.12 - len / 2,
                        z + front + 0.295,
                    ),
                );
            }
        }
        beam(0.25, 0.17, depth + 0.74, SNOW, 0, ridge + 0.24, 0);
        // Overlapping layers catch a little light on the snow banks above the fascia.
        for (const end of [-1, 1]) {
            beam(
                0.17,
                0.23,
                depth + 0.74,
                SNOW,
                end * (side + 0.32),
                height - 0.32 * Math.tan(pitch) + 0.185,
                0,
            );
            for (let j = 0; j < 4; j++)
                beam(
                    0.12,
                    0.17,
                    0.27,
                    SNOW,
                    end * (side + 0.38),
                    height - 0.32 * Math.tan(pitch) + 0.14,
                    front - (j * depth) / 4,
                );
        }
        const stack = side * 0.56;
        beam(0.48, 1.2, 0.48, "#89473b", stack, ridge - 0.27, -0.48);
        beam(0.62, 0.18, 0.62, TIMBER, stack, ridge + 0.35, -0.48);
        beam(0.63, 0.09, 0.63, SNOW, stack, ridge + 0.48, -0.48);
        beam(0.34, 0.05, 0.34, "#352b39", stack, ridge + 0.53, -0.48);

        // Warm panes, divided lights and little snow shelves below the windows.
        const windowAt = (dx: number, y: number, w: number, h: number) => {
            beam(w + 0.16, h + 0.16, 0.12, TRIM, dx, y, front + 0.08);
            const pane = beam(w, h, 0.08, "#ffad4b", dx, y, front + 0.18);
            const rgb = pane.getAttribute("color");
            for (let k = 0; k < rgb.count; k++) rgb.setXYZ(k, 7, 2.15, 0.32);
            beam(0.05, h, 0.06, TIMBER, dx, y, front + 0.23);
            beam(w, 0.055, 0.06, TIMBER, dx, y, front + 0.23);
            beam(w + 0.35, 0.12, 0.35, TIMBER, dx, y - h / 2 - 0.13, front + 0.14);
            beam(w + 0.27, 0.07, 0.27, SNOW, dx, y - h / 2 - 0.05, front + 0.18);
        };
        for (const s of [-1, 1]) windowAt(side * 0.61 * s, 1.33, 0.85, 0.92);
        windowAt(0, height + 0.41, 0.52, 0.48);
        beam(1.05, 1.98, 0.13, TRIM, 0, 0.99, front + 0.06);
        beam(0.87, 1.91, 0.15, TIMBER, 0, 0.955, front + 0.11);
        beam(0.12, 0.12, 0.09, "#ffbe58", 0.28, 0.9, front + 0.22);
        beam(1.4, 0.22, 0.47, "#aa6a44", 0, 0.11, front + 0.34);
        beam(1.56, 0.12, 0.34, "#cb9458", 0, 0.06, front + 0.735);
        // Built facing south, then turned where it stands.
        if (home.turn !== 0) {
            for (let k = first; k < parts.length; k++)
                parts[k]?.translate(-x, 0, -z).rotateY(home.turn).translate(x, 0, z);
        }
    }
    return mergeParts(parts);
}

/** Shared cutaway and a single set of chimney wisps across the rooftops. */
export function Cottages({ reveal }: { reveal: RevealClock }) {
    const group = useRef<Group>(null);
    const smoke = useRef<InstancedMesh>(null);
    const pose = useMemo(() => new Object3D(), []);
    const parts = useMemo(
        () => [
            {
                geometry: neighborhood(),
                material: new MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }),
            },
        ],
        [],
    );
    useEffect(
        () => () => {
            for (const part of parts) {
                part.geometry.dispose();
                part.material.dispose();
            }
        },
        [parts],
    );
    useFrame(({ clock, camera }) => {
        const root = group.current,
            mesh = smoke.current;
        if (!root || !mesh) return;
        root.scale.y = arrivingSize(reveal.elapsed, 14, reveal.arriveReach);
        root.visible = root.scale.y > 0.001;
        if (!root.visible) return;
        let n = 0;
        for (const [i, { x, z }] of STACKS.entries()) {
            const home = COTTAGES[i];
            if (Math.abs(x - camera.position.x) > 26) continue;
            const y = home
                ? 2.88 + (i % 3) * 0.14 + home.width * 0.5 * Math.tan(0.61 + (i % 2) * 0.09)
                : 4.35;
            for (let j = 0; j < SMOKE; j++) {
                const t = (clock.elapsedTime * 0.32 + i * 0.43 + j / SMOKE) % 1;
                pose.position.set(
                    x + t * t * 1.56 + Math.sin(t * 8 + i) * 0.14,
                    y + t * 2.7,
                    z - 0.36 * t,
                );
                pose.scale.setScalar((0.2 + 0.44 * t) * Math.sin(Math.PI * t) ** 0.55);
                pose.rotation.set(0, i + t * 1.85, 0);
                pose.updateMatrix();
                mesh.setMatrixAt(n++, pose.matrix);
            }
        }
        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
    });
    return (
        <group ref={group}>
            <SeeThroughMeshes parts={parts} />
            <instancedMesh
                ref={smoke}
                args={[undefined, undefined, STACKS.length * SMOKE]}
                frustumCulled={false}
                renderOrder={13}
            >
                <icosahedronGeometry args={[1, 0]} />
                <meshBasicMaterial
                    color="#fff4ea"
                    transparent
                    opacity={0.29}
                    depthWrite={false}
                    toneMapped={false}
                />
            </instancedMesh>
        </group>
    );
}
