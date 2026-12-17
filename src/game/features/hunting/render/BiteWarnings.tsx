"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    CircleGeometry,
    Color,
    CylinderGeometry,
    Object3D,
    RingGeometry,
    SphereGeometry,
    type InstancedMesh,
} from "three";
import { BALANCE, STEP_SECONDS } from "@/game/content/balance";
import { GROUND_MARKER } from "@/game/core/render/ground/groundMarkers";
import { showInstances } from "@/game/core/render/instancing/instances";
import { lerp } from "@/game/core/render/motion/interpolate";
import { popScale } from "@/game/core/render/motion/popIn";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";
import { getBears, MAX_BEARS } from "@/game/features/hunting";
import type { SceneProps } from "@/game/state/game";
import { BEAR_HEIGHTS } from "./bearMoves";

const { biteSeconds, bearRadius, biteLand } = BALANCE.hunting;
const WHITE = new Color("#ffffff");

/**
 * The warning before a pounce. The ring is where the pounce reaches: whoever's middle is inside
 * it when it fills gets bitten.
 */
const WARNING = {
    radius: bearRadius + biteLand + BALANCE.player.radius,
    edge: new Color("#ff2338"),
    fill: new Color("#ff3b30"),
    fillOpacity: 0.34,
    /** The last share of the wind-up blinks. */
    blinkFrom: 0.62,
    blinkRate: 34,
    /** The "!" over a bear: amber as it notices the player, red and bouncing as it rears up. */
    noticed: new Color("#ffc61a"),
    rearing: new Color("#ff2338"),
    noticeSeconds: 0.75,
    popSeconds: 0.28,
    markY: BEAR_HEIGHTS.bar + 0.95,
    markSize: 1.25,
} as const;

function createMark() {
    return mergeParts([
        placePart(new CylinderGeometry(0.2, 0.1, 0.66, 8), "#ffffff", 0, 0.55, 0),
        placePart(new SphereGeometry(0.13, 8, 6), "#ffffff", 0, 0, 0),
    ]);
}

/**
 * What tells the player a bear is about to pounce, in time to get clear: a red ring on the snow
 * around it, filling from the middle as it rears up and blinking at the end, and a "!" over its
 * head from the moment it notices them. Three instanced draw calls, none while no bear is after
 * the player.
 */
export function BiteWarnings({ game, clock }: SceneProps) {
    const edges = useRef<InstancedMesh>(null);
    const fills = useRef<InstancedMesh>(null);
    const marks = useRef<InstancedMesh>(null);
    const look = useMemo(
        () => ({
            edge: new RingGeometry(0.955, 1, 56).rotateX(-Math.PI / 2),
            fill: new CircleGeometry(1, 48).rotateX(-Math.PI / 2),
            mark: createMark(),
        }),
        [],
    );
    useEffect(
        () => () => {
            look.edge.dispose();
            look.fill.dispose();
            look.mark.dispose();
        },
        [look],
    );
    const pose = useMemo(() => new Object3D(), []);
    const tint = useMemo(() => new Color(), []);
    // When each bear started going for the player (mutated every frame: a ref).
    const noticedAt = useRef(new Float64Array(MAX_BEARS).fill(Number.NEGATIVE_INFINITY));
    const wasChasing = useRef(new Uint8Array(MAX_BEARS));

    useFrame(() => {
        const edge = edges.current;
        const fill = fills.current;
        const mark = marks.current;
        if (!edge || !fill || !mark) return;
        const world = game.world.hunting;
        const now = game.world.time + clock.alpha * STEP_SECONDS;
        const count = getBears(game).length;
        let rings = 0;
        let shown = 0;
        for (let i = 0; i < count; i++) {
            const chasing = world.health[i] !== 0 && world.chasing[i] === 1;
            if (chasing && wasChasing.current[i] === 0) noticedAt.current[i] = now;
            wasChasing.current[i] = chasing ? 1 : 0;
            if (!chasing) continue;
            const windUp = (world.bite[i] ?? 0) / biteSeconds;
            const noticed = now - (noticedAt.current[i] ?? 0);
            if (windUp <= 0 && noticed >= WARNING.noticeSeconds) continue;
            const x = lerp(world.prevX[i] ?? 0, world.x[i] ?? 0, clock.alpha);
            const z = lerp(world.prevZ[i] ?? 0, world.z[i] ?? 0, clock.alpha);
            const blink =
                windUp > WARNING.blinkFrom ? 0.5 + 0.5 * Math.sin(now * WARNING.blinkRate) : 0;

            pose.rotation.set(0, 0, 0);
            pose.position.set(x, WARNING.markY + 0.12 * Math.sin(now * 9), z);
            const pop = popScale(Math.min(1, noticed / WARNING.popSeconds));
            const size = WARNING.markSize * pop * (windUp > 0 ? 1.15 + 0.3 * blink : 1);
            pose.scale.set(size, size, size);
            pose.updateMatrix();
            mark.setMatrixAt(shown, pose.matrix);
            mark.setColorAt(shown++, windUp > 0 ? WARNING.rearing : WARNING.noticed);
            if (windUp <= 0) continue;

            // Springs out to its full size at once (the reach never changes), then fills.
            const out = WARNING.radius * popScale(Math.min(1, windUp * 5));
            pose.position.set(x, GROUND_MARKER.height.ring, z);
            pose.scale.set(out, 1, out);
            pose.updateMatrix();
            edge.setMatrixAt(rings, pose.matrix);
            edge.setColorAt(rings, tint.copy(WARNING.edge).lerp(WHITE, blink * 0.75));
            const filled = out * Math.sqrt(Math.min(1, windUp));
            pose.position.setY(GROUND_MARKER.height.ring - 0.005);
            pose.scale.set(filled, 1, filled);
            pose.updateMatrix();
            fill.setMatrixAt(rings, pose.matrix);
            fill.setColorAt(rings++, tint.copy(WARNING.fill).lerp(WHITE, blink * 0.5));
        }
        showInstances(edge, rings);
        showInstances(fill, rings);
        showInstances(mark, shown);
        if (rings > 0) {
            if (edge.instanceColor) edge.instanceColor.needsUpdate = true;
            if (fill.instanceColor) fill.instanceColor.needsUpdate = true;
        }
        if (shown > 0 && mark.instanceColor) mark.instanceColor.needsUpdate = true;
    });

    return (
        <>
            <instancedMesh
                ref={fills}
                args={[look.fill, undefined, MAX_BEARS]}
                frustumCulled={false}
                renderOrder={GROUND_MARKER.renderOrder.ringBase}
            >
                <meshBasicMaterial
                    transparent
                    opacity={WARNING.fillOpacity}
                    depthWrite={false}
                    toneMapped={false}
                />
            </instancedMesh>
            <instancedMesh
                name="BiteWarnings"
                ref={edges}
                args={[look.edge, undefined, MAX_BEARS]}
                frustumCulled={false}
                renderOrder={GROUND_MARKER.renderOrder.ringFill}
            >
                <meshBasicMaterial transparent depthWrite={false} toneMapped={false} />
            </instancedMesh>
            <instancedMesh
                ref={marks}
                args={[look.mark, undefined, MAX_BEARS]}
                frustumCulled={false}
            >
                <meshBasicMaterial vertexColors toneMapped={false} />
            </instancedMesh>
        </>
    );
}
