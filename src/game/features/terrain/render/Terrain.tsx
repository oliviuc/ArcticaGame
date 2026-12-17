"use client";

import { useEffect, useMemo } from "react";
import {
    type BufferGeometry,
    MeshStandardMaterial,
    Path,
    Shape,
    ShapeGeometry,
    Vector2,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useStore } from "zustand";
import { MAP_LEVELS, type MapLevel } from "@/game/content/mapLevels";
import { MergedProps } from "@/game/core/render/models/MergedProps";
import type { SceneProps } from "@/game/state/game";
import { getMapLevel } from "@/game/features/terrain/terrain";
import { getGateFrames } from "@/game/features/terrain/mapShapes";
import { Bushes } from "./Bushes";
import { StreetLight } from "./StreetLight";
import { Campfire } from "@/game/core/render/fire/Campfire";
import { Cottages } from "./Cottages";
import { Snowfall, WinterLights } from "./WinterLights";
import { Fence } from "@/game/features/terrain/render/fence/Fence";
import { Forest } from "@/game/features/terrain/render/forest/Forest";
import { FOREST_TREES } from "@/game/features/terrain/render/forest/forestPieces";
import { House } from "./House";
import { createCobbleTextures, createSnowTextures } from "@/game/core/render/ground/groundTextures";
import { pathsFor } from "./pathLayout";
import { Pond } from "@/game/features/terrain/render/pond/Pond";
import { POND_SHORE } from "@/game/features/terrain/render/pond/pondVisuals";
import { createRibbonGeometry } from "./ribbonGeometry";
import { RevealEffects } from "@/game/features/terrain/render/reveal/RevealEffects";
import { RevealFlights } from "@/game/features/terrain/render/reveal/RevealFlights";
import { RevealProps } from "@/game/features/terrain/render/reveal/RevealProps";
import { applyRevealFade } from "@/game/features/terrain/render/reveal/revealMaterial";
import { Plaza } from "@/game/features/terrain/render/plaza/Plaza";
import { BOUNDARY_WALLS, DECOR_BY_LEVEL, DECOR_CHUNKS, WALL_ROCKS } from "./sceneryLayout";
import { useMapReveal } from "@/game/features/terrain/render/reveal/useMapReveal";

/** Snow trodden into paths through the forest. */
const PACKED_SNOW = "#d5dfea";
const SNOW_RELIEF = new Vector2(1, 1);
/** Reaches past the rock walls of the biggest map, whichever way the camera looks. */
const GROUND_SIZE = 220;
/** Above the snow, well below pads and the pond's lip. */
const PATH_HEIGHT = 0.012;
/** Narrower than the gap kept free of trees (ForestDef.pathWidth). */
const FOREST_PATH_WIDTH = 3.2;

/**
 * The snow: one flat sheet with the pond cut out. Built in the XY plane and laid flat, so shape
 * y is world -z. Its UVs are world metres, which the snow texture tiles over.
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

/** One mesh of all the paths, freeing the ones it was merged from. */
function merged(parts: BufferGeometry[]): BufferGeometry {
    const geometry = mergeGeometries(parts);
    parts.forEach((part) => part.dispose());
    if (!geometry) throw new Error("Ground paths could not be merged");
    return geometry;
}

/** A trodden path from each side gate straight out to the edge of the world, through the forest. */
function createForestPaths(level: MapLevel): BufferGeometry | null {
    const { world } = MAP_LEVELS[level];
    const paths = getGateFrames(level)
        .filter((gate) => gate.side !== "south")
        .map((gate) => {
            // Side gates face straight out (west, north or east).
            const length =
                gate.outX < 0
                    ? gate.x - world.minX
                    : gate.outX > 0
                      ? world.maxX - gate.x
                      : gate.z - world.minZ;
            // Starts its rounded end at the gate, not inside the fence.
            const at = (d: number) => ({ x: gate.x + gate.outX * d, z: gate.z + gate.outZ * d });
            return createRibbonGeometry({
                points: [at(FOREST_PATH_WIDTH / 2), at(length)],
                width: FOREST_PATH_WIDTH,
            });
        });
    return paths.length > 0 ? merged(paths) : null;
}

type GroundTextures = ReturnType<typeof createSnowTextures>;

/**
 * Pale cobbled paths between the buildings, fading into the snow at their edges and under
 * drifts, and trodden snow paths out through the side gates into the forest, at `level`. When
 * the map grows the old ones fade away and the new ones fade in with its transition's ripple.
 */
function Paths({
    level,
    snow,
    cobble,
    leaving = false,
}: {
    level: MapLevel;
    snow: GroundTextures;
    cobble: GroundTextures;
    leaving?: boolean;
}) {
    const paths = useMemo(
        () => merged(pathsFor(level).map((p) => createRibbonGeometry(p))),
        [level],
    );
    const forestPaths = useMemo(() => createForestPaths(level), [level]);
    const materials = useMemo(() => {
        const cobbled = new MeshStandardMaterial({
            map: cobble.map,
            normalMap: cobble.normalMap,
            roughness: 0.9,
            vertexColors: true,
            transparent: true,
            depthWrite: false,
        });
        const trodden = new MeshStandardMaterial({
            map: snow.map,
            normalMap: snow.normalMap,
            normalScale: SNOW_RELIEF,
            color: PACKED_SNOW,
            roughness: 1,
            vertexColors: true,
            transparent: true,
            depthWrite: false,
        });
        applyRevealFade(cobbled, leaving);
        applyRevealFade(trodden, leaving);
        return { cobbled, trodden };
    }, [snow, cobble, leaving]);
    useEffect(() => () => paths.dispose(), [paths]);
    useEffect(() => () => forestPaths?.dispose(), [forestPaths]);
    useEffect(
        () => () => {
            materials.cobbled.dispose();
            materials.trodden.dispose();
        },
        [materials],
    );
    return (
        <group position-y={PATH_HEIGHT}>
            {forestPaths && (
                <mesh geometry={forestPaths} material={materials.trodden} receiveShadow />
            )}
            <mesh geometry={paths} material={materials.cobbled} receiveShadow />
        </group>
    );
}

/** Textured snow, and the paths of `level` (and of `from`, going away, while the map grows). */
function Ground({ level, from }: { level: MapLevel; from: MapLevel | null }) {
    const { snow, cobble, snowSheet } = useMemo(
        () => ({
            snow: createSnowTextures(),
            cobble: createCobbleTextures(),
            snowSheet: createSnowGeometry(),
        }),
        [],
    );
    useEffect(
        () => () => {
            for (const t of [snow.map, snow.normalMap, cobble.map, cobble.normalMap]) t.dispose();
            snowSheet.dispose();
        },
        [snow, cobble, snowSheet],
    );
    return (
        <group>
            <mesh geometry={snowSheet} rotation-x={-Math.PI / 2} receiveShadow>
                <meshStandardMaterial
                    map={snow.map}
                    normalMap={snow.normalMap}
                    normalScale={SNOW_RELIEF}
                    roughness={0.92}
                />
            </mesh>
            {from !== null && <Paths level={from} snow={snow} cobble={cobble} leaving />}
            <Paths level={level} snow={snow} cobble={cobble} />
        </group>
    );
}

/**
 * Ground, pond, roads, the house, the fence, the forest and rock walls beyond it, and all
 * decoration, at the current map level. When the map grows, plays its transition
 * (mapTransition.ts): first the smaller map's hut, fence, bushes, walls, decoration and paths
 * squash or fade away, then the bigger one's spring up, all at once (useMapReveal.ts).
 */
export function Terrain({ game, clock: render }: SceneProps) {
    const level = useStore(game.store, getMapLevel);
    const { clock, from } = useMapReveal(game, render);
    const { plaza } = MAP_LEVELS[level];
    return (
        <group>
            <Ground level={level} from={from} />
            <Pond />
            {from === null &&
                (level === 1 ? (
                    <group position={[9.4, 0.02, -3]}>
                        <Campfire />
                    </group>
                ) : (
                    <group position={[11.45, 0.02, -3.54]}>
                        <Campfire />
                    </group>
                ))}
            {level === 2 && <Cottages reveal={clock} />}
            <Snowfall />
            {from !== null && <WinterLights level={from} leaving />}
            <WinterLights level={level} leaving={false} />
            <StreetLight level={level} leaving={false} />
            {from !== null && <StreetLight level={from} leaving />}
            <House level={level} reveal={clock} />
            <Fence level={level} reveal={clock} />
            <Bushes level={level} reveal={clock} />
            {from !== null ? (
                <>
                    <House level={from} reveal={clock} leaving />
                    <Fence level={from} reveal={clock} leaving />
                    <Bushes level={from} reveal={clock} leaving />
                    <RevealProps pieces={WALL_ROCKS[from]} clock={clock} motion="sink" />
                    <RevealProps pieces={DECOR_BY_LEVEL[from]} clock={clock} motion="shrink" />
                    <RevealProps pieces={WALL_ROCKS[level]} clock={clock} motion="rise" />
                    <RevealProps pieces={FOREST_TREES[level]} clock={clock} motion="pop" />
                    <RevealProps pieces={DECOR_BY_LEVEL[level]} clock={clock} motion="pop" />
                    <RevealEffects clock={clock} level={level} from={from} />
                    <RevealFlights clock={clock} level={level} from={from} />
                </>
            ) : (
                <>
                    {MAP_LEVELS[level].forest && <Forest game={game} level={level} />}
                    {BOUNDARY_WALLS[level].map((pieces, i) => (
                        <MergedProps key={`${level}-${i}`} pieces={pieces} />
                    ))}
                    {DECOR_CHUNKS[level].map((pieces, i) => (
                        <MergedProps key={`decor-${level}-${i}`} pieces={pieces} seeThrough />
                    ))}
                </>
            )}

            {plaza && <Plaza key={level} game={game} clock={render} plaza={plaza} />}
        </group>
    );
}
