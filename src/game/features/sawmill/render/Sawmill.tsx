"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { MeshStandardMaterial, type Group, type Mesh } from "three";
import { useStore } from "zustand";
import { SAWMILL } from "@/game/content/buildings";
import { MAP, toBuildingFrame } from "@/game/content/map";
import { MARKER_COLORS } from "@/game/core/render/groundMarkers";
import { damp, progressBetweenSteps } from "@/game/core/render/interpolate";
import { animatePop, createPop, type Pop } from "@/game/core/render/popWhenBuilt";
import { getLogMesh } from "@/game/core/render/logModel";
import { ResourceStack } from "@/game/core/render/ResourceStack";
import { RESOURCE_VISUALS } from "@/game/core/render/resourceVisuals";
import { SeeThroughMeshes } from "@/game/core/render/SeeThroughMeshes";
import type { SeeThroughPart } from "@/game/core/render/seeThrough";
import { StockLabel } from "@/game/core/render/StockLabel";
import { TransferPlate } from "@/game/core/render/TransferPlate";
import type { StackLayout } from "@/game/core/render/UnitStack";
import { getCount } from "@/game/features/inventory";
import {
    getSawProgress,
    isSawing,
    isSawmillBuilt,
    SAWMILL_LOGS,
    SAWMILL_PLANKS,
} from "@/game/features/sawmill";
import type { Game, RenderClock, SceneProps } from "@/game/state/game";
import { createSawBladeGeometry, createSawmillGeometry, SAWMILL_SHAPE } from "./sawmillGeometry";

const { center, angle, inputPad, outputPad, padRadius, logPile, plankPile } = MAP.sawmill;
const LOG_PILE = toBuildingFrame(logPile, center, angle);
const PLANK_PILE = toBuildingFrame(plankPile, center, angle);
const INPUT_PAD = toBuildingFrame(inputPad, center, angle);
const OUTPUT_PAD = toBuildingFrame(outputPad, center, angle);
const PLATE_SIZE = padRadius * 2;

/**
 * The waiting logs and the sawn planks, both pointing at the camera (their light ends show),
 * four across: all 20 logs in five layers settling into each other, all 40 planks in ten,
 * laid like brickwork.
 */
const LOG_LAYOUT = {
    columns: 4,
    rows: 1,
    spacingX: 0.4,
    spacingZ: 0,
    origin: [0, 0.06, 0],
    yaw: Math.PI / 2,
    stagger: "x",
} satisfies StackLayout;
const PLANK_LAYOUT = {
    columns: 4,
    rows: 1,
    spacingX: 0.46,
    spacingZ: 0,
    origin: [0, 0.06, 0],
    yaw: Math.PI / 2,
    stagger: "x",
    yawJitter: 0.03,
} satisfies StackLayout;
/** Over the roof's front edge, clear of the saw bench. */
const LABEL_Y = 4.2;
const LOG = ["log"] as const;
const PLANK = ["plank"] as const;
const { bench } = SAWMILL_SHAPE;
const LOG_VISUAL = RESOURCE_VISUALS.log;

const SAW = {
    /** Blade speed (radians per second) while cutting, and how quickly it spins up and down. */
    spin: 22,
    spinUp: 3,
    /** The log being cut slides along the bench, centre from -travel to +travel (ends stay on it). */
    travel: 0.9,
    /** It judders a little while the blade bites. */
    judder: 0.008,
} as const;

/** The saw: its blade spins up while a log is cut, and the log slides through it. */
function SawBench({ game, clock }: { game: Game; clock: RenderClock }) {
    const blade = useRef<Mesh>(null);
    const log = useRef<Group>(null);
    const motion = useRef({ speed: 0 });
    const { geometry, material } = useMemo(
        () => ({
            geometry: createSawBladeGeometry(),
            material: new MeshStandardMaterial({
                vertexColors: true,
                metalness: 0.4,
                roughness: 0.35,
                flatShading: true,
            }),
        }),
        [],
    );
    useEffect(
        () => () => {
            geometry.dispose();
            material.dispose();
        },
        [geometry, material],
    );

    useFrame(({ clock: frameClock }, delta) => {
        const sawing = isSawing(game);
        const m = motion.current;
        m.speed += ((sawing ? SAW.spin : 0) - m.speed) * damp(SAW.spinUp, delta);
        if (blade.current) blade.current.rotation.z -= m.speed * delta;
        const l = log.current;
        if (!l) return;
        l.visible = sawing;
        if (!sawing) return;
        const progress = Math.min(
            progressBetweenSteps(getSawProgress(game), SAWMILL.sawSeconds, clock.alpha),
            1,
        );
        l.position.x = (progress * 2 - 1) * SAW.travel;
        l.position.y = bench.top + Math.sin(frameClock.elapsedTime * 70) * SAW.judder;
    });

    return (
        <group position-z={bench.z}>
            <mesh
                ref={blade}
                geometry={geometry}
                material={material}
                position-y={bench.top - 0.04}
                castShadow
            />
            <group ref={log} visible={false} position-y={bench.top}>
                <mesh
                    geometry={getLogMesh().geometry}
                    material={getLogMesh().material}
                    rotation={[...LOG_VISUAL.flat]}
                    scale={LOG_VISUAL.scale}
                    castShadow
                />
            </group>
        </group>
    );
}

/**
 * The built sawmill: a log lean-to with the saw bench in front, the logs waiting to be cut on
 * the left and the sawn planks on the right, each with its plate in front (logs in, planks
 * out). It pops up when its construction completes.
 */
function BuiltSawmill({ game, clock }: SceneProps) {
    const group = useRef<Group>(null);
    const pop = useRef<Pop>(createPop());
    const shed = useMemo(() => {
        const geometry = createSawmillGeometry();
        const material = new MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.85,
            flatShading: true,
        });
        const parts: readonly SeeThroughPart[] = [{ geometry, material }];
        return {
            parts,
            dispose() {
                geometry.dispose();
                material.dispose();
            },
        };
    }, []);
    useEffect(() => () => shed.dispose(), [shed]);

    useFrame((_, delta) => {
        if (group.current) {
            animatePop(group.current, true, pop.current, delta, game.world.time < 1);
        }
    });

    const logs = () => getCount(game.store.getState(), SAWMILL_LOGS, "log");
    const planks = () => getCount(game.store.getState(), SAWMILL_PLANKS, "plank");
    const onPad = (pad: "input" | "output") => () => game.world.sawmill.activePad === pad;
    // Everything is drawn in the building's own frame, turned as a whole.
    return (
        <group position={[center.x, 0, center.z]} rotation-y={angle}>
            <group ref={group}>
                <SeeThroughMeshes parts={shed.parts} />
                <SawBench game={game} clock={clock} />
                <group position={[LOG_PILE.x, 0, LOG_PILE.z]}>
                    <ResourceStack
                        resource="log"
                        capacity={SAWMILL.logCapacity}
                        layout={LOG_LAYOUT}
                        count={logs}
                    />
                </group>
                <group position={[PLANK_PILE.x, 0, PLANK_PILE.z]}>
                    <ResourceStack
                        resource="plank"
                        capacity={SAWMILL.plankCapacity}
                        layout={PLANK_LAYOUT}
                        count={planks}
                    />
                </group>
            </group>
            <group position={[LOG_PILE.x, 0, LOG_PILE.z]}>
                <StockLabel
                    resources={LOG}
                    count={logs}
                    capacity={() => SAWMILL.logCapacity}
                    y={LABEL_Y}
                    warnWhen="full"
                />
            </group>
            <group position={[PLANK_PILE.x, 0, PLANK_PILE.z]}>
                <StockLabel
                    resources={PLANK}
                    count={planks}
                    capacity={() => SAWMILL.plankCapacity}
                    y={LABEL_Y}
                    warnWhen="full"
                />
            </group>
            <TransferPlate
                x={INPUT_PAD.x}
                z={INPUT_PAD.z}
                size={PLATE_SIZE}
                direction="in"
                buildingSide="north"
                color={MARKER_COLORS.fish}
                badge="log"
                isActive={onPad("input")}
            />
            <TransferPlate
                x={OUTPUT_PAD.x}
                z={OUTPUT_PAD.z}
                size={PLATE_SIZE}
                direction="out"
                buildingSide="north"
                color={MARKER_COLORS.take}
                badge="plank"
                isActive={onPad("output")}
            />
        </group>
    );
}

/** The sawmill, once built (its construction site is drawn with the purchases). */
export function Sawmill({ game, clock }: SceneProps) {
    const built = useStore(game.store, isSawmillBuilt);
    return built ? <BuiltSawmill game={game} clock={clock} /> : null;
}
