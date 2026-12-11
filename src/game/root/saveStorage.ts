import { parseSave, type CurrentSave } from "@/game/features/persistence";
import { readItem, removeItem, writeItem } from "./browserStorage";

const SAVE_KEY = "arctic-typhoon:save";

type LoadResult =
    | { readonly kind: "none" }
    | { readonly kind: "loaded"; readonly save: CurrentSave }
    | { readonly kind: "invalid"; readonly reason: string };

/** Reads the save from localStorage. A corrupt save is reported, not thrown. */
export function loadSave(): LoadResult {
    const raw = readItem(SAVE_KEY);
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
    return writeItem(SAVE_KEY, JSON.stringify(save));
}

export function clearSave(): void {
    removeItem(SAVE_KEY);
}
