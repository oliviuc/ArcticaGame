"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import {
    maxWorkerLevel,
    workerCapacity,
    WORKERS,
    WORKER_TYPES,
    type WorkerId,
} from "@/game/content/workers";
import { i18n } from "@/game/core/i18n/i18n";
import { keysOf } from "@/game/core/records";
import { AnimatedCharacter, type CharacterPose } from "@/game/core/render/AnimatedCharacter";
import { interpolateMover, type GroundPose } from "@/game/core/render/interpolate";
import type { CharacterAnimation, CharacterModelId } from "@/game/core/render/models";
import { ResourceStack } from "@/game/core/render/ResourceStack";
import { BACK_STACK, WIDE_BACK_STACK } from "@/game/core/render/resourceVisuals";
import { WorldLabel } from "@/game/core/render/WorldLabel";
import { getCount } from "@/game/features/inventory";
import { getWorkerEntity, workerInventoryId } from "@/game/features/staff";
import { STORAGE_INVENTORY } from "@/game/features/storage";
import type { Game, SceneProps } from "@/game/state/game";
import type { WorkerEntity } from "@/game/state/gameWorld";

const WORKER_IDS = keysOf(WORKERS);

const WORKER_MODELS: Readonly<Record<keyof typeof WORKER_TYPES, CharacterModelId>> = {
    fisherman: "fisher",
    salesperson: "clerk",
};

function animationFor(entity: WorkerEntity): CharacterAnimation {
    if (entity.x !== entity.prevX || entity.z !== entity.prevZ) return "walk";
    switch (entity.phase) {
        case "gathering":
            return "holding-right";
        case "depositing":
        case "collecting":
        case "restocking":
            return "interact-right";
        default:
            return "idle";
    }
}

type WorkerStatus = "world.storageFull" | "world.noFish";

/** A short status (text key) shown only when a worker is stuck waiting on something. */
function statusFor(game: Game, entity: WorkerEntity): WorkerStatus | null {
    if (entity.phase === "waitingForSpace") return "world.storageFull";
    if (entity.phase === "waitingAtStorage") return "world.noFish";
    if (entity.kind === "seller" && entity.phase === "selling") {
        const def = WORKERS[entity.id];
        if (def.type !== "salesperson") return null;
        const state = game.store.getState();
        const stock = getCount(state, `booth:${def.booth}`, "fish");
        if (stock === 0 && getCount(state, STORAGE_INVENTORY, "fish") === 0) return "world.noFish";
    }
    return null;
}

function StatusLabel({ game, worker }: { game: Game; worker: WorkerId }) {
    const text = useRef<HTMLSpanElement>(null);
    const status = useRef<WorkerStatus | null>(null);
    const language = useRef("");
    const read = () => {
        const entity = getWorkerEntity(game, worker);
        return entity ? statusFor(game, entity) : null;
    };
    useFrame(() => {
        const next = read();
        if (next === status.current && i18n.language === language.current) return;
        status.current = next;
        language.current = i18n.language;
        if (text.current) text.current.textContent = next ? i18n.t(next) : "";
    });
    return (
        <WorldLabel y={2.5} isVisible={() => status.current !== null}>
            <div className="status-bubble">
                <span aria-hidden>⚠️</span> <span ref={text} />
            </div>
        </WorldLabel>
    );
}

function Worker({ game, clock, worker }: SceneProps & { worker: WorkerId }) {
    const def = WORKERS[worker];
    /** Room for the most the worker will ever carry (their last upgrade level). */
    const capacity = workerCapacity(worker, maxWorkerLevel(worker));
    const ground = useRef<GroundPose>({ x: 0, z: 0, heading: 0 });
    const inventory = workerInventoryId({ id: worker });
    const pose = (out: CharacterPose) => {
        const entity = getWorkerEntity(game, worker);
        out.visible = entity !== undefined;
        if (!entity) return;
        interpolateMover(entity, clock.alpha, ground.current);
        out.x = ground.current.x;
        out.z = ground.current.z;
        out.heading = ground.current.heading;
        out.animation = animationFor(entity);
    };
    return (
        <AnimatedCharacter model={WORKER_MODELS[def.type]} pose={pose}>
            <ResourceStack
                resource="fish"
                capacity={capacity}
                layout={capacity > 10 ? WIDE_BACK_STACK : BACK_STACK}
                count={() => getCount(game.store.getState(), inventory, "fish")}
            />
            <StatusLabel game={game} worker={worker} />
        </AnimatedCharacter>
    );
}

/** Every employee slot; a worker appears once hired. */
export function Workers({ game, clock }: SceneProps) {
    return (
        <group>
            {WORKER_IDS.map((worker) => (
                <Worker key={worker} game={game} clock={clock} worker={worker} />
            ))}
        </group>
    );
}
