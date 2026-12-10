"use client";

import { useEffect, useMemo } from "react";
import { Path, Shape, ShapeGeometry } from "three";
import { MAP } from "@/game/content/map";
import { MergedProps } from "@/game/core/render/MergedProps";
import { BaseCabin } from "./BaseCabin";
import { Pond } from "./Pond";
import { POND_SHORE } from "./pondVisuals";
import { BOUNDARY_WALLS, DECOR } from "./sceneryLayout";

const SNOW = "#eef4fa";
const PACKED_SNOW = "#dbe4ee";
const GROUND_SIZE = 160;

/**
 * The snow: one flat sheet with the pond cut out of it. Built in the XY plane and laid flat,
 * so shape y is world -z.
 */
function createSnowGeometry(): ShapeGeometry {
    const half = GROUND_SIZE / 2;
    const snow = new Shape()
        .moveTo(-half, -half)
        .lineTo(half, -half)
        .lineTo(half, half)
        .lineTo(-half, half)
        .closePath();
    const hole = new Path();
    POND_SHORE.forEach((p, i) => (i === 0 ? hole.moveTo(p.x, -p.z) : hole.lineTo(p.x, -p.z)));
    hole.closePath();
    snow.holes.push(hole);
    return new ShapeGeometry(snow);
}

function Ground() {
    const { customerRoad } = MAP;
    const roadZ = (customerRoad.enterLaneZ + customerRoad.exitLaneZ) / 2;
    const snow = useMemo(() => createSnowGeometry(), []);
    useEffect(() => () => snow.dispose(), [snow]);
    return (
        <group>
            <mesh geometry={snow} rotation-x={-Math.PI / 2} receiveShadow>
                <meshStandardMaterial color={SNOW} roughness={1} />
            </mesh>
            {/* Customer road along the bottom and the market square */}
            <mesh position={[0, 0.012, roadZ]} rotation-x={-Math.PI / 2} receiveShadow>
                <planeGeometry args={[100, 3.6]} />
                <meshStandardMaterial color={PACKED_SNOW} roughness={1} />
            </mesh>
            <mesh position={[0, 0.011, 8.6]} rotation-x={-Math.PI / 2} receiveShadow>
                <planeGeometry args={[20, 9.5]} />
                <meshStandardMaterial color="#e5ecf3" roughness={1} />
            </mesh>
        </group>
    );
}

/** Ground, pond, road, the base cabin, the rock walls at the map's edge and all decoration. */
export function Terrain() {
    return (
        <group>
            <Ground />
            <Pond />
            <BaseCabin />
            <MergedProps pieces={BOUNDARY_WALLS} />
            <MergedProps pieces={DECOR} />
        </group>
    );
}
