import { Howl, Howler } from "howler";
import { keysOf } from "@/game/core/records";

export interface SoundDef {
    readonly src: string;
    readonly volume: number;
    /** Ignore repeats closer together than this (ms), so rapid events don't stack up. */
    readonly minIntervalMs?: number;
    /** Random pitch variation (+/-), keeps repeated sounds from feeling mechanical. */
    readonly pitchJitter?: number;
    /** Most copies of this sound playing at once; further plays are skipped. Default 2. */
    readonly maxVoices?: number;
    /**
     * Rapid repeats climb in pitch: each play within `resetMs` of the previous one raises the
     * rate by `step`, up to `max` above normal. Makes sequences (deposits, cash) build up.
     */
    readonly streak?: { readonly step: number; readonly max: number; readonly resetMs: number };
}

export interface PlayOptions {
    /** Playback rate (pitch) before jitter and streak, default 1. */
    readonly rate?: number;
    /** Multiplies the sound's volume, default 1. */
    readonly volume?: number;
}

export interface SoundPlayer<Id extends string> {
    play(id: Id, options?: PlayOptions): void;
    setMuted(muted: boolean): void;
    dispose(): void;
}

/** Across all sounds: past this many voices, new sounds are skipped until some finish. */
const MAX_TOTAL_VOICES = 10;
const DEFAULT_MAX_VOICES = 2;

interface Channel {
    readonly howl: Howl;
    lastPlayed: number;
    streak: number;
    /** End times (ms) of the voices started recently; pruned on each play. */
    readonly voiceEnds: number[];
}

/** Drops finished voices and returns how many are still playing. */
function activeVoices(ends: number[], now: number): number {
    let write = 0;
    for (const end of ends) if (end > now) ends[write++] = end;
    ends.length = write;
    return write;
}

/**
 * Small wrapper over howler: preloads one-shot effects once and reuses them, throttles
 * repeats, caps overlapping voices (per sound and in total), and varies pitch.
 */
export function createSoundPlayer<Id extends string>(
    defs: Readonly<Record<Id, SoundDef>>,
): SoundPlayer<Id> {
    const channels = new Map<Id, Channel>();
    for (const id of keysOf(defs)) {
        const def = defs[id];
        channels.set(id, {
            howl: new Howl({ src: [def.src], volume: def.volume, preload: true }),
            lastPlayed: -Infinity,
            streak: 0,
            voiceEnds: [],
        });
    }
    const totalVoices = (now: number) => {
        let total = 0;
        for (const channel of channels.values()) total += activeVoices(channel.voiceEnds, now);
        return total;
    };

    return {
        play(id, options) {
            const def = defs[id];
            const channel = channels.get(id);
            if (!channel) return;
            const now = performance.now();
            const sinceLast = now - channel.lastPlayed;
            if (sinceLast < (def.minIntervalMs ?? 0)) return;
            if (activeVoices(channel.voiceEnds, now) >= (def.maxVoices ?? DEFAULT_MAX_VOICES))
                return;
            if (totalVoices(now) >= MAX_TOTAL_VOICES) return;

            channel.streak = def.streak && sinceLast <= def.streak.resetMs ? channel.streak + 1 : 0;
            channel.lastPlayed = now;
            const climb = def.streak
                ? Math.min(channel.streak * def.streak.step, def.streak.max)
                : 0;
            const jitter = def.pitchJitter ? (Math.random() * 2 - 1) * def.pitchJitter : 0;
            const rate = (options?.rate ?? 1) * (1 + climb + jitter);

            const voice = channel.howl.play();
            channel.howl.rate(rate, voice);
            if (options?.volume !== undefined) {
                channel.howl.volume(def.volume * options.volume, voice);
            }
            // The length is unknown until the file has loaded; count the voice briefly anyway.
            const seconds = channel.howl.duration() || 0.3;
            channel.voiceEnds.push(now + (seconds / rate) * 1000);
        },
        setMuted(muted) {
            Howler.mute(muted);
        },
        dispose() {
            for (const channel of channels.values()) channel.howl.unload();
            channels.clear();
        },
    };
}
