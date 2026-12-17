"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Object3D, Vector3, type InstancedMesh } from "three";
import { MAP } from "@/game/content/map";
import { STEP_SECONDS } from "@/game/content/balance";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { showInstances } from "@/game/core/render/instancing/instances";
import { createGlint } from "@/game/core/render/models/glint";
import {
    leapSeconds,
    MADE_SECONDS,
    BATCH_GAP,
    saleFlightSeconds,
    TRANSFER_SECONDS,
} from "@/game/core/render/stacks/useStackCount";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getCount } from "../inventory";
import type { SceneProps } from "@/game/state/game";
import type { AnchorResolver, CustomerResolver } from "./TransferFx";

const BURSTS = 24;
const RAYS = 7;

/**
 * One batch for the glints on catches, loose logs, knocked-out bears, stock landing in a pile
 * (from the player or off a machine), and goods sold as they leave the shelf and as they land.
 */
export function RewardSparks({
    game,
    clock,
    resolveAnchor,
    resolveCustomer,
}: SceneProps & { resolveAnchor: AnchorResolver; resolveCustomer: CustomerResolver }) {
    const glints = useRef<InstancedMesh>(null);
    const glint = useMemo(() => createGlint(), []);
    const pose = useMemo(() => new Object3D(), []);
    const bursts = useRef(
        Array.from({ length: BURSTS }, () => ({ at: -Infinity, position: new Vector3(), size: 1 })),
    );
    useEffect(() => () => glint.dispose(), [glint]);
    useEffect(() => {
        let next = 0;
        const claim = (delay: number, size: number) => {
            const burst = bursts.current[next];
            next = (next + 1) % BURSTS;
            if (burst) {
                burst.at = game.world.time + delay;
                burst.size = size;
            }
            return burst;
        };
        const pickup = game.events.on("lootPickedUp", ({ x, z }) => {
            claim(0, 1)?.position.set(x, 0.3, z);
        });
        const caught = game.events.on("resourceGathered", ({ spot, inventory, amount }) => {
            const { x, z } = GATHER_SPOTS[spot].source;
            claim(0.16, 1.15)?.position.set(x - 0.6, 1.6, z);
            const landing = claim(leapSeconds(amount - 1), amount > 1 ? 1.5 : 0.85);
            if (landing && !resolveAnchor(inventory, "fish", landing.position))
                landing.at = -Infinity;
        });
        const unload = game.events.on("resourceTransferred", ({ from, to, resource }) => {
            if (from !== PLAYER_INVENTORY) return;
            const burst = claim(TRANSFER_SECONDS, resource === "log" ? 0.8 : 0.62);
            if (burst && !resolveAnchor(to, resource, burst.position)) burst.at = -Infinity;
        });
        // A sale sparkles where it lifts off the shelf, and every unit as it lands on the back.
        const sold = game.events.on(
            "saleCompleted",
            ({ from, customerSlot, resource, quantity }) => {
                const liftOff = claim(0, 0.55);
                const shelf = getCount(game.store.getState(), from, resource) + quantity;
                if (liftOff && !resolveAnchor(from, resource, liftOff.position, shelf))
                    liftOff.at = -Infinity;
                for (let i = 0; i < quantity; i++) {
                    const seconds = saleFlightSeconds(i);
                    const burst = claim(seconds, i === quantity - 1 ? 0.8 : 0.6);
                    const landsAt = game.world.time + seconds;
                    if (burst && !resolveCustomer(customerSlot, resource, landsAt, burst.position))
                        burst.at = -Infinity;
                }
            },
        );
        const knocked = game.events.on("bearKnockedOut", ({ x, z }) => {
            claim(0, 1.2)?.position.set(x, 0.7, z);
        });
        const tapped = game.events.on("batchTapped", ({ building, hit }) => {
            if (!hit) return;
            const { x, z } = MAP[building].center;
            claim(0, 1.3)?.position.set(x, 1.6, z);
        });
        const made = game.events.on("productionFinished", ({ inventory, resource, amount }) => {
            const burst = claim(MADE_SECONDS + BATCH_GAP * (amount - 1), amount > 1 ? 1.24 : 0.8);
            if (burst && !resolveAnchor(inventory, resource, burst.position)) burst.at = -Infinity;
        });
        return () => {
            tapped();
            knocked();
            made();
            pickup();
            caught();
            unload();
            sold();
        };
    }, [game, resolveAnchor, resolveCustomer]);
    useFrame(({ camera }) => {
        const stars = glints.current;
        if (!stars) return;
        let sparkle = 0;
        const now = game.world.time + clock.alpha * STEP_SECONDS;
        for (const burst of bursts.current) {
            const t = (now - burst.at) / 0.38;
            if (t < 0 || t >= 1) continue;
            for (let i = 0; i < RAYS; i++) {
                const angle = (i * Math.PI * 2) / RAYS + burst.at;
                const radius = Math.sqrt(t) * (1 + (i % 2) * 0.4) * burst.size;
                pose.position.set(
                    burst.position.x + Math.sin(angle) * radius,
                    burst.position.y +
                        0.35 +
                        Math.sin(t * 2.5) * (0.7 + (i % 3) * 0.38) * burst.size,
                    burst.position.z + Math.cos(angle) * radius,
                );
                pose.quaternion.copy(camera.quaternion);
                pose.rotateZ(t * 1.4);
                pose.scale.setScalar(0.34 * burst.size * (1 - t * t));
                pose.updateMatrix();
                stars.setMatrixAt(sparkle++, pose.matrix);
            }
        }
        showInstances(stars, sparkle);
    });
    return (
        <instancedMesh
            name="Reward glints"
            ref={glints}
            args={[glint, undefined, BURSTS * RAYS]}
            frustumCulled={false}
        >
            <meshBasicMaterial vertexColors toneMapped={false} />
        </instancedMesh>
    );
}
