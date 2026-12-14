import { isFishermanHire } from "@/game/content/purchases";
import { createSoundPlayer, type SoundDef } from "@/game/core/audio/soundPlayer";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getForestTrees } from "@/game/features/terrain";
import type { Game } from "@/game/state/game";
import type { InventoryId } from "@/game/state/gameState";

/**
 * Every sound effect and its tuning, in one place. Soft, bubbly and short: one pop for
 * resources, cash and payments, chimes for sales and purchases, wood knocks for the forest. Sources: public/ASSETS.md.
 */
const SOUNDS = {
    /**
     * The one pop for every resource and cash handover: fishing, moving fish between bag,
     * storage and booths, picking up and unloading logs, collecting cash. A quick run of them climbs in pitch.
     */
    pop: {
        src: "/audio/deposit-pop.mp3",
        volume: 0.34,
        minIntervalMs: 70,
        pitchJitter: 0.05,
        maxVoices: 3,
        streak: { step: 0.025, max: 0.3, resetMs: 250 },
    },
    /** Light, muffled snow crunch; the foot sets a slightly different pitch so steps alternate. */
    footstep: { src: "/audio/footstep.mp3", volume: 0.01, minIntervalMs: 120, pitchJitter: 0.07 },
    /** Everyone else's steps: the same crunch, barely there, on its own throttled voice. */
    personFootstep: {
        src: "/audio/footstep.mp3",
        volume: 0.01,
        minIntervalMs: 90,
        pitchJitter: 0.12,
        maxVoices: 5,
    },
    /**
     * The same pop for what employees do (a fisherman's catch and unloading, a salesperson
     * stocking up and restocking). A separate, quieter voice with its own throttle, so four
     * fishermen unloading together stay a soft patter and never drown out the player's own.
     */
    workerPop: {
        src: "/audio/deposit-pop.mp3",
        volume: 0.08,
        minIntervalMs: 120,
        pitchJitter: 0.1,
        maxVoices: 2,
    },
    /**
     * A customer pays: a soft two-note card-payment chime. It repeats a lot, so its tone stays gentle,
     * and a run of sales (each within 2.2 s of the last) climbs a little in pitch.
     */
    sale: {
        src: "/audio/sale.mp3",
        volume: 0.1,
        minIntervalMs: 200,
        pitchJitter: 0.03,
        maxVoices: 3,
        streak: { step: 0.04, max: 0.24, resetMs: 2200 },
    },
    /** A purchase completes (a booth, a hire, an upgrade): a soft rising three-note chime. */
    unlock: { src: "/audio/unlock.mp3", volume: 0.5, maxVoices: 1 },
    /** Under `unlock`: a payment-confirmed sound, very quiet. */
    purchase: { src: "/audio/purchase.mp3", volume: 0.05, maxVoices: 1 },
    /** A fisherman is on the way down: a ping, a rising shimmer and a falling whistle. */
    hireCall: { src: "/audio/hire-call.mp3", volume: 0.3, maxVoices: 1 },
    /** They touch down: a deep thump, a crunch of snow, a marimba flourish and sparkles. */
    hireLand: { src: "/audio/hire-land.mp3", volume: 0.8, maxVoices: 1 },
    full: { src: "/audio/full.mp3", volume: 0.4, maxVoices: 1 },
    /**
     * Each axe hit on a tree: a deep thunk with a crack of splinters. The hits on one tree climb
     * in pitch towards its fall.
     */
    chop: {
        src: "/audio/chop.mp3",
        volume: 0.6,
        minIntervalMs: 120,
        pitchJitter: 0.05,
        maxVoices: 2,
        streak: { step: 0.07, max: 0.14, resetMs: 900 },
    },
    /** A tree comes down: a soft whoosh and a thud in the snow. */
    treeFall: { src: "/audio/tree-fall.mp3", volume: 0.6, pitchJitter: 0.06, maxVoices: 1 },
    /** A felled tree grows back: a soft rising bloop and three bright bell notes. */
    treeGrow: {
        src: "/audio/tree-grow.mp3",
        volume: 0.32,
        minIntervalMs: 150,
        pitchJitter: 0.06,
        maxVoices: 2,
    },
    levelComplete: { src: "/audio/level-complete.mp3", volume: 0.6, maxVoices: 1 },
} as const satisfies Record<string, SoundDef>;

/** Tuning that depends on game values rather than on the sound itself. */
const TUNING = {
    /** Other people's footsteps fade out over this many metres from the player. */
    footstepRange: 30,
    /** Chopping and falling trees (the lumberjacks' too) fade out over this many metres. */
    treeRange: 30,
    /** A tree growing back is heard this far away (it is a reward to see, not a noise). */
    growRange: 22,
    /** Phone vibrations (ms) for the player's own chopping: each axe hit, and the tree's fall. */
    chopVibrateMs: 12,
    fallVibrateMs: [0, 30, 40, 50],
    /** A new fisherman touching down. */
    landVibrateMs: [0, 45, 50, 25],
    /** Playback rate per foot, so steps alternate a little in pitch. */
    footRate: { left: 0.94, right: 1.04 },
} as const;

/**
 * Menu and button feedback: the game's sounds at other pitches so it all matches, plus a
 * light vibration (milliseconds) where phones support it.
 */
const UI_FEEDBACK = {
    /** The menu pops open / closes. */
    open: { sound: "pop", rate: 1.2, vibrateMs: 8 },
    close: { sound: "pop", rate: 0.85, vibrateMs: 8 },
    /** A switch or a choice (sound, language). */
    toggle: { sound: "pop", rate: 1.15, vibrateMs: 8 },
    select: { sound: "pop", rate: 1.25, vibrateMs: 8 },
    /** The restart question appears / is confirmed. */
    warn: { sound: "full", rate: 1.1, vibrateMs: 14 },
    confirm: { sound: "unlock", rate: 1, vibrateMs: 20 },
} as const satisfies Record<
    string,
    { sound: keyof typeof SOUNDS; rate: number; vibrateMs: number }
>;

export type UiFeedbackId = keyof typeof UI_FEEDBACK;

export interface GameSounds {
    setMuted(muted: boolean): void;
    /** A UI sound and a light tap (Android; iOS Safari has no vibration API). */
    playUi(id: UiFeedbackId): void;
    dispose(): void;
}

/** The player's own handovers get the full pop; employees' get the quieter one. */
function popFor(byPlayer: boolean): "pop" | "workerPop" {
    return byPlayer ? "pop" : "workerPop";
}

const isPlayer = (inventory: InventoryId) => inventory === PLAYER_INVENTORY;

/** 1 at the player, falling to 0 at `range` metres away (squared, so it fades softly). */
function closenessToPlayer(game: Game, x: number, z: number, range: number): number {
    const { x: px, z: pz } = game.world.player;
    const closeness = 1 - Math.hypot(x - px, z - pz) / range;
    return closeness > 0 ? closeness * closeness : 0;
}

/** A light tap where phones support it (Android; iOS Safari has no vibration API). */
function vibrate(pattern: number | number[]): void {
    if ("vibrate" in navigator) navigator.vibrate(pattern);
}

/** Plays feedback sounds for simulation events until disposed. */
export function connectGameSounds(game: Game, options: { muted: boolean }): GameSounds {
    const player = createSoundPlayer(SOUNDS);
    player.setMuted(options.muted);
    const treeCloseness = (tree: number) => {
        const at = getForestTrees(game)[tree];
        return at ? closenessToPlayer(game, at.x, at.z, TUNING.treeRange) : 0;
    };

    let lastTap = -Infinity;
    let lastFall = -Infinity;
    let combo = 0;
    let lastPickup = -Infinity;
    const subscriptions = [
        game.events.on("resourceGathered", ({ inventory }) => {
            player.play(popFor(isPlayer(inventory)));
            if (isPlayer(inventory)) vibrate(12);
        }),
        game.events.on("resourceTransferred", ({ from, to, resource }) => {
            player.play(popFor(isPlayer(from) || isPlayer(to)));
            if (resource === "log" && isPlayer(from)) vibrate(7);
        }),
        game.events.on("logPickedUp", () => {
            if (game.world.time === lastPickup) return;
            lastPickup = game.world.time;
            player.play("pop");
            vibrate(15);
        }),
        game.events.on("playerStepped", ({ foot }) =>
            player.play("footstep", { rate: TUNING.footRate[foot] }),
        ),
        game.events.on("personStepped", ({ foot, x, z }) => {
            // Only people near the player are heard, fading out to nothing at the range.
            const closeness = closenessToPlayer(game, x, z, TUNING.footstepRange);
            if (closeness <= 0) return;
            player.play("personFootstep", { rate: TUNING.footRate[foot], volume: closeness });
        }),
        game.events.on("treeChopHit", ({ tree, inventory }) => {
            const volume = treeCloseness(tree);
            if (volume > 0) player.play("chop", { volume });
            if (isPlayer(inventory) && game.world.time - lastTap > 0.1) {
                lastTap = game.world.time;
                vibrate(TUNING.chopVibrateMs);
            }
        }),
        // A single thump per cluster. The second tree adds a bright rising reward chime.
        game.events.on("treeFelled", ({ tree, inventory, amount }) => {
            const volume = treeCloseness(tree);
            if (volume <= 0) return;
            if (isPlayer(inventory)) {
                const gap = game.world.time - lastFall;
                combo = gap < 1.1 ? combo + 1 : 1;
                lastFall = game.world.time;
                if (combo === 2) player.play("treeGrow", { volume: 0.9, rate: 1.22 });
                if (gap === 0) return;
                player.play("chop", { volume, rate: 1.08 });
                vibrate([...TUNING.fallVibrateMs]);
            }
            player.play("treeFall", { volume });
            if (amount > 0) player.play(popFor(isPlayer(inventory)), { volume });
        }),
        game.events.on("treeRegrown", ({ tree }) => {
            const at = getForestTrees(game)[tree];
            const volume = at ? closenessToPlayer(game, at.x, at.z, TUNING.growRange) : 0;
            if (volume > 0) player.play("treeGrow", { volume });
        }),
        game.events.on("saleCompleted", () => player.play("sale")),
        // One pop per step of the collection, so it runs and climbs like unloading fish.
        game.events.on("cashCollected", () => player.play("pop")),
        // Money flowing into a plate is the same pop as every other handover; the run of
        // them climbs in pitch as the price fills.
        game.events.on("purchasePaid", () => player.play("pop")),
        game.events.on("purchaseCompleted", ({ purchase }) => {
            player.play("purchase");
            // A fisherman's arrival has its own fanfare (`hireCall`, `hireLand`).
            if (!isFishermanHire(purchase)) player.play("unlock");
        }),
        game.events.on("workerArriving", () => player.play("hireCall")),
        game.events.on("workerLanded", () => {
            player.play("hireLand");
            vibrate([...TUNING.landVibrateMs]);
        }),
        game.events.on("inventoryFull", () => player.play("full")),
        game.events.on("levelCompleted", () => player.play("levelComplete")),
        // The fanfare over the map's reveal (the purchase's own chime plays too).
        game.events.on("mapExpanded", () => player.play("levelComplete")),
    ];
    return {
        setMuted: (muted: boolean) => player.setMuted(muted),
        playUi(id) {
            const { sound, rate, vibrateMs } = UI_FEEDBACK[id];
            player.play(sound, { rate });
            vibrate(vibrateMs);
        },
        dispose() {
            for (const off of subscriptions) off();
            player.dispose();
        },
    };
}
