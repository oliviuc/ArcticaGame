import { Howl, Howler } from "howler";
import { keysOf } from "@/game/core/records";

export interface SoundDef {
    readonly src: string;
    readonly volume: number;
    /** Ignore repeats closer together than this (ms), so rapid events don't stack up. */
    readonly minIntervalMs?: number;
    /** Random pitch variation (+/-), keeps repeated sounds from feeling mechanical. */
    readonly pitchJitter?: number;
}

export interface SoundPlayer<Id extends string> {
    play(id: Id): void;
    setMuted(muted: boolean): void;
    dispose(): void;
}

/** Small wrapper over howler: preloads one-shot effects, throttles and mutes them. */
export function createSoundPlayer<Id extends string>(
    defs: Readonly<Record<Id, SoundDef>>,
): SoundPlayer<Id> {
    const howls = new Map<Id, Howl>();
    const lastPlayed = new Map<Id, number>();
    for (const id of keysOf(defs)) {
        const def = defs[id];
        howls.set(id, new Howl({ src: [def.src], volume: def.volume, preload: true }));
    }
    return {
        play(id) {
            const def = defs[id];
            const now = performance.now();
            if (now - (lastPlayed.get(id) ?? -Infinity) < (def.minIntervalMs ?? 0)) return;
            lastPlayed.set(id, now);
            const howl = howls.get(id);
            if (!howl) return;
            const soundId = howl.play();
            if (def.pitchJitter) howl.rate(1 + (Math.random() * 2 - 1) * def.pitchJitter, soundId);
        },
        setMuted(muted) {
            Howler.mute(muted);
        },
        dispose() {
            for (const howl of howls.values()) howl.unload();
            howls.clear();
        },
    };
}
