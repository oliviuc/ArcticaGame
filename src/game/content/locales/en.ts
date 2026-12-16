/**
 * English text: the reference catalog. Every other language must have the same keys
 * (`Messages`). Content refers to text by id (`world.full`), never by English wording.
 * `{{name}}` is filled in by i18next.
 */
export const en = {
    hud: {
        /** Shown in the carry chip when the bag is full. */
        max: "MAX",
        openMenu: "Open menu",
        closeMenu: "Close menu",
    },
    world: {
        /** Tag over the player when the bag is full. */
        full: "FULL",
        /** Tag over the player while a bear has knocked them out (they wake up at home). */
        fainted: "KNOCKED OUT!",
        storageFull: "Storage full",
        noStock: "Out of stock",
        /** The sign on the market hall's roof. */
        market: "Market",
        /** The sign on a plot where something is being built. */
        build: "Build",
        /** The signs over the production buildings. */
        grill: "Grill",
        cannery: "Cannery",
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
