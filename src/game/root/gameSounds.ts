import { BALANCE } from "@/game/content/balance";
import { MAP } from "@/game/content/map";
import { PURCHASES } from "@/game/content/purchases";
import { createSoundPlayer, type SoundDef } from "@/game/core/audio/soundPlayer";
import { PLAYER_INVENTORY } from "@/game/features/player";
import { getProductionRuntime } from "@/game/features/production";
import { getForestTrees, getMapLevel, getOreRocks } from "@/game/features/terrain";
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
     * Each axe hit on a tree: a deep thunk with a crack of splinters. The blows on one tree
     * climb in pitch towards its fall (`TUNING.chopStep`); a swing through several trees is one
     * thunk.
     */
    chop: {
        src: "/audio/chop.mp3",
        volume: 0.7,
        minIntervalMs: 90,
        pitchJitter: 0.04,
        maxVoices: 3,
    },
    /** A tree comes down: a soft whoosh and a thud in the snow. */
    treeFall: {
        src: "/audio/tree-fall.mp3",
        volume: 0.7,
        minIntervalMs: 140,
        pitchJitter: 0.06,
        maxVoices: 2,
    },
    /** A felled tree grows back: a soft rising bloop and three bright bell notes. */
    treeGrow: {
        src: "/audio/tree-grow.mp3",
        volume: 0.32,
        minIntervalMs: 150,
        pitchJitter: 0.06,
        maxVoices: 2,
    },
    levelComplete: { src: "/audio/level-complete.mp3", volume: 0.6, maxVoices: 1 },
    powder: { src: "/audio/powder.mp3", volume: 0.45, minIntervalMs: 110, pitchJitter: 0.05 },
    chime: { src: "/audio/chime.mp3", volume: 0.24, minIntervalMs: 75, maxVoices: 3 },
    feast: { src: "/audio/feast.mp3", volume: 0.36, maxVoices: 1 },
    impact: {
        src: "/audio/club-impact.mp3",
        volume: 0.54,
        minIntervalMs: 90,
        pitchJitter: 0.06,
        maxVoices: 2,
        streak: { step: 0.08, max: 0.16, resetMs: 700 },
    },
    /** The blow that knocks a bear out: the same thud, on its own voice so it always sounds. */
    bonk: { src: "/audio/club-impact.mp3", volume: 0.7, pitchJitter: 0.04, maxVoices: 1 },
    /** Breaking an ore deposit. */
    poof: {
        src: "/audio/poof.mp3",
        volume: 0.4,
        minIntervalMs: 120,
        pitchJitter: 0.06,
        maxVoices: 2,
    },
    /** A bear bites the player: a wobbly growl over a rumble. */
    bearBite: {
        src: "/audio/bear-bite.mp3",
        volume: 0.5,
        minIntervalMs: 150,
        pitchJitter: 0.08,
        maxVoices: 2,
    },
    /** Under the bite: the player's cartoon "ouch", a quick falling yelp. */
    ouch: {
        src: "/audio/ouch.mp3",
        volume: 0.32,
        minIntervalMs: 150,
        pitchJitter: 0.05,
        maxVoices: 1,
    },
    /** The player faints: a long, wobbling, falling whistle. */
    faint: { src: "/audio/faint.mp3", volume: 0.42, maxVoices: 1 },
    /** They wake up at home: three rising bell notes. */
    wakeUp: { src: "/audio/wake-up.mp3", volume: 0.4, maxVoices: 1 },
    /** Each pickaxe blow on an ore rock: a bright clink over a thump. A run climbs in pitch. */
    clink: {
        src: "/audio/clink.mp3",
        volume: 0.36,
        minIntervalMs: 90,
        pitchJitter: 0.05,
        maxVoices: 2,
        streak: { step: 0.05, max: 0.2, resetMs: 900 },
    },
    /** The grill: meat lands on the hot grate and sizzles (0.28 s of lead-in, timed to it). */
    sizzle: {
        src: "/audio/sizzle.mp3",
        volume: 0.22,
        minIntervalMs: 200,
        pitchJitter: 0.08,
        maxVoices: 2,
    },
    /** The cannery's press strikes (0.54 s of lead-in, timed to the press coming down). */
    stamp: {
        src: "/audio/stamp.mp3",
        volume: 0.3,
        minIntervalMs: 200,
        pitchJitter: 0.05,
        maxVoices: 2,
    },
} as const satisfies Record<string, SoundDef>;

/** Tuning that depends on game values rather than on the sound itself. */
const TUNING = {
    /** Other people's footsteps fade out over this many metres from the player. */
    footstepRange: 30,
    /** Chopping and falling trees (the lumberjacks' too) fade out over this many metres. */
    treeRange: 30,
    /** A tree growing back is heard this far away (it is a reward to see, not a noise). */
    growRange: 22,
    /** Bears, ore rocks and the grill and cannery at work fade out over this many metres. */
    workRange: 26,
    /** Phone vibrations (ms) for a bear's bite, and for fainting. */
    biteVibrateMs: [0, 70, 40, 90],
    faintVibrateMs: [0, 80, 60, 120],
    /** Phone vibrations (ms) for the player's own blows: each hit, and the knockout. */
    hitVibrateMs: 12,
    knockoutVibrateMs: [0, 30, 40, 40],
    /** The club's heavy blow on a bear, and the blow that knocks it out. */
    clubVibrateMs: 28,
    clubKnockoutVibrateMs: [0, 45, 35, 70],
    /**
     * A bear's sounds are the same few at other pitches: the club's thud deeper for the heavy
     * blow and deeper still for the knockout, the bite's growl higher and quieter as it rears
     * up (the warning), and each piece of meat landing in the bag a pop a step higher.
     */
    clubRate: 0.82,
    knockoutRate: 0.62,
    rearingGrowl: { rate: 1.45, volume: 0.6 },
    meatPopStep: 0.1,
    /** A dodged pounce: the bear thumping into the snow, and a bright chime for the player. */
    dodge: { thumpRate: 0.7, chimeRate: 1.35 },
    /**
     * Phone vibrations (ms) for the player's own chopping: each axe hit (a little longer with
     * every blow), the tree's fall, a TIMBER milestone and a golden pine's jackpot.
     */
    chopVibrateMs: 10,
    chopVibrateStepMs: 5,
    fallVibrateMs: [0, 35, 30, 60],
    milestoneVibrateMs: [0, 20, 30, 20],
    goldenVibrateMs: [0, 40, 40, 40, 40, 90],
    /** Each blow on a tree plays this much higher than the one before. */
    chopStep: 0.09,
    /** The TIMBER chain's chime stops climbing after this many notes (two octaves). */
    timberTopNote: 10,
    /** A chain at least this long sighs out as it ends. */
    timberEndFrom: 3,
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

/**
 * The market's excitement, all from the game's own sounds at other pitches: the bell note of a
 * sale in the player's streak, a VIP setting off and paying, rush hour ringing in and out, and
 * a streak running out.
 */
const SALES = {
    streakVolume: 0.7,
    streakVibrateMs: 10,
    vipRate: 1.26,
    vipVolume: 0.8,
    vipVibrateMs: [0, 22, 30, 34],
    vipComingRate: 1.5,
    vipComingVolume: 0.7,
    rushRate: 1.12,
    rushFanfareRate: 1.33,
    rushFanfareVolume: 0.5,
    rushVibrateMs: [0, 30, 40, 30, 40, 50],
    calmRate: 0.7,
    streakEndRate: 0.62,
} as const;

// Pentatonic climb, with the highest note held for long streaks.
const CHAIN_NOTES = [0, 2, 4, 7, 9, 12] as const;
/** The TIMBER chain's scale: one octave of it, repeated an octave up. */
const TIMBER_NOTES = [0, 2, 4, 7, 9] as const;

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
        game.events.on("auroraCharged", ({ prize, burst }) => {
            if (prize > 0) {
                player.play("levelComplete", { rate: burst ? 1.22 : 1.08, volume: 0.7 });
                vibrate([18, 40, 28]);
            }
        }),
        game.events.on("skillHit", ({ kind, chain }) => {
            if (kind === "reel") return;
            const semitones = CHAIN_NOTES[Math.min(chain, CHAIN_NOTES.length) - 1] ?? 0;
            player.play("chime", { rate: 2 ** (semitones / 12) });
            vibrate(24);
        }),
        game.events.on("orderFilled", ({ feast }) => {
            player.play(feast ? "feast" : "purchase");
            vibrate([20, 28, 32]);
        }),
        game.events.on("playerDashed", () => {
            player.play("powder");
            vibrate(16);
        }),
        game.events.on("reelResult", ({ streak }) => {
            if (!streak) {
                player.play("pop", { rate: 0.72 });
                return;
            }
            player.play("treeGrow", { rate: 1 + 0.11 * Math.min(5, streak) });
            vibrate([18, 35, 15]);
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
        // Each blow on a tree is pitched a step higher than the last, up to the crack that fells it.
        game.events.on("treeChopHit", ({ tree, inventory, hit }) => {
            const volume = treeCloseness(tree);
            if (volume > 0) player.play("chop", { volume, rate: 0.9 + TUNING.chopStep * hit });
            if (isPlayer(inventory) && game.world.time - lastTap > 0.1) {
                lastTap = game.world.time;
                vibrate(TUNING.chopVibrateMs + TUNING.chopVibrateStepMs * hit);
            }
        }),
        // One crack, whoosh and thump per swing, however many trees it brings down.
        game.events.on("treeFelled", ({ tree, inventory, amount, golden }) => {
            const volume = treeCloseness(tree);
            if (volume <= 0) return;
            if (isPlayer(inventory)) {
                if (golden) {
                    player.play("unlock", { rate: 1.26 });
                    player.play("levelComplete", { rate: 1.4, volume: 0.55 });
                    vibrate([...TUNING.goldenVibrateMs]);
                }
                if (game.world.time === lastFall) return;
                lastFall = game.world.time;
                const crack = 0.9 + TUNING.chopStep * (BALANCE.forest.chopHits + 1);
                player.play("chop", { volume, rate: crack });
                vibrate([...TUNING.fallVibrateMs]);
            }
            player.play("treeFall", { volume });
            if (amount > 0) player.play(popFor(isPlayer(inventory)), { volume });
        }),
        // The TIMBER chain climbs a pentatonic scale, tree by tree; a milestone rings up its cash.
        game.events.on("timberChain", ({ chain, bonus }) => {
            if (chain > 1) {
                const step = Math.min(chain - 2, TUNING.timberTopNote);
                const semitones = (TIMBER_NOTES[step % 5] ?? 0) + 12 * Math.floor(step / 5);
                player.play("chime", { rate: 2 ** (semitones / 12), volume: 0.7 });
            }
            if (bonus > 0) {
                player.play("sale", { rate: 1.3 });
                vibrate([...TUNING.milestoneVibrateMs]);
            }
        }),
        game.events.on("timberChainEnded", ({ chain }) => {
            if (chain >= TUNING.timberEndFrom) player.play("powder", { rate: 0.8, volume: 0.5 });
        }),
        game.events.on("treeRegrown", ({ tree }) => {
            const at = getForestTrees(game)[tree];
            const volume = at ? closenessToPlayer(game, at.x, at.z, TUNING.growRange) : 0;
            if (volume > 0) player.play("treeGrow", { volume });
        }),
        game.events.on("bearHit", ({ inventory, fromX, fromZ }) => {
            const volume = closenessToPlayer(game, fromX, fromZ, TUNING.workRange);
            if (volume > 0) player.play("impact", { volume, rate: TUNING.clubRate });
            if (isPlayer(inventory)) vibrate(TUNING.clubVibrateMs);
        }),
        game.events.on("bearKnockedOut", ({ inventory, x, z }) => {
            const volume = closenessToPlayer(game, x, z, TUNING.workRange);
            if (volume <= 0) return;
            player.play("powder", { volume, rate: 0.77 });
            if (!isPlayer(inventory)) {
                player.play("workerPop", { volume });
                return;
            }
            player.play("bonk", { rate: TUNING.knockoutRate });
            vibrate([...TUNING.clubKnockoutVibrateMs]);
        }),
        game.events.on("meatLanded", ({ index }) => {
            player.play("pop", { rate: 1 + index * TUNING.meatPopStep });
            vibrate(10);
        }),
        game.events.on("bearRearing", ({ x, z }) => {
            const volume =
                closenessToPlayer(game, x, z, TUNING.workRange) * TUNING.rearingGrowl.volume;
            if (volume > 0) player.play("bearBite", { volume, rate: TUNING.rearingGrowl.rate });
        }),
        game.events.on("bearMissed", () => {
            player.play("powder", { rate: TUNING.dodge.thumpRate });
            player.play("chime", { rate: TUNING.dodge.chimeRate });
        }),
        game.events.on("bearBit", () => {
            player.play("bearBite");
            player.play("ouch");
            vibrate([...TUNING.biteVibrateMs]);
        }),
        game.events.on("playerFainted", () => {
            player.play("faint");
            vibrate([...TUNING.faintVibrateMs]);
        }),
        game.events.on("playerRespawned", () => player.play("wakeUp")),
        game.events.on("rockHit", ({ inventory, left, x, z }) => {
            const volume = closenessToPlayer(game, x, z, TUNING.workRange);
            if (volume <= 0) return;
            player.play("clink", { volume });
            player.play(popFor(isPlayer(inventory)), { volume });
            if (!isPlayer(inventory)) return;
            // The last chip off a rock: a puff and a firmer buzz.
            if (left === 0) {
                player.play("poof", { volume: 0.6, rate: 1.25 });
                vibrate([...TUNING.knockoutVibrateMs]);
            } else vibrate(TUNING.hitVibrateMs);
        }),
        game.events.on("rockRegrown", ({ rock }) => {
            const at = getOreRocks(getMapLevel(game.store.getState()))[rock];
            const volume = at ? closenessToPlayer(game, at.x, at.z, TUNING.growRange) : 0;
            if (volume > 0) player.play("treeGrow", { volume, rate: 1.12 });
        }),
        game.events.on("productionStarted", ({ building }) => {
            const { x, z } = MAP[building].center;
            const volume = closenessToPlayer(game, x, z, TUNING.workRange);
            if (volume > 0) player.play(building === "grill" ? "sizzle" : "stamp", { volume });
        }),
        // What a machine makes pops onto its pile: the full pop while the player works it.
        game.events.on("productionFinished", ({ building }) => {
            const { x, z } = MAP[building].center;
            const volume = closenessToPlayer(game, x, z, TUNING.workRange);
            const byPlayer = getProductionRuntime(game, building).playerOnPlate;
            if (volume > 0) player.play(popFor(byPlayer), { volume });
        }),
        // The payment chime; a sale in the player's own streak adds a bell note that climbs the
        // scale with the streak and a tap, and a VIP's a fanfare.
        game.events.on("saleCompleted", ({ streak, vip }) => {
            player.play("sale");
            if (streak >= 2) {
                const note = CHAIN_NOTES[Math.min(streak - 1, CHAIN_NOTES.length) - 1] ?? 0;
                player.play("chime", { rate: 2 ** (note / 12), volume: SALES.streakVolume });
                vibrate(SALES.streakVibrateMs);
            }
            if (vip) {
                player.play("unlock", { rate: SALES.vipRate, volume: SALES.vipVolume });
                vibrate([...SALES.vipVibrateMs]);
            }
        }),
        // A VIP setting off up the road twinkles; rush hour rings in with rising bells.
        game.events.on("vipArrived", () =>
            player.play("treeGrow", { rate: SALES.vipComingRate, volume: SALES.vipComingVolume }),
        ),
        game.events.on("rushStarted", () => {
            player.play("wakeUp", { rate: SALES.rushRate });
            player.play("levelComplete", {
                rate: SALES.rushFanfareRate,
                volume: SALES.rushFanfareVolume,
            });
            vibrate([...SALES.rushVibrateMs]);
        }),
        game.events.on("rushEnded", () => player.play("pop", { rate: SALES.calmRate })),
        game.events.on("saleStreakEnded", ({ tips }) => {
            if (tips > 0) player.play("pop", { rate: SALES.streakEndRate });
        }),
        // One pop per step of the collection, so it runs and climbs like unloading fish.
        game.events.on("cashCollected", ({ amount }) => {
            player.play("pop");
            if (game.world.economy.collectLeft > 0 && game.world.economy.collectLeft <= amount) {
                player.play("sale", { rate: 1.32 });
                vibrate(18);
            }
        }),
        // Money flowing into a plate is the same pop as every other handover; the run of
        // them climbs in pitch as the price fills.
        game.events.on("purchasePaid", () => player.play("pop")),
        game.events.on("purchaseCompleted", ({ purchase }) => {
            player.play("purchase");
            // Every hire has its own fanfare (`hireCall`, `hireLand`).
            if (PURCHASES[purchase].effect.kind !== "hire") player.play("unlock");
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
