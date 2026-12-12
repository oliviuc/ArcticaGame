"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
    LANGUAGE_IDS,
    LANGUAGES,
    useLanguage,
    useTranslation,
    type Language,
} from "@/game/core/i18n/i18n";
import type { UiFeedbackId } from "@/game/root/gameSounds";
import { GlobeIcon, RestartIcon, SoundIcon } from "./menuIcons";

interface GameMenuProps {
    readonly open: boolean;
    readonly onOpenChange: (open: boolean) => void;
    readonly muted: boolean;
    readonly onMutedChange: (muted: boolean) => void;
    readonly onLanguageChange: (language: Language) => void;
    /** Called once the player confirmed; the save is wiped and a new game starts. */
    readonly onRestart: () => void;
    /** A sound and a light tap for each interaction. */
    readonly playFeedback: (id: UiFeedbackId) => void;
}

/**
 * Top-right menu: sound, language and restart. The game is paused while it is open (the
 * root stops the canvas). Always mounted so it can animate out; closed parts are inert.
 */
export function GameMenu({
    open,
    onOpenChange,
    muted,
    onMutedChange,
    onLanguageChange,
    onRestart,
    playFeedback,
}: GameMenuProps) {
    const { t } = useTranslation();
    const language = useLanguage();
    const [confirming, setConfirming] = useState(false);
    const [wasOpen, setWasOpen] = useState(open);
    const panel = useRef<HTMLDivElement>(null);
    const toggle = useRef<HTMLButtonElement>(null);
    const panelId = useId();
    const titleId = useId();

    // Every opening starts without the restart question.
    if (open !== wasOpen) {
        setWasOpen(open);
        if (open) setConfirming(false);
    }

    const setOpen = (next: boolean) => {
        playFeedback(next ? "open" : "close");
        onOpenChange(next);
    };

    // Focus moves into the dialog when it opens and back to the button when it closes (only if
    // it was inside, so a tap elsewhere doesn't steal it). Before paint, while still focusable.
    useLayoutEffect(() => {
        if (open) panel.current?.focus({ preventScroll: true });
        else if (panel.current?.contains(document.activeElement))
            toggle.current?.focus({ preventScroll: true });
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            playFeedback("close");
            onOpenChange(false);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, onOpenChange, playFeedback]);

    const languageIndex = LANGUAGE_IDS.indexOf(language);

    return (
        <div className={`game-menu${open ? " is-open" : ""}`}>
            <div className="game-menu__backdrop" aria-hidden onClick={() => setOpen(false)} />
            <button
                ref={toggle}
                type="button"
                className="hud-button menu-toggle"
                aria-label={open ? t("hud.closeMenu") : t("hud.openMenu")}
                aria-expanded={open}
                aria-controls={panelId}
                data-testid="menu-button"
                onClick={() => setOpen(!open)}
            >
                <span className="menu-toggle__bars" aria-hidden>
                    <span />
                    <span />
                    <span />
                </span>
            </button>

            <div
                ref={panel}
                id={panelId}
                className="game-menu__panel"
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                tabIndex={-1}
                inert={!open}
                data-testid="menu"
            >
                <header className="game-menu__header">
                    <h2 id={titleId} className="game-menu__title">
                        {t("menu.title")}
                    </h2>
                    <span className="game-menu__paused">
                        <span className="game-menu__paused-icon" aria-hidden />
                        {t("menu.paused")}
                    </span>
                </header>

                <div className="menu-row">
                    <span className="menu-icon menu-icon--sound">
                        <SoundIcon muted={muted} />
                    </span>
                    <span className="menu-row__text">
                        <span className="menu-row__label" id={`${panelId}-sound`}>
                            {t("menu.sound")}
                        </span>
                        <span className="menu-row__value">
                            {muted ? t("menu.soundOff") : t("menu.soundOn")}
                        </span>
                    </span>
                    <button
                        type="button"
                        role="switch"
                        className="menu-switch"
                        aria-checked={!muted}
                        aria-labelledby={`${panelId}-sound`}
                        data-testid="menu-sound"
                        onClick={() => {
                            onMutedChange(!muted);
                            playFeedback("toggle"); // after unmuting, so turning sound on is heard
                        }}
                    >
                        <span className="menu-switch__knob" />
                    </button>
                </div>

                <div className="menu-row menu-row--stacked">
                    <div className="menu-row__head">
                        <span className="menu-icon menu-icon--language">
                            <GlobeIcon />
                        </span>
                        <span className="menu-row__label" id={`${panelId}-language`}>
                            {t("menu.language")}
                        </span>
                    </div>
                    <div
                        className="menu-segment"
                        role="radiogroup"
                        aria-labelledby={`${panelId}-language`}
                    >
                        <span
                            className="menu-segment__thumb"
                            aria-hidden
                            style={{
                                width: `calc((100% - 8px) / ${LANGUAGE_IDS.length})`,
                                transform: `translateX(${languageIndex * 100}%)`,
                            }}
                        />
                        {LANGUAGE_IDS.map((id) => (
                            <button
                                key={id}
                                type="button"
                                role="radio"
                                lang={id}
                                aria-checked={id === language}
                                className="menu-segment__option"
                                data-testid={`menu-language-${id}`}
                                onClick={() => {
                                    if (id === language) return;
                                    onLanguageChange(id);
                                    playFeedback("select");
                                }}
                            >
                                {LANGUAGES[id]}
                            </button>
                        ))}
                    </div>
                </div>

                <div className={`menu-restart${confirming ? " is-confirming" : ""}`}>
                    <button
                        type="button"
                        className="menu-button menu-button--soft-danger"
                        aria-expanded={confirming}
                        data-testid="menu-restart"
                        onClick={() => {
                            setConfirming(!confirming);
                            playFeedback(confirming ? "close" : "warn");
                        }}
                    >
                        <span className="menu-button__icon">
                            <RestartIcon />
                        </span>
                        {t("menu.restart")}
                    </button>
                    <div className="menu-restart__confirm" inert={!confirming}>
                        <div className="menu-restart__inner">
                            <p className="menu-restart__question">
                                <strong>{t("menu.restartQuestion")}</strong>{" "}
                                {t("menu.restartWarning")}
                            </p>
                            <div className="menu-restart__actions">
                                <button
                                    type="button"
                                    className="menu-button menu-button--neutral"
                                    onClick={() => {
                                        setConfirming(false);
                                        playFeedback("close");
                                    }}
                                >
                                    {t("menu.cancel")}
                                </button>
                                <button
                                    type="button"
                                    className="menu-button menu-button--danger"
                                    data-testid="menu-restart-confirm"
                                    onClick={() => {
                                        playFeedback("confirm");
                                        onRestart();
                                    }}
                                >
                                    {t("menu.confirmRestart")}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="game-menu__footer">
                    <button
                        type="button"
                        className="menu-button menu-button--primary"
                        data-testid="menu-resume"
                        onClick={() => setOpen(false)}
                    >
                        <span className="menu-button__play" aria-hidden />
                        {t("menu.resume")}
                    </button>
                </div>
            </div>
        </div>
    );
}
