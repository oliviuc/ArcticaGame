/**
 * English text: the reference catalog. Every other language must have the same keys
 * (`Messages`). Content refers to text by id (`world.full`), never by English wording.
 * `{{name}}` is filled in by i18next.
 */
export const en = {
    hud: {
        chain: "Combo",
        timber: "Timber",
        goldenPine: "Golden pine!",
        map: "Village map",
        you: "You",
        next: "Next stop",
        fishingTip:
            "Tap anywhere while the marker is in the green for double fish. Missed it? Keep still for the automatic catch.",
        boat: "First fisherman",
        boatInfo: "Auto fishing and cabin upgrades",
        cabin: "Cabin",
        cabinInfo: "Forest gates and logging",
        yard: "Log storage",
        yardInfo: "Log storage and lumberjacks",
        fire: "Grill",
        fireInfo: "Bears and hunters",
        factory: "Cannery",
        factoryInfo: "Crystal ore and miners",
        wildTitle: "Bears on the loose!",
        wildText: "They roam the woods beyond the gates. Bring their meat to the grill.",
        yardTitle: "Log storage open!",
        yardText: "Hire lumberjacks and build the grill next.",
        trailsTitle: "Crystal ore unlocked!",
        trailsText: "Mine it past the west gate. The cannery needs metal and fish.",

        level: "Level {{level}}",
        quest: "Quest",
        move: "Move",
        drag: "Drag to move",
        perfect: "Perfect!",
        miss: "Missed!",
        catch_fish: "Catch your first fish",
        sell_fish: "Sell fish at the market",
        collect_cash: "Pick up your cash",
        hire_fisherman: "Hire a fisherman",
        chop_logs: "Gather logs",
        deliver_logs: "Take logs to the yard",
        build_yard: "Build the lumber yard",
        restock: "Fetch fish from storage",
        earn: "Earn for a fisherman",
        /** Serving at a counter in person: the run of sales, its tips, and what it leads to. */
        saleStreak: "Sale streak",
        saleTip: "tip",
        rushIn: "Rush hour in {{n}}",
        streakOver: "{{n}} sales in a row!",
        rushHour: "Rush hour!",
        rushPerk: "Crowds pour in · tips ×{{factor}}",
        vipComing: "VIP! Serve them in {{seconds}}s for ×{{factor}} pay",
        vipServed: "VIP served!",
        vipLeft: "The VIP got tired of waiting",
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
        dodged: "DODGED!",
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
        subtitle: "Walk up to trees to gather logs!",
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
