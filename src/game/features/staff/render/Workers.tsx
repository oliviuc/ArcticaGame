"use client";

import { useMemo } from "react";
import { BALANCE } from "@/game/content/balance";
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
import { CHOP_SWING_START, HeldAxe } from "@/game/core/render/characters/HeldAxe";
import { BACK_STACK, WIDE_BACK_STACK } from "@/game/core/render/stacks/resourceVisuals";
import { useLiveText } from "@/game/core/render/labels/useLiveText";
import { WorldLabel } from "@/game/core/render/labels/WorldLabel";
import { getCount, workerInventoryId } from "@/game/features/inventory";
import { createSquashMove } from "@/game/core/render/motion/squash";
import {
    getWorkerEntity,
    getWorkerStatus,
    isWorkerAtMarket,
    type WorkerStatus,
} from "@/game/features/staff";
import { moveWithMarket } from "@/game/features/terrain";
import { SIT_LIFT } from "./FishermanChairs";
import { CAMP_SEAT_LIFT } from "./lumberCampGeometry";
import type { Game, SceneProps } from "@/game/state/game";
import type { WorkerEntity } from "@/game/state/gameWorld";

/** Above a worker's head, clear of their fish stack. */
const STATUS_Y = 2.5;
/** Most units on a single-column back stack; bigger loads use two columns. */
const NARROW_STACK_MAX = 10;

/** Lumberjacks swing once per axe hit the simulation counts. */
const CHOPPER_LOOP_SECONDS = {
    "attack-melee-right": WORKER_TYPES.lumberjack.chopSeconds / BALANCE.forest.chopHits,
} as const;

const WORKER_MODELS: Readonly<Record<keyof typeof WORKER_TYPES, CharacterModelId>> = {
    fisherman: "fisher",
    salesperson: "clerk",
    lumberjack: "shopperB",
};

function animationFor(entity: WorkerEntity): CharacterAnimation {
    if (isMoving(entity)) return "walk";
    switch (entity.phase) {
        case "gathering":
            return "holding-right";
        case "chopping":
            return "attack-melee-right";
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
        out.y = seatLift(entity);
        out.animation = animationFor(entity);
        out.holding = entity.kind === "chopper" && entity.phase === "chopping";
    };
    const chopper = def.type === "lumberjack";
    return (
        <AnimatedCharacter
            model={WORKER_MODELS[def.type]}
            pose={pose}
            loopSeconds={chopper ? CHOPPER_LOOP_SECONDS : undefined}
            loopStart={chopper ? CHOP_SWING_START : undefined}
            rightHand={chopper ? <HeldAxe /> : undefined}
        >
            <CarriedStack
                capacity={capacity}
                layout={capacity > NARROW_STACK_MAX ? WIDE_BACK_STACK : BACK_STACK}
                count={(resource) => getCount(game.store.getState(), inventory, resource)}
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
