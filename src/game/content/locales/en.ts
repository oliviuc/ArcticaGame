/**
 * English text: the reference catalog. Every other language must have the same keys
 * (`Messages`). Content refers to text by id (`world.store`), never by English wording.
 * `{{name}}` is filled in by i18next.
 */
export const en = {
    hud: {
        level: "Level {{level}}",
        /** Shown in the carry chip when the bag is full. */
        max: "MAX",
        openMenu: "Open menu",
        closeMenu: "Close menu",
    },
    world: {
        /** Storage pads: put fish in, take fish out. */
        store: "Store",
        take: "Take",
        /** Tag over the player when the bag is full. */
        full: "FULL",
        storageFull: "Storage full",
        noFish: "No fish",
        /** The sign over the market stall. */
        market: "Market",
    },
    areaUnlocked: {
        title: "New area unlocked!",
        subtitle: "Your cabin is built. The forest is open!",
    },
    levelComplete: {
        title: "Fishing Business Established!",
        subtitle: "Level {{level}} complete. Keep it running!",
    },
    menu: {
        title: "Menu",
        paused: "Paused",
        sound: "Sound",
        soundOn: "On",
        soundOff: "Off",
        language: "Language",
        restart: "Restart game",
        restartQuestion: "Start over?",
        restartWarning: "All progress will be lost.",
        cancel: "Cancel",
        confirmRestart: "Restart",
        resume: "Resume",
    },
    contextLost:
        "Graphics were interrupted. They will come back in a moment; if not, reload the page. Your progress is saved.",
};

/** The shape every language catalog must match. */
export type Messages = typeof en;
