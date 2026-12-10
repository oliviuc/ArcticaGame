import { afterEach, describe, expect, it } from "vitest";
import { en } from "@/game/content/locales/en";
import { ru } from "@/game/content/locales/ru";
import { detectLanguage, formatNumber, getLanguage, i18n, setLanguage } from "./i18n";

/** Every leaf string of a catalog, keyed by its dotted path. */
function flatten(catalog: object, prefix = ""): Map<string, unknown> {
    const out = new Map<string, unknown>();
    for (const [key, value] of Object.entries(catalog)) {
        const path = prefix ? `${prefix}.${key}` : key;
        if (typeof value === "object" && value !== null) {
            for (const [k, v] of flatten(value, path)) out.set(k, v);
        } else out.set(path, value);
    }
    return out;
}

/** `{{name}}` placeholders in a string, sorted. */
const placeholders = (text: unknown) =>
    [...String(text).matchAll(/{{\s*(\w+)\s*}}/g)].map((m) => m[1]).sort();

describe("i18n", () => {
    afterEach(() => setLanguage("en"));

    it("has every English text in Russian, non-empty and with the same placeholders", () => {
        const english = flatten(en);
        const russian = flatten(ru);
        expect([...russian.keys()].sort()).toEqual([...english.keys()].sort());
        for (const [key, text] of russian) {
            expect(typeof text === "string" && text.trim().length > 0, key).toBe(true);
            expect(placeholders(text), key).toEqual(placeholders(english.get(key)));
        }
    });

    it("picks the first supported browser language, else English", () => {
        expect(detectLanguage(["ru-RU", "en-US"])).toBe("ru");
        expect(detectLanguage(["de-DE", "RU"])).toBe("ru");
        expect(detectLanguage(["en-GB"])).toBe("en");
        expect(detectLanguage(["fr-FR", "de"])).toBe("en");
        expect(detectLanguage([])).toBe("en");
    });

    it("switches all text and number formats at once", () => {
        expect(i18n.t("tutorial.catch_fish")).toBe("Stand by the ice hole to fish");
        expect(i18n.t("hud.level", { level: 1 })).toBe("Level 1");
        expect(formatNumber(1250)).toBe("1,250");

        setLanguage("ru");
        expect(getLanguage()).toBe("ru");
        expect(i18n.t("tutorial.catch_fish")).toBe("Встань у лунки, чтобы ловить рыбу");
        expect(i18n.t("hud.level", { level: 1 })).toBe("Уровень 1");
        expect(formatNumber(1250).replace(/\s/g, " ")).toBe("1 250");
        expect(formatNumber(49.6)).toBe("50");
    });
});
