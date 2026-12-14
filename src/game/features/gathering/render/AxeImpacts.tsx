"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Object3D, type Group, type InstancedMesh } from "three";
import { STEP_SECONDS } from "@/game/content/balance";
import { formatNumber } from "@/game/core/i18n/i18n";
import { showInstances } from "@/game/core/render/instancing/instances";
import { WorldLabel } from "@/game/core/render/labels/WorldLabel";
import { lerp } from "@/game/core/render/motion/interpolate";
import { SEE_THROUGH_RENDER_ORDER } from "@/game/core/render/seeThrough/seeThrough";
import { ResourceIcon } from "@/game/core/ui/ResourceIcon";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getForestTrees } from "@/game/features/terrain";
import type { SceneProps } from "@/game/state/game";
import type { GameEvents } from "@/game/state/gameEvents";
import { createAxeFlash } from "./axeEffects";

const FLASH_SECONDS = 0.19;
const TALLY_SECONDS = 1.1;
const FLASH_COUNT = 20;

/** Every trunk gets its own flash, but rapid player rewards bounce one running total. */
export function AxeImpacts({ game, clock }: SceneProps) {
    const sparks = useRef<InstancedMesh>(null);
    const reward = useRef<Group>(null);
    const label = useRef<HTMLDivElement>(null);
    const text = useRef<HTMLSpanElement>(null);
    const tally = useRef({ age: TALLY_SECONDS, logs: 0, dirty: false });
    const flash = useMemo(() => createAxeFlash(), []);
    const pose = useMemo(() => new Object3D(), []);
    const impacts = useRef(
        Array.from({ length: FLASH_COUNT }, () => ({
            at: -Infinity,
            x: 0,
            z: 0,
            angle: 0,
            size: 0,
        })),
    );
    useEffect(() => () => flash.dispose(), [flash]);

    useEffect(() => {
        let next = 0;
        const hit = ({ tree, fromX, fromZ }: GameEvents["treeChopHit"], size: number) => {
            const t = getForestTrees(game)[tree];
            const slot = impacts.current[next];
            if (!t || !slot) return;
            next = (next + 1) % impacts.current.length;
            const dx = fromX - t.x;
            const dz = fromZ - t.z;
            const distance = Math.hypot(dx, dz) || 1;
            const near = Math.min(0.75 * t.size, Math.max(0, distance - 1.45)) / distance;
            slot.x = t.x + dx * near;
            slot.z = t.z + dz * near;
            slot.angle = Math.atan2(dx, dz);
            slot.at = game.world.time;
            slot.size = size;
        };
        const rewardLogs = (amount: number) => {
            if (!amount) return;
            const total = tally.current;
            total.logs = amount + (total.age < TALLY_SECONDS ? total.logs : 0);
            total.age = 0;
            total.dirty = true;
        };
        const offHit = game.events.on("treeChopHit", (event) => hit(event, 0.9));
        const offFall = game.events.on("treeFelled", (event) => {
            hit(event, 1.45);
            if (event.inventory === PLAYER_INVENTORY) rewardLogs(event.amount);
        });
        const offPickup = game.events.on("logPickedUp", () => rewardLogs(1));
        return () => {
            offHit();
            offFall();
            offPickup();
        };
    }, [game]);

    useFrame(({ camera }, delta) => {
        if (!sparks.current) return;
        let count = 0;
        for (const impact of impacts.current) {
            const t = (game.world.time + clock.alpha * STEP_SECONDS - impact.at) / FLASH_SECONDS;
            if (t >= 1) continue;
            pose.position.set(impact.x, 1 + t * 0.35, impact.z);
            pose.quaternion.copy(camera.quaternion);
            pose.rotateZ(impact.angle + t * 0.32);
            pose.scale.setScalar(impact.size * (0.7 + Math.sin(t * Math.PI) * 0.55) * (1 - t * t));
            pose.updateMatrix();
            sparks.current.setMatrixAt(count++, pose.matrix);
        }
        showInstances(sparks.current, count);

        const total = tally.current;
        if (!reward.current || !text.current || !label.current || total.age >= TALLY_SECONDS)
            return;
        if (total.dirty) {
            text.current.textContent = "+" + formatNumber(total.logs);
            total.dirty = false;
        }
        const t = total.age / TALLY_SECONDS;
        const bounce = 1 - Math.exp(-t * 12) * Math.cos(t * 24);
        const p = game.world.player;
        reward.current.position.set(
            lerp(p.prevX, p.x, clock.alpha),
            4.8 + t * 1.8,
            lerp(p.prevZ, p.z, clock.alpha) - 1.6,
        );
        label.current.style.transform =
            "scale(" + (0.6 + 0.4 * bounce + Math.min(total.logs, 10) * 0.035) + ")";
        label.current.style.opacity = String(Math.min(1, (1 - t) * 4));
        total.age += delta;
    });

    return (
        <>
            <instancedMesh
                name="Axe impacts"
                ref={sparks}
                args={[flash, undefined, FLASH_COUNT]}
                frustumCulled={false}
                renderOrder={SEE_THROUGH_RENDER_ORDER.contents + 1}
            >
                <meshBasicMaterial
                    vertexColors
                    transparent
                    depthTest={false}
                    depthWrite={false}
                    toneMapped={false}
                />
            </instancedMesh>
            <group ref={reward}>
                <WorldLabel
                    y={0}
                    zRange={[40, 31]}
                    isVisible={() => tally.current.age < TALLY_SECONDS}
                >
                    <div ref={label} className="log-tally">
                        <ResourceIcon resource="log" />
                        <span ref={text} />
                    </div>
                </WorldLabel>
            </group>
        </>
    );
}
