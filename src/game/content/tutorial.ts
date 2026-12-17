/**
 * Tutorial steps in order. Each step ends when its condition (tutorial feature) is met. The first
 * part ends with the first fisherman (`done`): by then the loop is learned. It picks up again when
 * the map grows to level 2: chop trees for logs, bring them to the lumber yard's plot, then pay
 * for it (`PURCHASES.lumber_yard`): the log crib and the lumber camp go up, and it is `finished`
 * for good. Nothing else is ever guided.
 */
export const TUTORIAL_STEPS = [
    "catch_fish",
    "sell_fish",
    "collect_cash",
    "hire_fisherman",
    "done",
    "chop_logs",
    "deliver_logs",
    "build_yard",
    "finished",
] as const;

export type TutorialStepId = (typeof TUTORIAL_STEPS)[number];
