import { createInstance } from "i18next";
import { useSyncExternalStore } from "react";
import { initReactI18next } from "react-i18next";
import { en, type Messages } from "@/game/content/locales/en";
import { ru } from "@/game/content/locales/ru";
import { isKeyOf, keysOf } from "@/game/core/records";

/**
 * i18next setup for all display text. Catalogs are bundled (they are tiny), so language
 * changes are synchronous and nothing loads over the network. Components translate with
 * `useTranslation()` from this module, which also guarantees the instance is initialised.
 */

/** Supported languages, each named in its own language (as shown in the picker). */
export const LANGUAGES = { en: "English", ru: "Русский" } as const;
export type Language = keyof typeof LANGUAGES;
export const LANGUAGE_IDS = keysOf(LANGUAGES);

const DEFAULT_LANGUAGE: Language = "en";

const RESOURCES = {
    en: { translation: en },
    ru: { translation: ru },
} satisfies Record<Language, { translation: Messages }>;

declare module "i18next" {
    interface CustomTypeOptions {
        defaultNS: "translation";
        resources: { translation: Messages };
    }
}

export const i18n = createInstance();

void i18n.use(initReactI18next).init({
    resources: RESOURCES,
    lng: DEFAULT_LANGUAGE,
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: LANGUAGE_IDS,
    initAsync: false,
    // React already escapes text.
    interpolation: { escapeValue: false },
});

export { useTranslation } from "react-i18next";

export function isLanguage(value: string): value is Language {
    return isKeyOf(LANGUAGES, value);
}

/** The first supported language in the browser's preference list (`navigator.languages`). */
export function detectLanguage(preferred: readonly string[]): Language {
    for (const tag of preferred) {
        const base = tag.toLowerCase().split("-")[0] ?? "";
        if (isLanguage(base)) return base;
    }
    return DEFAULT_LANGUAGE;
}

export function getLanguage(): Language {
    return isLanguage(i18n.language) ? i18n.language : DEFAULT_LANGUAGE;
}

/** Switches every translated text at once (components re-render through `useTranslation`). */
export function setLanguage(language: Language): void {
    void i18n.changeLanguage(language);
}

const subscribeLanguage = (onChange: () => void) => {
    i18n.on("languageChanged", onChange);
    return () => i18n.off("languageChanged", onChange);
};

/** The current language; re-renders the component when it changes. */
export function useLanguage(): Language {
    return useSyncExternalStore(subscribeLanguage, getLanguage, () => DEFAULT_LANGUAGE);
}

const numberFormats = new Map<string, Intl.NumberFormat>();

/** A whole number with the current language's digit grouping (1,250 / 1 250). */
export function formatNumber(value: number): string {
    const language = i18n.language;
    let format = numberFormats.get(language);
    if (!format) {
        format = new Intl.NumberFormat(language, { maximumFractionDigits: 0 });
        numberFormats.set(language, format);
    }
    return format.format(value);
}
