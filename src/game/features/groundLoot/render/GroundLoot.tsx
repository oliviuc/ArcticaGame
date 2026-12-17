"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type Ref } from "react";
import { Object3D, type InstancedMesh } from "three";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { distanceSq } from "@/game/core/math/vec2";
import { instancedMaterial, showInstances } from "@/game/core/render/instancing/instances";
import { SHADOW_MATERIALS } from "@/game/core/render/instancing/shadowMaterials";
import { getIngotMesh, getMeatMesh } from "@/game/core/render/models/goodsModels";
import { getLogMesh } from "@/game/core/render/models/logModel";
import type { PropMesh } from "@/game/core/render/models/models";
import { MAX_TREES } from "@/game/features/terrain";
import type { Game, SceneProps } from "@/game/state/game";
import type { LootResource } from "@/game/state/gameWorld";
import { getGroundLoot } from "../groundLoot";

const { lifetime, settle } = BALANCE.groundLoot;

/** How each good lies on the snow: its model, size, how high it bursts and how many are drawn. */
const LOOT_VISUALS: Record<
    LootResource,
    { mesh: () => PropMesh; scale: number; burst: number; tumble: number; capacity: number }
> = {
    log: { mesh: getLogMesh, scale: 1, burst: 7.6, tumble: 1, capacity: MAX_TREES * 3 },
    meat: { mesh: getMeatMesh, scale: 1.15, burst: 4.2, tumble: 1.5, capacity: 64 },
    metal: { mesh: getIngotMesh, scale: 1.15, burst: 3.6, tumble: 1.5, capacity: 64 },
};
/** Pieces farther than this from the player aren't drawn. */
const DRAW_RANGE = 28;
/** Seconds before expiring that a piece starts to fade out by shrinking. */
const SHRINK = 0.45;
/** Seconds before expiring that it starts to pulse, a hint it is about to go. */
const WARN = 4;

/** Scratch for drawing a frame, built once per mount so a frame allocates nothing. */
interface LootScratch {
    readonly pose: Object3D;
    readonly counts: Record<LootResource, number>;
}

/** Poses every piece on the snow for this frame (`now`: simulation time between steps). */
function drawLoot(
    game: Game,
    now: number,
    logs: InstancedMesh,
    meats: InstancedMesh,
    metals: InstancedMesh,
    { pose, counts }: LootScratch,
): void {
    const player = game.world.player;
    counts.log = counts.meat = counts.metal = 0;
    for (const item of getGroundLoot(game)) {
        const mesh = item.resource === "log" ? logs : item.resource === "meat" ? meats : metals;
        const visual = LOOT_VISUALS[item.resource];
        if (counts[item.resource] >= visual.capacity) continue;
        if (distanceSq(player.x, player.z, item.x, item.z) > DRAW_RANGE * DRAW_RANGE) continue;
        const age = now - item.at;
        const t = Math.min(1, Math.max(0, age / settle));
        const landed = age - settle;
        const remaining = lifetime - age;
        // Two little hops after landing, then still.
        const bounce = landed < 0 ? 0 : Math.abs(Math.sin(landed * 14)) * Math.exp(-landed * 7);
        const squash = landed >= 0 ? 0.3 * Math.exp(-landed * 19) : 0;
        const pulse = remaining < WARN ? 0.94 + 0.06 * Math.cos(remaining * 11) : 1;
        const size = visual.scale * pulse * Math.min(1, Math.max(0, remaining / SHRINK));
        // Each piece settles at its own angle, so a pile looks dropped, not placed.
        const twist = Math.sin(item.heading * 7.3) * 0.7;
        const spin = (1 - t) * Math.PI * 2 * visual.tumble;
        pose.position.set(
            item.fromX + (item.x - item.fromX) * t,
            item.fromY * (1 - t) + visual.burst * t * (1 - t) + bounce * 0.5,
            item.fromZ + (item.z - item.fromZ) * t,
        );
        pose.rotation.set(spin, item.heading + twist + spin * 0.4, bounce * 0.4, "YXZ");
        pose.scale.set(size * (1 + squash * 0.3), size * (1 - squash), size * (1 + squash * 0.3));
        pose.updateMatrix();
        mesh.setMatrixAt(counts[item.resource]++, pose.matrix);
    }
    showInstances(logs, counts.log);
    showInstances(meats, counts.meat);
    showInstances(metals, counts.metal);
}

/**
 * Goods on the snow: they burst out of the trunk, bear or rock in a tumbling arc, bounce twice
 * with a squash, and then lie still on the snow like the real thing, until they fly into the
 * player's bag (or shrink away when they expire). One instanced draw per good, shadows included.
 */
export function GroundLoot({ game, clock }: SceneProps) {
    const log = useRef<InstancedMesh>(null);
    const meat = useRef<InstancedMesh>(null);
    const metal = useRef<InstancedMesh>(null);
    const scratch = useMemo(
        (): LootScratch => ({ pose: new Object3D(), counts: { log: 0, meat: 0, metal: 0 } }),
        [],
    );

    useFrame(() => {
        if (!log.current || !meat.current || !metal.current) return;
        const now = game.world.time + clock.alpha * STEP_SECONDS;
        drawLoot(game, now, log.current, meat.current, metal.current, scratch);
    });

    return (
        <>
            <LootMesh name="Loose logs" resource="log" ref={log} />
            <LootMesh name="Loose meat" resource="meat" ref={meat} />
            <LootMesh name="Loose metal" resource="metal" ref={metal} />
        </>
    );
}

function LootMesh({
    name,
    resource,
    ref,
}: {
    name: string;
    resource: LootResource;
    ref: Ref<InstancedMesh>;
}) {
    const visual = LOOT_VISUALS[resource];
    const { geometry, material } = visual.mesh();
    return (
        <instancedMesh
            name={name}
            ref={ref}
            args={[geometry, instancedMaterial(material), visual.capacity]}
            frustumCulled={false}
            castShadow
            receiveShadow
            customDepthMaterial={SHADOW_MATERIALS.instanced}
        />
    );
}
