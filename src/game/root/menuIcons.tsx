/** Line icons for the game menu; they draw with `currentColor` and the menu's stroke CSS. */

export function SoundIcon({ muted }: { muted: boolean }) {
    return (
        <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="currentColor" strokeLinejoin="round" />
            {muted ? (
                <path d="M16 9.5l5 5m0-5l-5 5" />
            ) : (
                <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.5a8 8 0 0 1 0 11" />
            )}
        </svg>
    );
}

export function GlobeIcon() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden>
            <circle cx="12" cy="12" r="8.5" />
            <path d="M3.5 12h17M12 3.5c-2.6 2.5-3.6 5.3-3.6 8.5s1 6 3.6 8.5c2.6-2.5 3.6-5.3 3.6-8.5S14.6 6 12 3.5z" />
        </svg>
    );
}

export function RestartIcon() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M5 12a7 7 0 1 0 2.1-5" />
            <path d="M5.5 3.5v4h4" />
        </svg>
    );
}
