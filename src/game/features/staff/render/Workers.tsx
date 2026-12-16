"use client";

import { useMemo } from "react";
import {
    WORKER_IDS,
    WORKER_TYPES,
    workerCapacity,
    WORKERS,
    type WorkerId,
} from "@/game/content/workers";
import { i18n } from "@/game/core/i18n/i18n";
import { isMoving } from "@/game/core/movement/mover";
import {
    AnimatedCharacter,
    type CharacterPose,
} from "@/game/core/render/characters/AnimatedCharacter";
import { interpolateMover } from "@/game/core/render/motion/interpolate";
import type { CharacterAnimation, CharacterModelId } from "@/game/core/render/models/models";
import { CarriedStack } from "@/game/core/render/stacks/CarriedStack";
import { getCarryOrder } from "@/game/core/render/stacks/carryOrder";
import { BACK_STACK } from "@/game/core/render/stacks/resourceVisuals";
import { useLiveText } from "@/game/core/render/labels/useLiveText";
import { WorldLabel } from "@/game/core/render/labels/WorldLabel";
import { useStackCount } from "@/game/core/render/stacks/useStackCount";
import { getCount, workerInventoryId } from "@/game/features/inventory";
import { createSquashMove } from "@/game/core/render/motion/squash";
import { STEP_SECONDS } from "@/game/content/balance";
import {
    getWorkerEntity,
    getWorkerStatus,
    isWorkerAtMarket,
    type WorkerStatus,
} from "@/game/features/staff";
import { moveWithMarket } from "@/game/features/terrain";
import { poseArrival } from "./arrivalPose";
import { SIT_LIFT } from "./FishermanChairs";
import { CAMP_SEAT_LIFT } from "./lumberCampGeometry";
import type { Game, SceneProps } from "@/game/state/game";
import type { WorkerEntity } from "@/game/state/gameWorld";

/** Above a worker's head, clear of their fish stack. */
const STATUS_Y = 2.5;

const WORKER_MODELS: Readonly<Record<keyof typeof WORKER_TYPES, CharacterModelId>> = {
    fisherman: "fisher",
    salesperson: "clerk",
    lumberjack: "shopperB",
    hunter: "shopperD",
    miner: "shopperB",
};

function animationFor(entity: WorkerEntity): CharacterAnimation {
    if (isMoving(entity)) return "walk";
    switch (entity.phase) {
        case "gathering":
            return "holding-right";
        case "chopping":
            return "attack-melee-right";
        case "hunting":
            // Clubbing a bear in reach, else looking out for the next.
            return entity.kind === "hunter" && entity.swing > 0 ? "attack-melee-right" : "idle";
        case "mining":
            return "attack-melee-right";
        case "unloading":
            return "interact-right";
        case "resting":
            return "sit"; // on their seat log by the camp fire
        case "sitting":
            return "sit"; // on their chair by the storage
        case "depositing":
        case "collecting":
        case "restocking":
            return "interact-right";
        default:
            return "idle";
    }
}

/** Seated workers are lifted onto their seat: a fisherman's chair or a lumberjack's log. */
function seatLift(entity: WorkerEntity): number {
    if (entity.phase === "sitting") return SIT_LIFT;
    if (entity.phase === "resting" && !isMoving(entity)) return CAMP_SEAT_LIFT;
    return 0;
}

const STATUS_TEXT = {
    storageFull: "world.storageFull",
    noStock: "world.noStock",
} as const satisfies Record<WorkerStatus, string>;

/** A short status shown only while a worker is stuck waiting on something. */
function StatusLabel({ game, worker }: { game: Game; worker: WorkerId }) {
    const status = () => getWorkerStatus(game, worker);
    const text = useLiveText(status, (value) => (value ? i18n.t(STATUS_TEXT[value]) : ""));
    return (
        <WorldLabel y={STATUS_Y} isVisible={() => status() !== null}>
            <div className="status-bubble">
                <span aria-hidden>⚠️</span> <span ref={text} />
            </div>
        </WorldLabel>
    );
}

function Worker({ game, clock, worker }: SceneProps & { worker: WorkerId }) {
    const def = WORKERS[worker];
    const capacity = workerCapacity(worker);
    const inventory = workerInventoryId(worker);
    const move = useMemo(() => createSquashMove(), []);
    const carriedCount = useStackCount(game, inventory, (resource) =>
        getCount(game.store.getState(), inventory, resource),
    );
    const pose = (out: CharacterPose) => {
        const entity = getWorkerEntity(game, worker);
        out.visible = entity !== undefined;
        if (!entity) return;
        interpolateMover(entity, clock.alpha, out);
        if (isWorkerAtMarket(entity)) {
            // While the map grows, goes and comes back with the market's counters.
            moveWithMarket(game, clock.alpha, out.x, out.z, move);
            out.x += move.offsetX;
            out.z += move.offsetZ;
            out.size = move.size;
        }
        if (entity.phase === "arriving") {
            // Timed like positions: between the last step and this one.
            poseArrival(entity.timer - (1 - clock.alpha) * STEP_SECONDS, out);
            return;
        }
        out.y = seatLift(entity);
        out.animation = animationFor(entity);
    };
    return (
        <AnimatedCharacter model={WORKER_MODELS[def.type]} pose={pose}>
            <CarriedStack
                capacity={capacity}
                layout={BACK_STACK}
                count={carriedCount}
                order={() => getCarryOrder(game, inventory)}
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
