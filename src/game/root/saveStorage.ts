import { parseSave, type CurrentSave } from "@/game/features/persistence";

const SAVE_KEY = "arctic-typhoon:save";
const MUTED_KEY = "arctic-typhoon:muted";

export type LoadResult =
    | { readonly kind: "none" }
    | { readonly kind: "loaded"; readonly save: CurrentSave }
    | { readonly kind: "invalid"; readonly reason: string };

/** Reads the save from localStorage. A corrupt save is reported, not thrown. */
export function loadSave(): LoadResult {
    let raw: string | null;
    try {
        raw = window.localStorage.getItem(SAVE_KEY);
    } catch (error) {
        return { kind: "invalid", reason: `storage unavailable: ${String(error)}` };
    }
    if (raw === null) return { kind: "none" };
    let json: unknown;
    try {
        json = JSON.parse(raw);
    } catch {
        return { kind: "invalid", reason: "not JSON" };
    }
    const parsed = parseSave(json);
    return parsed.ok
        ? { kind: "loaded", save: parsed.save }
        : { kind: "invalid", reason: parsed.reason };
}

/** Returns false if storage is full or blocked (private mode); the game keeps running. */
export function writeSave(save: CurrentSave): boolean {
    try {
        window.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
        return true;
    } catch (error) {
        console.warn("Could not save progress", error);
        return false;
    }
}

export function clearSave(): void {
    try {
        window.localStorage.removeItem(SAVE_KEY);
    } catch (error) {
        console.warn("Could not clear save", error);
    }
}

/** Sound preference; a device setting, not part of the game save. */
export function loadMutedSetting(): boolean {
    try {
        return window.localStorage.getItem(MUTED_KEY) === "1";
    } catch (error) {
        console.warn("Could not read sound setting", error);
        return false;
    }
}

export function writeMutedSetting(muted: boolean): void {
    try {
        window.localStorage.setItem(MUTED_KEY, muted ? "1" : "0");
    } catch (error) {
        console.warn("Could not save sound setting", error);
    }
}
