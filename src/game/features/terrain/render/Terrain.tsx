"use client";

import { MAP } from "@/game/content/map";
import { MergedProps } from "@/game/core/render/MergedProps";
import { PropInstances } from "@/game/core/render/Prop";
import { BaseCabin } from "./BaseCabin";
import { DECOR, FOREST } from "./sceneryLayout";

const SNOW = "#eef4fa";
const PACKED_SNOW = "#dbe4ee";
const ICE = "#a9dcf2";
const ICE_EDGE = "#d8f0fb";

function Ground() {
    const { lake, customerRoad } = MAP;
    const roadZ = (customerRoad.enterLaneZ + customerRoad.exitLaneZ) / 2;
    return (
        <group>
            <mesh rotation-x={-Math.PI / 2} receiveShadow>
                <planeGeometry args={[160, 160]} />
                <meshStandardMaterial color={SNOW} roughness={1} />
            </mesh>
            {/* Frozen lake: pale rim, then glassy ice */}
            <mesh
                position={[lake.center.x, 0.01, lake.center.z]}
                rotation-x={-Math.PI / 2}
                scale={[lake.radiusX + 0.7, lake.radiusZ + 0.7, 1]}
                receiveShadow
            >
                <circleGeometry args={[1, 64]} />
                <meshStandardMaterial color={ICE_EDGE} roughness={0.6} />
            </mesh>
            <mesh
                position={[lake.center.x, 0.02, lake.center.z]}
                rotation-x={-Math.PI / 2}
                scale={[lake.radiusX, lake.radiusZ, 1]}
                receiveShadow
            >
                <circleGeometry args={[1, 64]} />
                <meshStandardMaterial color={ICE} roughness={0.15} metalness={0.05} />
            </mesh>
            {/* Customer road along the bottom and the market square */}
            <mesh position={[0, 0.012, roadZ]} rotation-x={-Math.PI / 2} receiveShadow>
                <planeGeometry args={[60, 3.6]} />
                <meshStandardMaterial color={PACKED_SNOW} roughness={1} />
            </mesh>
            <mesh position={[0, 0.011, 8.6]} rotation-x={-Math.PI / 2} receiveShadow>
                <planeGeometry args={[20, 9.5]} />
                <meshStandardMaterial color="#e5ecf3" roughness={1} />
            </mesh>
        </group>
    );
}

/** Ground, lake, road, the base cabin and all decoration. Static. */
export function Terrain() {
    return (
        <group>
            <Ground />
            <BaseCabin />
            <PropInstances id="tree-snow-a" placements={FOREST["tree-snow-a"]} />
            <PropInstances id="tree-snow-b" placements={FOREST["tree-snow-b"]} />
            <PropInstances id="tree-snow-c" placements={FOREST["tree-snow-c"]} />
            <MergedProps pieces={DECOR} />
        </group>
    );
}
