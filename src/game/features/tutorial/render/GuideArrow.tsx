"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
    Color,
    GreaterDepth,
    Group,
    InstancedMesh,
    Matrix4,
    Mesh,
    MeshBasicMaterial,
    MeshStandardMaterial,
    Quaternion,
    Vector3,
} from "three";
import type { Point } from "@/game/core/math/vec2";
import { GROUND_MARKER } from "@/game/core/render/ground/groundMarkers";
import { interpolateMover, type GroundPose } from "@/game/core/render/motion/interpolate";
import { marketLaneEntrance } from "@/game/content/buildings";
import { getBoothPoints } from "@/game/features/marketplace";
import { getMapLevel } from "@/game/features/terrain";
import { getPlayerFishingSpot } from "@/game/features/gathering";
import { getTutorialTarget, viaGate } from "@/game/features/tutorial";
import { isMapTransitionPlaying } from "@/game/features/terrain";
import { SHADOW_MATERIALS } from "@/game/core/render/instancing/shadowMaterials";
import type { SceneProps } from "@/game/state/game";
import { createChevronGeometry, createMarkerGeometry, createPulseGeometry } from "./guideShapes";

/** The scene is lit brightly, so the gold is deep to stay gold; the edges are darker to read as chunky. */
const COLORS = { gold: "#f5a000", shine: "#fff0a0", glow: "#ff8a00", edge: "#c06a20" } as const;
/** How strongly the trail shows where something (a counter, a wall) stands in front of it. */
const GHOST_OPACITY = 0.45;
/** Hide the guide once the player is this close to the target. */
const ARRIVED_DISTANCE = 0.85;
const ENTRANCES = { 1: marketLaneEntrance(1), 2: marketLaneEntrance(2) };

/**
 * The trail of chevrons on the snow from the player towards the target, flowing forward with a
 * shine running along it. Distances in metres from the player; it stops short of the target and
 * never runs longer than `maxLength`, so it shows the way rather than drawing the whole route.
 */
const TRAIL = {
    count: 7,
    start: 1.15,
    spacing: 0.92,
    maxLength: 7,
    /** Stops this far before the target, where the bouncing arrow takes over. */
    stopShort: 1.2,
    /** Metres per second the chevrons flow forward. */
    speed: 2.2,
    /** Each chevron grows in over this distance at the start and shrinks away at the end. */
    fade: 0.8,
    size: 0.77,
    /** The shine: how tightly it is packed along the trail, how fast it runs, how much it lifts and swells a chevron. */
    shine: { density: 1.6, speed: 7, hop: 0.1, swell: 0.22 },
} as const;

/** The arrow over the target: bounces (squashing as it lands) and spins; rings pulse out below. */
const MARKER = {
    height: 2.4,
    bounce: 0.55,
    bounceSpeed: 3.2,
    turnSpeed: 2.4,
    squash: 0.2,
    rings: 2,
    ringRadius: [0.5, 1.8] as const,
    ringSpeed: 0.8,
} as const;

const scratch = {
    matrix: new Matrix4(),
    position: new Vector3(),
    quaternion: new Quaternion(),
    scale: new Vector3(),
    up: new Vector3(0, 1, 0),
    color: new Color(),
    gold: new Color(COLORS.gold),
    shine: new Color(COLORS.shine),
};

function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0), 1);
    return t * t * (3 - 2 * t);
}

/**
 * Lays the chevrons from (px, pz) along `heading`, `length` metres long, flowing forward with
 * `time`. A chevron outside the trail is hidden (zero scale).
 */
function placeTrail(
    mesh: InstancedMesh,
    px: number,
    pz: number,
    heading: number,
    length: number,
    time: number,
): void {
    const { matrix, position, quaternion, scale, up, color, gold, shine } = scratch;
    quaternion.setFromAxisAngle(up, heading);
    const flow = (time * TRAIL.speed) % TRAIL.spacing;
    const dx = Math.sin(heading);
    const dz = Math.cos(heading);
    for (let i = 0; i < TRAIL.count; i++) {
        const along = TRAIL.start + i * TRAIL.spacing + flow;
        const fade =
            along > length
                ? 0
                : smoothstep(TRAIL.start, TRAIL.start + TRAIL.fade, along) *
                  smoothstep(length, length - TRAIL.fade, along);
        const wave = Math.sin(along * TRAIL.shine.density - time * TRAIL.shine.speed);
        const lit = Math.max(wave, 0) ** 4;
        position.set(
            px + dx * along,
            GROUND_MARKER.height.guide + lit * TRAIL.shine.hop,
            pz + dz * along,
        );
        scale.setScalar(TRAIL.size * fade * (1 + lit * TRAIL.shine.swell));
        mesh.setMatrixAt(i, matrix.compose(position, quaternion, scale));
        mesh.setColorAt(i, color.copy(gold).lerp(shine, lit));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

/** Bounces and spins the arrow over `target`, and sends the rings out from under it. */
function placeMarker(
    marker: Group,
    rings: readonly Mesh<never, MeshBasicMaterial>[],
    target: Point,
    time: number,
): void {
    const bounce = Math.abs(Math.sin(time * MARKER.bounceSpeed));
    // Squashed flat for a moment each time it lands, stretched a little as it springs up.
    const squash = MARKER.squash * Math.exp(-bounce * 10);
    marker.position.set(target.x, MARKER.height + bounce * MARKER.bounce, target.z);
    marker.rotation.y = Math.sin(time * MARKER.turnSpeed) * 0.55;
    marker.scale.set(1 + squash, 1 - squash, 1 + squash);
    const [from, to] = MARKER.ringRadius;
    rings.forEach((ring, k) => {
        const age = (time * MARKER.ringSpeed + k / MARKER.rings) % 1;
        ring.position.set(target.x, GROUND_MARKER.height.guide, target.z);
        ring.scale.setScalar(from + (to - from) * age);
        ring.material.opacity = 0.85 * (1 - age) * smoothstep(0, 0.15, age);
    });
}

interface Guide {
    readonly trail: InstancedMesh;
    /** The trail again, only where it is hidden, so it reads through the market's woodwork. */
    readonly ghost: InstancedMesh;
    readonly marker: Group;
    readonly rings: readonly Mesh<never, MeshBasicMaterial>[];
    dispose(): void;
}

function createGuide(): Guide {
    const glossy = {
        roughness: 0.35,
        emissive: COLORS.glow,
        emissiveIntensity: 0.2,
    } as const;
    // Tinted per chevron by the shine: the top takes the tint as is, the edges darker.
    const trail = new InstancedMesh(
        createChevronGeometry(),
        [
            new MeshStandardMaterial({ color: "#ffffff", ...glossy }),
            new MeshStandardMaterial({ color: COLORS.edge, ...glossy }),
        ],
        TRAIL.count,
    );
    trail.castShadow = true;
    trail.customDepthMaterial = SHADOW_MATERIALS.tinted;
    // It moves with the player; its bounds would be measured at the origin.
    trail.frustumCulled = false;
    trail.setColorAt(0, scratch.gold);
    const ghost = new InstancedMesh(
        trail.geometry,
        new MeshBasicMaterial({
            color: COLORS.shine,
            transparent: true,
            opacity: GHOST_OPACITY,
            depthFunc: GreaterDepth,
            depthWrite: false,
            toneMapped: false,
        }),
        TRAIL.count,
    );
    // The same chevrons: one set of places for both.
    ghost.instanceMatrix = trail.instanceMatrix;
    ghost.renderOrder = GROUND_MARKER.renderOrder.guide;
    ghost.frustumCulled = false;

    const marker = new Group();
    const arrow = new Mesh(createMarkerGeometry(), [
        new MeshStandardMaterial({ color: COLORS.gold, ...glossy }),
        new MeshStandardMaterial({ color: COLORS.edge, ...glossy }),
    ]);
    arrow.castShadow = true;
    marker.add(arrow);

    const pulse = createPulseGeometry();
    const rings = Array.from({ length: MARKER.rings }, () => {
        const ring = new Mesh(
            pulse,
            new MeshBasicMaterial({
                color: COLORS.gold,
                transparent: true,
                // Flat on the ground where to go: shown over whatever stands there.
                depthTest: false,
                depthWrite: false,
                toneMapped: false,
            }),
        ) as Mesh<never, MeshBasicMaterial>;
        ring.renderOrder = GROUND_MARKER.renderOrder.guide;
        return ring;
    });

    return {
        trail,
        ghost,
        marker,
        rings,
        dispose() {
            trail.geometry.dispose();
            for (const material of trail.material) material.dispose();
            trail.dispose();
            ghost.material.dispose();
            ghost.dispose();
            arrow.geometry.dispose();
            for (const material of arrow.material) material.dispose();
            pulse.dispose();
            for (const ring of rings) ring.material.dispose();
        },
    };
}

/** Shows the arrow over `target` and the trail towards it, or hides everything. */
function updateGuide(guide: Guide, target: Point | null, px: number, pz: number, time: number) {
    const distance = target ? Math.hypot(target.x - px, target.z - pz) : 0;
    const show = target !== null && distance > ARRIVED_DISTANCE;
    const length = Math.min(distance - TRAIL.stopShort, TRAIL.maxLength);
    guide.marker.visible = show;
    for (const ring of guide.rings) ring.visible = show;
    guide.trail.visible = show && length > TRAIL.start + TRAIL.fade;
    guide.ghost.visible = guide.trail.visible;
    if (!target || !show) return;
    placeMarker(guide.marker, guide.rings, target, time);
    if (guide.trail.visible) {
        const heading = Math.atan2(target.x - px, target.z - pz);
        placeTrail(guide.trail, px, pz, heading, length, time);
    }
}

/**
 * The tutorial's trail of chunky chevrons flowing from the player's
 * feet towards where to go next, with a shine running along it, and a bouncing, rocking arrow
 * over the spot with rings pulsing out under it. Gone once the tutorial is done, and while the
 * map grows.
 */
export function GuideArrow({ game, clock }: SceneProps) {
    const player = useMemo<GroundPose>(() => ({ x: 0, z: 0, heading: 0 }), []);
    const guide = useMemo(() => createGuide(), []);
    useEffect(() => () => guide.dispose(), [guide]);

    useFrame(({ clock: time }) => {
        // Nothing to point at while the map grows: what it points at is still springing up.
        const target =
            getPlayerFishingSpot(game) || isMapTransitionPlaying(game, clock.alpha)
                ? null
                : getTutorialTarget(game);
        const { x, z } = interpolateMover(game.world.player, clock.alpha, player);
        const level = getMapLevel(game.store.getState());
        const entry = ENTRANCES[level];
        // Guide players around the solid back wall, into the open end of the counter.
        const entering =
            target === getBoothPoints(level, "booth_1").operator &&
            x < entry.x + 0.3 &&
            Math.abs(z - entry.z) > 0.4;
        const routed = level === 2 && target ? viaGate(player, target) : target;
        updateGuide(guide, entering && routed === target ? entry : routed, x, z, time.elapsedTime);
    });

    return (
        <group>
            <primitive object={guide.marker} />
            <primitive object={guide.trail} />
            <primitive object={guide.ghost} />
            {guide.rings.map((ring, i) => (
                <primitive key={i} object={ring} />
            ))}
        </group>
    );
}
