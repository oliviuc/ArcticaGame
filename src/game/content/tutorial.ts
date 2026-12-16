/**
 * Tutorial steps in order. Each step ends when its condition (tutorial feature) is met. The first
 * part ends with the first fisherman (`done`): by then the loop is learned. It picks up again when
 * the map grows to level 2: chop trees for logs, bring them to the lumber yard's plot, then pay
 * for it (`PURCHASES.lumber_yard`): the log crib and the lumber camp go up (`finished`). Then on
 * to the grill (logs again), a bear hunt and the first steaks, and the cannery (metal mined from
 * the ore rocks), after which it is `complete`.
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
    "build_grill",
    "hunt_meat",
    "cook_meat",
    "build_cannery",
    "complete",
] as const;

export type TutorialStepId = (typeof TUTORIAL_STEPS)[number];
