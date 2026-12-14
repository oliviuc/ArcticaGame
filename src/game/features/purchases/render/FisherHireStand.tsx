"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    Color,
    MeshBasicMaterial,
    MeshStandardMaterial,
    Object3D,
    type Group,
    type InstancedMesh,
} from "three";
import { BALANCE } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { WORKER_IDS, WORKERS } from "@/game/content/workers";
import { animatePop, createPop } from "@/game/core/render/motion/popWhenBuilt";
import { isPurchaseAvailable } from "@/game/features/purchases";
import { getWorkerEntity, isWorkerHired } from "@/game/features/staff";
import type { Game, SceneProps } from "@/game/state/game";
import { createFisherStandGeometry, createLampGeometry, STAND } from "./fisherStandGeometry";

/** The stand is drawn this much bigger than its sizes (`STAND`), to read as a landmark. */
const STAND_SCALE = 1.25;
/** A lamp dark and lit, and how it swells as it lights (settling over `seconds`). */
const LAMP = { off: "#57463a", on: "#ffc21a", swell: 1.7, seconds: 0.6, breathe: 0.08 } as const;

const scratch = { pose: new Object3D(), color: new Color() };

/** The fishermen in hiring order: one lamp each. */
const FISHERMEN = WORKER_IDS.filter((id) => WORKERS[id].type === "fisherman");

/** Hired and down on the snow: a lamp lights as its fisherman lands. */
function hasLanded(game: Game, worker: (typeof FISHERMEN)[number]): boolean {
    if (!isWorkerHired(game.store.getState(), worker)) return false;
    const entity = getWorkerEntity(game, worker);
    return !(entity?.phase === "arriving" && entity.timer < BALANCE.hiring.landSeconds);
}

/**
 * The fishermen's hire stop behind their pay plate: it pops up with the first plate, and stays
 * with a lamp lit for every fisherman hired.
 */
export function FisherHireStand({ game }: SceneProps) {
    const parts = useMemo(
        () => ({
            stand: createFisherStandGeometry(),
            wood: new MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.85,
                flatShading: true,
            }),
            lamp: createLampGeometry(),
            light: new MeshBasicMaterial({ toneMapped: false }),
        }),
        [],
    );
    useEffect(
        () => () => {
            parts.stand.dispose();
            parts.wood.dispose();
            parts.lamp.dispose();
            parts.light.dispose();
        },
        [parts],
    );
    const group = useRef<Group>(null);
    const lamps = useRef<InstancedMesh>(null);
    const pop = useMemo(() => createPop(), []);
    /** Each lamp: -1 dark, else how long it has been lit. */
    const lit = useRef<number[] | null>(null);

    useFrame(({ clock }, delta) => {
        const g = group.current;
        const mesh = lamps.current;
        if (!g || !mesh) return;
        const state = game.store.getState();
        const [first] = FISHERMEN;
        const shown =
            isPurchaseAvailable(state, "fisherman_1") ||
            (first !== undefined && isWorkerHired(state, first));
        // Lamps already lit when the game loads don't swell.
        const loading = lit.current === null;
        const ages = (lit.current ??= FISHERMEN.map(() => -1));
        animatePop(g, shown, pop, delta, loading);
        if (!shown) return;
        const { pose, color } = scratch;
        for (let i = 0; i < FISHERMEN.length; i++) {
            const worker = FISHERMEN[i];
            const on = worker !== undefined && hasLanded(game, worker);
            let age = ages[i] ?? -1;
            if (!on) age = -1;
            else if (age < 0) age = loading ? LAMP.seconds : 0;
            else age += delta;
            ages[i] = age;
            const swell = age >= 0 ? Math.max(0, 1 - age / LAMP.seconds) : 0;
            const breathe = on ? LAMP.breathe * Math.sin(clock.elapsedTime * 3 + i * 2) : 0;
            pose.position.set(STAND.lampX[i] ?? 0, STAND.lampY, 0);
            pose.rotation.y = on ? clock.elapsedTime * 0.8 + i : 0;
            pose.scale.setScalar((on ? 1.35 : 0.9) + LAMP.swell * swell * swell + breathe);
            pose.updateMatrix();
            mesh.setMatrixAt(i, pose.matrix);
            mesh.setColorAt(i, color.set(on ? LAMP.on : LAMP.off));
        }
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });

    const { x, z } = MAP.fisherStop.stand;
    return (
        <group position={[x, 0, z]} scale={STAND_SCALE}>
            <group ref={group} name="Fisher hire stand" visible={false}>
                <mesh geometry={parts.stand} material={parts.wood} castShadow receiveShadow />
                <instancedMesh
                    ref={lamps}
                    args={[parts.lamp, parts.light, FISHERMEN.length]}
                    frustumCulled={false}
                />
            </group>
        </group>
    );
}
