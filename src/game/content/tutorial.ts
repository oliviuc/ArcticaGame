/**
 * Tutorial steps in order. Each step ends when its condition (tutorial feature) is met. It ends
 * with the first fisherman: by then the loop is learned, and the rest is left to the player.
 */
export const TUTORIAL_STEPS = [
    "catch_fish",
    "sell_fish",
    "collect_cash",
    "hire_fisherman",
    "done",
] as const;

export type TutorialStepId = (typeof TUTORIAL_STEPS)[number];
