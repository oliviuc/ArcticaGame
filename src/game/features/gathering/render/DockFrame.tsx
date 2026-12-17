import { useEffect, useMemo } from "react";
import { BoxGeometry, CylinderGeometry, type BufferGeometry } from "three";
import { GATHER_SPOTS, GATHER_SPOT_IDS } from "@/game/content/gatherSpots";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";
import { dockPose } from "./dockLayout";

/** One draw for all the timbers, mooring ropes and storm lanterns around the pond. */
function frame(pier: boolean) {
    const parts: BufferGeometry[] = [];
    for (const id of GATHER_SPOT_IDS) {
        if (id === "pier" && !pier) continue;
        const start = parts.length;
        const { heading } = dockPose(id);
        const { position } = GATHER_SPOTS[id];
        for (const side of [-1, 1]) {
            const x = side * 0.695;
            parts.push(placePart(new BoxGeometry(0.16, 0.21, 2.75), "#673b30", x, -0.068, 0.575));
            for (const end of [0.49, 1.75]) {
                parts.push(
                    placePart(
                        new CylinderGeometry(0.102, 0.117, 0.89, 7),
                        "#794832",
                        x,
                        -0.035,
                        end,
                    ),
                    placePart(new CylinderGeometry(0.117, 0.12, 0.106, 7), "#d8aa63", x, 0.24, end),
                    placePart(
                        new CylinderGeometry(0.122, 0.118, 0.061, 7),
                        "#ecfbff",
                        x,
                        0.41,
                        end,
                    ),
                );
            }
            for (const i of [-1, 1]) {
                parts.push(
                    placePart(
                        new BoxGeometry(0.042, 0.04, 0.65),
                        "#af7c4a",
                        x,
                        0.17,
                        1.12 + i * 0.315,
                        -i * 0.22,
                    ),
                );
            }
        }
        // Glass lit even in the shade of the fishing chair.
        const lamp = placePart(
            new CylinderGeometry(0.134, 0.15, 0.29, 6),
            "#ffd472",
            0.695,
            0.62,
            1.75,
        );
        const colors = lamp.getAttribute("color");
        for (let i = 0; i < colors.count; i++) colors.setXYZ(i, 7.5, 2.4, 0.25);
        parts.push(
            lamp,
            placePart(new CylinderGeometry(0.17, 0.15, 0.08, 6), "#573f33", 0.695, 0.461, 1.75),
            placePart(new CylinderGeometry(0.07, 0.2, 0.15, 6), "#aa3631", 0.695, 0.83, 1.75),
            placePart(new CylinderGeometry(0.08, 0.147, 0.07, 6), "#edf8ff", 0.695, 0.9, 1.75),
        );
        for (let i = start; i < parts.length; i++)
            parts[i]?.rotateY(heading).translate(position.x, 0, position.z);
    }
    return mergeParts(parts);
}

export function DockFrame({ pier }: { pier: boolean }) {
    const geometry = useMemo(() => frame(pier), [pier]);
    useEffect(() => () => geometry.dispose(), [geometry]);
    return (
        <mesh geometry={geometry} castShadow receiveShadow>
            <meshStandardMaterial vertexColors roughness={0.84} />
        </mesh>
    );
}
