import { describe, expect, it } from "vitest";
import {
    createLooseTrees,
    dropLooseTree,
    GROW_SECONDS,
    growLooseTree,
    hitLooseTree,
    isTreeLoose,
    LOOSE_SLOTS,
    nowSeconds,
    stepLooseTrees,
} from "./looseTrees";

describe("loose trees", () => {
    it("takes a tree out of its square at the first hit and drops it as it falls", () => {
        const loose = createLooseTrees();
        let changes = 0;
        loose.listeners.add(() => changes++);
        hitLooseTree(loose, 7, 0);
        hitLooseTree(loose, 7, 0);
        expect(isTreeLoose(loose, 7)).toBe(true);
        expect(changes).toBe(1);
        expect(loose.slots.find((slot) => slot.tree === 7)?.hits).toBe(2);
        dropLooseTree(loose, 7);
        expect(isTreeLoose(loose, 7)).toBe(false);
    });

    it("hands an abandoned tree back to its square, and frees the slot once it has re-merged", () => {
        const loose = createLooseTrees();
        hitLooseTree(loose, 3, 0);
        const now = nowSeconds();
        stepLooseTrees(loose, now + 0.5);
        expect(isTreeLoose(loose, 3)).toBe(true);
        stepLooseTrees(loose, now + 2);
        expect(isTreeLoose(loose, 3)).toBe(false); // the square takes it back...
        expect(loose.slots.some((slot) => slot.tree === 3)).toBe(true); // ...still drawn meanwhile
        stepLooseTrees(loose, now + 3);
        expect(loose.slots.some((slot) => slot.tree === 3)).toBe(false);
    });

    it("springs a regrown tree up on its own, then hands it back", () => {
        const loose = createLooseTrees();
        growLooseTree(loose, 5);
        expect(isTreeLoose(loose, 5)).toBe(true);
        stepLooseTrees(loose, nowSeconds() + GROW_SECONDS + 0.1);
        expect(isTreeLoose(loose, 5)).toBe(false);
    });

    it("leaves trees in their squares when every slot is busy", () => {
        const loose = createLooseTrees();
        for (let tree = 0; tree < LOOSE_SLOTS; tree++) hitLooseTree(loose, tree, 0);
        hitLooseTree(loose, 99, 0);
        expect(isTreeLoose(loose, 99)).toBe(false);
    });
});
