/**
 * Tutorial steps in order. Each step ends when its condition (tutorial feature) is met. The first
 * part ends with the first fisherman (`done`): by then the loop is learned. It picks up again when
 * the map grows to level 2: chop trees for logs, then bring them to the sawmill's plot.
 */
export const TUTORIAL_STEPS = [
    "catch_fish",
    "sell_fish",
    "collect_cash",
    "hire_fisherman",
    "done",
    "chop_logs",
    "deliver_logs",
    "finished",
] as const;

/** Logs to chop (three trees) and bring to the sawmill's plot in the level 2 tutorial. */
export const TUTORIAL_LOGS = 6;

export type TutorialStepId = (typeof TUTORIAL_STEPS)[number];
