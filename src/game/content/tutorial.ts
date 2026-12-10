/** Tutorial steps in order. Each step ends when its condition (tutorial feature) is met. */
export const TUTORIAL_STEPS = [
    "catch_fish",
    "sell_fish",
    "hire_fisherman",
    "hire_salesperson",
    "done",
] as const;

export type TutorialStepId = (typeof TUTORIAL_STEPS)[number];

/** One short line shown at the top of the screen during a step. */
export const TUTORIAL_HINTS: Readonly<Record<TutorialStepId, string | null>> = {
    catch_fish: "Stand by the ice hole to fish",
    sell_fish: "Bring fish to your booth and sell",
    hire_fisherman: "Hire a fisherman",
    hire_salesperson: "Hire a salesperson",
    done: null,
};
