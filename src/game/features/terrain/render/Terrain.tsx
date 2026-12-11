"use client";

import { useEffect, useMemo } from "react";
import { Path, Shape, ShapeGeometry } from "three";
import { useStore } from "zustand";
import { MAP } from "@/game/content/map";
import { MAP_LEVELS, type MapLevel } from "@/game/content/mapLevels";
import { MergedProps } from "@/game/core/render/MergedProps";
import type { SceneProps } from "@/game/state/game";
import { getMapLevel } from "../terrain";
import { getGateFrames } from "../mapShapes";
import { Fence } from "./Fence";
import { Forest } from "./Forest";
import { House } from "./House";
import { Pond } from "./Pond";
import { POND_SHORE } from "./pondVisuals";
import { BOUNDARY_WALLS, DECOR } from "./sceneryLayout";

const SNOW = "#eef4fa";
const PACKED_SNOW = "#dbe4ee";
/** Reaches past the rock walls of the biggest map, whichever way the camera looks. */
const GROUND_SIZE = 220;
const MARKET_WIDTH = 20;
const LANES_WIDTH = 3.6;
/** Narrower than the gap kept free of trees (ForestDef.pathWidth). */
const PATH_WIDTH = 3.2;
/** From the lanes down past the gate, far beyond where customers appear. */
const ROAD_LENGTH = 40;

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
    const { customerRoad, gate } = MAP;
    const lanesZ = (customerRoad.enterLaneZ + customerRoad.exitLaneZ) / 2;
    const snow = useMemo(() => createSnowGeometry(), []);
    useEffect(() => () => snow.dispose(), [snow]);
    return (
        <group>
            <mesh geometry={snow} rotation-x={-Math.PI / 2} receiveShadow>
                <meshStandardMaterial color={SNOW} roughness={1} />
            </mesh>
            {/* Customers' lanes below the market, and their road out through the gate */}
            <mesh position={[0, 0.012, lanesZ]} rotation-x={-Math.PI / 2} receiveShadow>
                <planeGeometry args={[MARKET_WIDTH, LANES_WIDTH]} />
                <meshStandardMaterial color={PACKED_SNOW} roughness={1} />
            </mesh>
            <mesh
                position={[gate.x, 0.012, lanesZ + ROAD_LENGTH / 2]}
                rotation-x={-Math.PI / 2}
                receiveShadow
            >
                <planeGeometry args={[gate.halfWidth * 2, ROAD_LENGTH]} />
                <meshStandardMaterial color={PACKED_SNOW} roughness={1} />
            </mesh>
            {/* The market square */}
            <mesh position={[0, 0.011, 8.6]} rotation-x={-Math.PI / 2} receiveShadow>
                <planeGeometry args={[MARKET_WIDTH, 9.5]} />
                <meshStandardMaterial color="#e5ecf3" roughness={1} />
            </mesh>
        </group>
    );
}

/** A trodden path from each side gate straight out to the edge of the world, through the forest. */
function ForestPaths({ level }: { level: MapLevel }) {
    const { world } = MAP_LEVELS[level];
    return (
        <group>
            {getGateFrames(level).map((gate) => {
                if (gate.side === "south") return null;
                // Side gates face straight out (west, north or east).
                const length =
                    gate.outX < 0
                        ? gate.x - world.minX
                        : gate.outX > 0
                          ? world.maxX - gate.x
                          : gate.z - world.minZ;
                const sizeX = Math.abs(gate.outX) * length + Math.abs(gate.outZ) * PATH_WIDTH;
                const sizeZ = Math.abs(gate.outZ) * length + Math.abs(gate.outX) * PATH_WIDTH;
                return (
                    <mesh
                        key={gate.side}
                        position={[
                            gate.x + (gate.outX * length) / 2,
                            0.012,
                            gate.z + (gate.outZ * length) / 2,
                        ]}
                        rotation-x={-Math.PI / 2}
                        receiveShadow
                    >
                        <planeGeometry args={[sizeX, sizeZ]} />
                        <meshStandardMaterial color={PACKED_SNOW} roughness={1} />
                    </mesh>
                );
            })}
        </group>
    );
}

/**
 * Ground, pond, roads, the house, the fence, the forest and rock walls beyond it, and all
 * decoration, at the current map level.
 */
export function Terrain({ game }: Pick<SceneProps, "game">) {
    const level = useStore(game.store, getMapLevel);
    return (
        <group>
            <Ground />
            <ForestPaths level={level} />
            <Pond />
            <House level={level} />
            <Fence level={level} />
            <Forest level={level} />
            {BOUNDARY_WALLS[level].map((pieces, i) => (
                <MergedProps key={`${level}-${i}`} pieces={pieces} />
            ))}
            <MergedProps pieces={DECOR} />
        </group>
    );
}
