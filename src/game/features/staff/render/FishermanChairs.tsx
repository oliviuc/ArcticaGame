"use client";

import { BoxGeometry, MeshStandardMaterial, type BufferGeometry } from "three";
import { GATHER_SPOTS } from "@/game/content/gatherSpots";
import { WORKER_IDS, workerCapacity, WORKERS, type WorkerId } from "@/game/content/workers";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";
import { Prop } from "@/game/core/render/models/Prop";
import { ResourceStack } from "@/game/core/render/stacks/ResourceStack";
import type { StackLayout } from "@/game/core/render/stacks/UnitStack";
import { getCount, workerInventoryId } from "@/game/features/inventory";
import { getWorkerEntity } from "@/game/features/staff";
import type { SceneProps } from "@/game/state/game";

/**
 * A chunky wooden chair with a snowy top rail, built in code (none of the packs in use has a
 * chair). Facing +z; origin at the floor where the seated character stands. The `sit`
 * animation sits on the ground with the hips just behind the origin, so a sitter is lifted by
 * `SIT_LIFT` and the seat is centred `seat.z` behind the origin, under the hips, with the legs
 * over its front edge. Armrests and a tall backrest keep it readable around the sitter.
 */
const CHAIR = {
    seat: { width: 1.05, depth: 0.95, height: 0.52, thickness: 0.12, z: -0.14, planks: 4 },
    leg: 0.15,
    back: { height: 1.15, slat: 0.17, slats: 3, rail: 0.15 },
    /** Armrests: on the side towards the camera they frame the sitter, who hides the seat. */
    arm: { height: 0.36, width: 0.16, thickness: 0.08 },
    colors: {
        plank: "#c0844f",
        plankAlt: "#ad7445",
        frame: "#7d4f33",
        snow: "#ffffff",
    },
} as const;

/** How far a seated fisherman is lifted: onto the seat. */
export const SIT_LIFT = CHAIR.seat.height - 0.04;

function createChairGeometry(): BufferGeometry {
    const { seat, leg, back, arm, colors } = CHAIR;
    const parts: BufferGeometry[] = [];
    const legX = seat.width / 2 - leg / 2;
    const frontZ = seat.z + seat.depth / 2 - leg / 2;
    const backZ = seat.z - seat.depth / 2 + leg / 2;
    const legHeight = seat.height - seat.thickness;
    const topY = seat.height + back.height;
    for (const x of [-legX, legX]) {
        parts.push(
            placePart(new BoxGeometry(leg, legHeight, leg), colors.frame, x, legHeight / 2, frontZ),
        );
        // The back legs carry on up as the backrest's posts.
        parts.push(placePart(new BoxGeometry(leg, topY, leg), colors.frame, x, topY / 2, backZ));
    }
    // Armrests on posts above the front legs, running back to the backrest.
    const armY = seat.height + arm.height;
    for (const x of [-legX, legX]) {
        parts.push(
            placePart(
                new BoxGeometry(leg * 0.8, arm.height, leg * 0.8),
                colors.frame,
                x,
                seat.height + arm.height / 2,
                frontZ,
            ),
        );
        parts.push(
            placePart(
                new BoxGeometry(arm.width, arm.thickness, seat.depth + 0.08),
                colors.plank,
                x,
                armY + arm.thickness / 2,
                seat.z + 0.04,
            ),
        );
    }
    // A stretcher between the legs on each side, low down.
    for (const x of [-legX, legX]) {
        parts.push(
            placePart(
                new BoxGeometry(leg * 0.6, leg * 0.6, seat.depth - leg),
                colors.frame,
                x,
                legHeight * 0.35,
                seat.z,
            ),
        );
    }
    // The seat: planks side by side, front to back, in two shades.
    const plankWidth = seat.width / seat.planks;
    for (let i = 0; i < seat.planks; i++) {
        parts.push(
            placePart(
                new BoxGeometry(plankWidth - 0.015, seat.thickness, seat.depth + 0.04),
                i % 2 === 0 ? colors.plank : colors.plankAlt,
                -seat.width / 2 + plankWidth * (i + 0.5),
                seat.height - seat.thickness / 2,
                seat.z + 0.02,
            ),
        );
    }
    // The backrest: two wide slats and a top rail between the posts, capped with snow.
    const slatWidth = seat.width - leg;
    for (let i = 0; i < back.slats; i++) {
        const y = seat.height + back.height * (0.3 + 0.22 * i);
        parts.push(
            placePart(
                new BoxGeometry(slatWidth, back.slat, 0.06),
                i % 2 === 0 ? colors.plank : colors.plankAlt,
                0,
                y,
                backZ,
            ),
        );
    }
    parts.push(
        placePart(
            new BoxGeometry(seat.width + 0.08, back.rail, leg + 0.04),
            colors.frame,
            0,
            topY - back.rail / 2,
            backZ,
        ),
    );
    parts.push(
        placePart(
            new BoxGeometry(seat.width + 0.04, 0.06, leg + 0.02),
            colors.snow,
            0,
            topY + 0.03,
            backZ,
        ),
    );
    return mergeParts(parts);
}

let chair: { geometry: BufferGeometry; material: MeshStandardMaterial } | null = null;

function getChairMesh() {
    chair ??= {
        geometry: createChairGeometry(),
        material: new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    };
    return chair;
}

/**
 * The crate beside each chair, in the chair's frame (+z towards the dock, +x towards the
 * camera): behind its backrest, so it stands beside the sitter as the camera sees them. A seated fisherman's
 * catch lies in it, heaped up out of the top (each fish shown stands for two of a full bag).
 */
const CRATE = {
    x: 0.15,
    z: -1.15,
    scale: [1.6, 0.8, 1.25] as const,
    /** The crate's inside floor, a little above the ground. */
    floorY: 0.22,
    shownFish: 6,
} as const;

const CRATE_FISH = {
    columns: 1,
    rows: 2,
    spacingX: 0,
    spacingZ: 0.36,
    origin: [CRATE.x, CRATE.floorY, CRATE.z],
    yaw: Math.PI / 2,
    yawJitter: 0.15,
} satisfies StackLayout;

/** Each fisherman's corner: the chair beside their dock, turned to face it, and their crate. */
const FISHERMEN = WORKER_IDS.flatMap((id) => {
    const def = WORKERS[id];
    if (def.type !== "fisherman") return [];
    // Facing where they stand to fish, like they do when seated (gathererWorker.ts).
    const { chair, position } = GATHER_SPOTS[def.spot];
    const heading = Math.atan2(position.x - chair.x, position.z - chair.z);
    return [{ id, x: chair.x, z: chair.z, heading }];
});

function FishermanCorner({
    game,
    worker,
    x,
    z,
    heading,
}: Pick<SceneProps, "game"> & { worker: WorkerId; x: number; z: number; heading: number }) {
    const { geometry, material } = getChairMesh();
    const inventory = workerInventoryId(worker);
    // The catch goes in the crate while they sit; it is on their back otherwise.
    const crateFish = () =>
        getWorkerEntity(game, worker)?.phase === "sitting"
            ? getCount(game.store.getState(), inventory, "fish")
            : 0;
    return (
        <group position={[x, 0, z]} rotation-y={heading}>
            <mesh geometry={geometry} material={material} castShadow receiveShadow />
            <Prop id="box-open" position={[CRATE.x, 0, CRATE.z]} scale={CRATE.scale} />
            <ResourceStack
                resource="fish"
                capacity={CRATE.shownFish}
                fullAt={workerCapacity(worker)}
                layout={CRATE_FISH}
                count={crateFish}
            />
        </group>
    );
}

/**
 * Each fisherman's chair and crate beside their dock (there from the start: the docks are
 * complete fishing spots). They sit there while the storage is full.
 */
export function FishermanChairs({ game }: SceneProps) {
    return (
        <group>
            {FISHERMEN.map(({ id, x, z, heading }) => (
                <FishermanCorner key={id} game={game} worker={id} x={x} z={z} heading={heading} />
            ))}
        </group>
    );
}
