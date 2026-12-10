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
    /** A cash collection's pop is pitched up a little more the bigger the pile (up to +15%). */
    bonusRatePerDollar: 0.0001,
    bonusMaxRateBoost: 0.15,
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
    /** A collection has started but its pile isn't empty yet. */
    let collecting = false;

    const subscriptions = [
        game.events.on("resourceGathered", ({ inventory }) => {
            if (inventory === PLAYER_INVENTORY) player.play("pop");
        }),
        game.events.on("resourceTransferred", ({ from, to }) => {
            if (from === PLAYER_INVENTORY || to === PLAYER_INVENTORY) player.play("pop");
        }),
        game.events.on("saleCompleted", () => player.play("sale")),
        game.events.on("cashCollected", ({ amount, remaining }) => {
            // The first step of a collection plays it at once, sized by the whole pile.
            if (!collecting) {
                const boost = Math.min(
                    (amount + remaining) * TUNING.bonusRatePerDollar,
                    TUNING.bonusMaxRateBoost,
                );
                player.play("pop", { rate: 1 + boost });
            }
            collecting = remaining > 0;
        }),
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
