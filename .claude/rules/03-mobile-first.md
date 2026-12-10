# Mobile-first

- The game column is **max 600px wide**, centered (`.game-shell` in `src/app/globals.css`), height `100dvh`. Design and test at ~390x844 first.
- **Touch controls are primary.** Thumb-reachable controls in the bottom half, targets of at least 48px, no hover-only interactions, respect safe areas (`env(safe-area-inset-*)`). Keyboard/mouse is only a dev convenience.
- Browser gestures are disabled globally (scroll, pinch-zoom, text selection, callout). Don't re-enable them.
