import { isLanguage, type Language } from "@/game/core/i18n/i18n";
import { readItem, writeItem } from "./browserStorage";

/** Preferences of this device, kept apart from the game save so a restart never resets them. */

const MUTED_KEY = "arctic-typhoon:muted";
const LANGUAGE_KEY = "arctic-typhoon:language";

export function loadMutedSetting(): boolean {
    return readItem(MUTED_KEY) === "1";
}

export function writeMutedSetting(muted: boolean): void {
    writeItem(MUTED_KEY, muted ? "1" : "0");
}

/** The language the player picked, or null when they never picked one. */
export function loadLanguageSetting(): Language | null {
    const value = readItem(LANGUAGE_KEY);
    return value !== null && isLanguage(value) ? value : null;
}

export function writeLanguageSetting(language: Language): void {
    writeItem(LANGUAGE_KEY, language);
}
