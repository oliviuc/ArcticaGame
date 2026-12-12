"use client";

import { useFrame } from "@react-three/fiber";
import { useRef, type RefObject } from "react";
import { i18n } from "@/game/core/i18n/i18n";

/**
 * Keeps an element's text in step with a value read every frame, touching the DOM only when
 * the value (or the language) changes. `decorate` can update the element alongside, e.g.
 * toggle a warning class. Returns the ref to put on the element.
 */
export function useLiveText<T, E extends HTMLElement = HTMLSpanElement>(
    read: () => T,
    format: (value: T) => string,
    decorate?: (element: E, value: T) => void,
): RefObject<E | null> {
    const element = useRef<E>(null);
    const last = useRef<{ value: T | undefined; language: string }>({
        value: undefined,
        language: "",
    });
    useFrame(() => {
        const el = element.current;
        if (!el) return;
        const value = read();
        if (value === last.current.value && i18n.language === last.current.language) return;
        last.current.value = value;
        last.current.language = i18n.language;
        el.textContent = format(value);
        decorate?.(el, value);
    });
    return element;
}
