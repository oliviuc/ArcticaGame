import { PURCHASES } from "@/game/content/purchases";
import { createSoundPlayer, type SoundDef } from "@/game/core/audio/soundPlayer";
import { getCount, getInventory } from "@/game/features/inventory";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getPaid } from "@/game/features/purchases";
import type { Game } from "@/game/state/game";

/**
 * Every sound effect and its tuning, in one place. Soft, bubbly and short: pops for
 * resources, rising bloops for cash, plucks for payments. Sources: public/ASSETS.md.
 */
const SOUNDS = {
    /** A fish leaves the water. */
    gather: { src: "/audio/gather-pop.mp3", volume: 0.5, pitchJitter: 0.06 },
    /** A unit lands in the player's bag; pitch also rises with how full the bag is. */
    stack: { src: "/audio/stack.mp3", volume: 0.32, minIntervalMs: 60, pitchJitter: 0.04 },
    /** The player unloads into storage or a booth: a quick run of pops that builds up. */
    deposit: {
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
    /** Each bundle picked up from a cash pile; a long collection climbs in pitch. */
    cashCollect: {
        src: "/audio/cash-collect.mp3",
        volume: 0.3,
        minIntervalMs: 45,
        pitchJitter: 0.03,
        maxVoices: 4,
        streak: { step: 0.035, max: 0.5, resetMs: 300 },
    },
    /** Rounds off a big collection. */
    cashBonus: { src: "/audio/cash-bonus.mp3", volume: 0.45, maxVoices: 1 },
    /** Each bill paid into a pad, in rhythm; pitch rises as the price fills. */
    payment: { src: "/audio/payment.mp3", volume: 0.34, minIntervalMs: 90, pitchJitter: 0.03 },
    build: { src: "/audio/build.mp3", volume: 0.55, maxVoices: 1 },
    hire: { src: "/audio/hire.mp3", volume: 0.45, maxVoices: 1 },
    full: { src: "/audio/full.mp3", volume: 0.4, maxVoices: 1 },
    levelComplete: { src: "/audio/level-complete.mp3", volume: 0.6, maxVoices: 1 },
} as const satisfies Record<string, SoundDef>;

/** Tuning that depends on game values rather than on the sound itself. */
const TUNING = {
    /** Stack pitch from an empty to a full bag. */
    stackRate: { empty: 0.92, full: 1.25 },
    /** Payment pitch from the first to the last dollar of a price. */
    paymentRate: { start: 0.9, end: 1.3 },
    /** A collection worth at least this much ends with `cashBonus`... */
    bonusMinAmount: 100,
    /** ...pitched up a little more the bigger it was (up to +15%). */
    bonusRatePerDollar: 0.0001,
    bonusMaxRateBoost: 0.15,
    /** Collections further apart than this are counted separately. */
    collectionGapMs: 400,
} as const;

/** Menu and button feedback, reusing the game's sounds at other pitches so it all matches. */
const UI_SOUNDS = {
    /** The menu pops open / closes. */
    open: { sound: "gather", rate: 1.2 },
    close: { sound: "gather", rate: 0.85 },
    /** A switch or a choice (sound, language). */
    toggle: { sound: "stack", rate: 1.15 },
    select: { sound: "payment", rate: 1.25 },
    /** The restart question appears / is confirmed. */
    warn: { sound: "full", rate: 1.1 },
    confirm: { sound: "build", rate: 1 },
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
    let collected = 0;
    let lastCollect = -Infinity;

    const playStack = () => {
        const state = game.store.getState();
        const fill =
            getCount(state, PLAYER_INVENTORY, "fish") /
            getInventory(state, PLAYER_INVENTORY).capacity;
        const { empty, full } = TUNING.stackRate;
        player.play("stack", { rate: empty + (full - empty) * fill });
    };

    const subscriptions = [
        game.events.on("resourceGathered", ({ inventory }) => {
            if (inventory !== PLAYER_INVENTORY) return;
            player.play("gather");
            playStack();
        }),
        game.events.on("resourceTransferred", ({ from, to }) => {
            if (to === PLAYER_INVENTORY) playStack();
            else if (from === PLAYER_INVENTORY) player.play("deposit");
        }),
        game.events.on("saleCompleted", () => player.play("sale")),
        game.events.on("cashCollected", ({ amount, remaining }) => {
            const now = performance.now();
            if (now - lastCollect > TUNING.collectionGapMs) collected = 0;
            lastCollect = now;
            collected += amount;
            player.play("cashCollect");
            if (remaining > 0 || collected < TUNING.bonusMinAmount) return;
            const boost = Math.min(collected * TUNING.bonusRatePerDollar, TUNING.bonusMaxRateBoost);
            player.play("cashBonus", { rate: 1 + boost });
            collected = 0;
        }),
        game.events.on("purchasePaid", ({ purchase }) => {
            const progress = getPaid(game.store.getState(), purchase) / PURCHASES[purchase].cost;
            const { start, end } = TUNING.paymentRate;
            player.play("payment", { rate: start + (end - start) * progress });
        }),
        game.events.on("purchaseCompleted", ({ purchase }) =>
            player.play(PURCHASES[purchase].effect.kind === "build" ? "build" : "hire"),
        ),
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
