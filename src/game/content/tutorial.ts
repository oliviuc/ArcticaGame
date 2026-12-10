/** Tutorial steps in order. Each step ends when its condition (tutorial feature) is met. */
export const TUTORIAL_STEPS = [
    "catch_fish",
    "sell_fish",
    "collect_cash",
    "hire_fisherman",
    "hire_salesperson",
    "done",
] as const;

export type TutorialStepId = (typeof TUTORIAL_STEPS)[number];

/** Steps that show a hint line (text in `content/locales/`). The tutorial is over at `done`. */
export type TutorialHintStep = Exclude<TutorialStepId, "done">;
