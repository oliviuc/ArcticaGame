import { createSoundPlayer, type SoundDef } from "@/game/core/audio/soundPlayer";
import { PLAYER_INVENTORY } from "@/game/features/player";
import type { Game } from "@/game/state/game";

/**
 * Every sound effect and its tuning, in one place. Soft, bubbly and short: pops for
 * one pop for resources, cash and payments, a chime for purchases. Sources: public/ASSETS.md.
 */
const SOUNDS = {
    /**
     * The one pop for every resource and cash handover: fishing, moving fish between bag,
     * storage and booths, collecting cash. A quick run of them climbs in pitch.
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
    full: { src: "/audio/full.mp3", volume: 0.4, maxVoices: 1 },
    levelComplete: { src: "/audio/level-complete.mp3", volume: 0.6, maxVoices: 1 },
} as const satisfies Record<string, SoundDef>;

/** Tuning that depends on game values rather than on the sound itself. */
const TUNING = {
    /** Other people's footsteps fade out over this many metres from the player. */
    footstepRange: 30,
} as const;

/** Menu and button feedback, reusing the game's sounds at other pitches so it all matches. */
const UI_SOUNDS = {
    /** The menu pops open / closes. */
    open: { sound: "pop", rate: 1.2 },
    close: { sound: "pop", rate: 0.85 },
    /** A switch or a choice (sound, language). */
    toggle: { sound: "pop", rate: 1.15 },
    select: { sound: "pop", rate: 1.25 },
    /** The restart question appears / is confirmed. */
    warn: { sound: "full", rate: 1.1 },
    confirm: { sound: "unlock", rate: 1 },
} as const satisfies Record<string, { sound: keyof typeof SOUNDS; rate: number }>;

export type UiSoundId = keyof typeof UI_SOUNDS;

export interface GameSounds {
    setMuted(muted: boolean): void;
    playUi(id: UiSoundId): void;
    dispose(): void;
}

/** Plays feedback sounds for simulation events until disposed. */
export function connectGameSounds(game: Game): GameSounds {
    const player = createSoundPlayer(SOUNDS);

    const subscriptions = [
        game.events.on("resourceGathered", ({ inventory }) => {
            player.play(inventory === PLAYER_INVENTORY ? "pop" : "workerPop");
        }),
        game.events.on("resourceTransferred", ({ from, to }) => {
            const byPlayer = from === PLAYER_INVENTORY || to === PLAYER_INVENTORY;
            player.play(byPlayer ? "pop" : "workerPop");
        }),
        game.events.on("playerStepped", ({ foot }) =>
            player.play("footstep", { rate: foot === "left" ? 0.94 : 1.04 }),
        ),
        game.events.on("personStepped", ({ foot, x, z }) => {
            // Only people near the player are heard, fading out to nothing at the range.
            const { x: px, z: pz } = game.world.player;
            const closeness = 1 - Math.hypot(x - px, z - pz) / TUNING.footstepRange;
            if (closeness <= 0) return;
            player.play("personFootstep", {
                rate: foot === "left" ? 0.94 : 1.04,
                volume: closeness * closeness,
            });
        }),
        game.events.on("saleCompleted", () => player.play("sale")),
        // One pop per step of the collection, so it runs and climbs like unloading fish.
        game.events.on("cashCollected", () => player.play("pop")),
        // Money flowing into a plate is the same pop as every other handover; the run of
        // them climbs in pitch as the price fills.
        game.events.on("purchasePaid", () => player.play("pop")),
        game.events.on("purchaseCompleted", () => {
            player.play("purchase");
            player.play("unlock");
        }),
        game.events.on("inventoryFull", () => player.play("full")),
        game.events.on("levelCompleted", () => player.play("levelComplete")),
    ];
    return {
        setMuted: (muted: boolean) => player.setMuted(muted),
        playUi(id) {
            const { sound, rate } = UI_SOUNDS[id];
            player.play(sound, { rate });
        },
        dispose() {
            for (const off of subscriptions) off();
            player.dispose();
        },
    };
}
