"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { DoubleSide, Matrix4, Object3D, type InstancedMesh } from "three";
import { BALANCE } from "@/game/content/balance";
import { WORKERS, WORKER_IDS } from "@/game/content/workers";
import type { Mover } from "@/game/core/movement/mover";
import { AXE_MODEL, createAxeGeometry, getAxeMesh } from "@/game/core/render/characters/axeModel";
import { instancedMaterial, showInstances } from "@/game/core/render/instancing/instances";
import { SHADOW_MATERIALS } from "@/game/core/render/instancing/shadowMaterials";
import { damp, lerp } from "@/game/core/render/motion/interpolate";
import { workerInventoryId } from "@/game/features/inventory";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getForestTrees } from "@/game/features/terrain";
import type { SceneProps } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";
import type { TreeChop } from "@/game/state/gameWorld";
import { getTreeChops, isTreeChopActive } from "@/game/features/gathering/chopping";
import { createAxeTrails } from "./axeEffects";

const { chopHits, chopSeconds } = BALANCE.forest;
const TURN = Math.PI * 2;
const SPACING = TURN / chopHits;
const GRIP_RADIUS = 0.92;
const AXE_SCALE = 1.32;
const HEAD_RADIUS = GRIP_RADIUS + AXE_MODEL.head.y * AXE_SCALE;
const EDGE_ANGLE = Math.atan2(AXE_MODEL.head.front * AXE_SCALE, HEAD_RADIUS);
const OWNERS = [
    PLAYER_INVENTORY,
    ...WORKER_IDS.filter((id) => WORKERS[id].type === "lumberjack").map(workerInventoryId),
];

/** Local +Y (handle) points outwards and +Z (edge) leads each sweep. */
const axe = new Matrix4()
    .makeRotationX(Math.PI / 2)
    .multiply(new Matrix4().makeRotationY(Math.PI / 2));
axe.multiply(new Matrix4().makeScale(AXE_SCALE, AXE_SCALE, AXE_SCALE));
axe.setPosition(0, 0, GRIP_RADIUS);
const BLADES = Array.from({ length: chopHits }, (_, i) =>
    new Matrix4().makeRotationY(i * SPACING).multiply(axe),
);

interface Orbit {
    deploy: number;
    angle: number;
    effort: number;
    recoil: number;
    target: TreeChop | null;
    count: number;
}

function createOrbits() {
    const orbits = new Map<InventoryId, Orbit>();
    for (const id of OWNERS)
        orbits.set(id, { deploy: 0, angle: 0, effort: 0, recoil: 0, target: null, count: 0 });
    return orbits;
}

/** A single cut steers towards its trunk. In a cluster, widen the orbit and sweep all around. */
function poseOrbit(
    pose: Object3D,
    m: Orbit,
    mover: Mover,
    { game, clock }: SceneProps,
    dt: number,
) {
    const x = lerp(mover.prevX, mover.x, clock.alpha);
    const z = lerp(mover.prevZ, mover.z, clock.alpha);
    const cut = m.target;
    m.effort += ((cut ? 1 : 0) - m.effort) * damp(15, dt);
    m.angle += dt * lerp(3.7, TURN / chopSeconds, m.effort);
    if (cut && m.count === 1) {
        const tree = getForestTrees(game)[cut.tree];
        if (tree) {
            const hits = (cut.progress + cut.rate * clock.alpha) * chopHits;
            const desired = Math.atan2(tree.x - x, tree.z - z) - EDGE_ANGLE + hits * SPACING;
            const error = desired - m.angle;
            m.angle += (error - Math.round(error / SPACING) * SPACING) * damp(24, dt);
        }
    }
    m.angle %= TURN;
    const left = 1 - m.deploy;
    const spring = 1 + left * left * (2.8 * m.deploy - 1);
    const scale = spring * (1 + 0.11 * m.effort + m.recoil);
    m.recoil *= Math.exp(-dt * 15);
    pose.position.set(x, 1.06 + 0.12 * Math.sin(m.angle * 2) * (1 - m.effort), z);
    pose.rotation.set(0, m.angle, 0);
    pose.scale.set(scale, spring, scale);
    pose.updateMatrix();
}

/** All four sets of axes and their trails share two batches. */
export function OrbitingAxes(props: SceneProps) {
    const { game } = props;
    const axes = useRef<InstancedMesh>(null);
    const streaks = useRef<InstancedMesh>(null);
    const { material } = getAxeMesh();
    const geometry = useMemo(() => createAxeGeometry("orbit"), []);
    const trails = useMemo(() => createAxeTrails(chopHits, HEAD_RADIUS + 0.29), []);
    const orbits = useMemo(() => createOrbits(), []);
    const pose = useMemo(() => new Object3D(), []);
    const matrix = useMemo(() => new Matrix4(), []);
    useEffect(
        () => () => {
            geometry.dispose();
            trails.dispose();
        },
        [geometry, trails],
    );

    useEffect(() => {
        const kick = (id: InventoryId, force: number) => {
            const orbit = orbits.get(id);
            if (orbit) orbit.recoil = Math.max(orbit.recoil, force);
        };
        const offHit = game.events.on("treeChopHit", ({ inventory }) => kick(inventory, 0.075));
        const offFall = game.events.on("treeFelled", ({ inventory }) => kick(inventory, 0.18));
        return () => {
            offHit();
            offFall();
        };
    }, [game, orbits]);

    const draw = (id: InventoryId, mover: Mover, outside: boolean, index: number, dt: number) => {
        const m = orbits.get(id);
        if (!m || !axes.current || !streaks.current) return index;
        if (!outside && m.deploy === 0) return index;
        m.deploy = Math.min(1, Math.max(0, m.deploy + dt * (outside ? 3.5 : -6)));
        m.count = 0;
        m.target = null;
        for (const cut of getTreeChops(game)) {
            if (cut.inventory !== id || !isTreeChopActive(game, cut)) continue;
            m.count++;
            m.target = cut;
        }
        poseOrbit(pose, m, mover, props, dt);
        streaks.current.setMatrixAt(index, pose.matrix);
        let blade = index * chopHits;
        for (const local of BLADES)
            axes.current.setMatrixAt(blade++, matrix.multiplyMatrices(pose.matrix, local));
        return index + 1;
    };

    useFrame((_, delta) => {
        if (!axes.current || !streaks.current) return;
        const { player, gathering, staff } = game.world;
        const dt = Math.min(delta, 0.1);
        let count = draw(PLAYER_INVENTORY, player, gathering.axesDeployed, 0, dt);
        for (const worker of staff.workers) {
            if (worker.kind === "chopper")
                count = draw(workerInventoryId(worker.id), worker, worker.axesDeployed, count, dt);
        }
        showInstances(axes.current, count * chopHits);
        showInstances(streaks.current, count);
    });

    return (
        <>
            <instancedMesh
                name="Orbiting axes"
                ref={axes}
                args={[geometry, instancedMaterial(material), chopHits * OWNERS.length]}
                frustumCulled={false}
                castShadow
                customDepthMaterial={SHADOW_MATERIALS.instanced}
            />
            <instancedMesh
                ref={streaks}
                args={[trails, undefined, OWNERS.length]}
                frustumCulled={false}
            >
                <meshBasicMaterial
                    vertexColors
                    transparent
                    depthWrite={false}
                    toneMapped={false}
                    side={DoubleSide}
                    forceSinglePass
                />
            </instancedMesh>
        </>
    );
}
