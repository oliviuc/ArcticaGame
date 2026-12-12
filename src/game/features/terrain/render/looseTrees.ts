/**
 * Trees drawn on their own for a moment instead of in their merged forest square, so they can
 * move: one being chopped shakes with every axe hit, one growing back springs up from a
 * sapling. Render-side only; the forest squares leave out every tree held here.
 */

/** Trees loose at once: the player's and both lumberjacks' trees, and a few growing back. */
export const LOOSE_SLOTS = 6;

export interface LooseTree {
    /** Tree index, or -1 for a free slot. */
    tree: number;
    kind: "chop" | "grow";
    /** When it was taken out (`performance.now()` seconds). */
    startedAt: number;
    /** The last axe hit, and how many so far. */
    hitAt: number;
    hits: number;
    /** Heading away from whoever is chopping it (it leans and shakes that way). */
    awayHeading: number;
    /** Handed back to its square, still drawn until the square has re-merged with it. */
    releasedAt: number;
}

export interface LooseTrees {
    readonly slots: LooseTree[];
    /** Called when a tree leaves or rejoins the squares. */
    readonly listeners: Set<() => void>;
}

/** After its last hit, a tree no one is chopping any more goes back to its square. */
const CHOP_IDLE_SECONDS = 1.4;
/** How long a regrown tree takes to spring up. */
export const GROW_SECONDS = 1.1;
/** A released tree stays drawn this long, until its square has re-merged with it. */
const HAND_BACK_SECONDS = 0.2;

export const nowSeconds = () => performance.now() / 1000;

export function createLooseTrees(): LooseTrees {
    return {
        slots: Array.from({ length: LOOSE_SLOTS }, () => ({
            tree: -1,
            kind: "chop" as const,
            startedAt: 0,
            hitAt: 0,
            hits: 0,
            awayHeading: 0,
            releasedAt: -1,
        })),
        listeners: new Set(),
    };
}

function notify(loose: LooseTrees): void {
    for (const listener of loose.listeners) listener();
}

/** Is `tree` drawn loose, so its square must leave it out? */
export function isTreeLoose(loose: LooseTrees, tree: number): boolean {
    for (const slot of loose.slots) {
        if (slot.tree === tree && slot.releasedAt < 0) return true;
    }
    return false;
}

function findSlot(loose: LooseTrees, tree: number): LooseTree | undefined {
    return loose.slots.find((slot) => slot.tree === tree);
}

/** Takes `tree` out of its square; false when every slot is busy (it just stays still). */
function take(loose: LooseTrees, tree: number, kind: LooseTree["kind"]): LooseTree | undefined {
    const slot = loose.slots.find((s) => s.tree === -1);
    if (!slot) return undefined;
    slot.tree = tree;
    slot.kind = kind;
    slot.startedAt = nowSeconds();
    slot.hits = 0;
    slot.releasedAt = -1;
    notify(loose);
    return slot;
}

/** An axe hit on `tree`, chopped by someone at `heading` radians from it. */
export function hitLooseTree(loose: LooseTrees, tree: number, awayHeading: number): void {
    const slot = findSlot(loose, tree) ?? take(loose, tree, "chop");
    if (!slot) return;
    if (slot.releasedAt >= 0) {
        slot.releasedAt = -1;
        notify(loose);
    }
    slot.kind = "chop";
    slot.hitAt = nowSeconds();
    slot.hits++;
    slot.awayHeading = awayHeading;
}

/** `tree` fell: its falling copy takes over at once. */
export function dropLooseTree(loose: LooseTrees, tree: number): void {
    const slot = findSlot(loose, tree);
    if (slot) slot.tree = -1;
}

/** `tree` grew back: it springs up on its own before joining its square. */
export function growLooseTree(loose: LooseTrees, tree: number): void {
    const slot = findSlot(loose, tree);
    if (slot) slot.tree = -1;
    take(loose, tree, "grow");
}

/** Hands back trees that are done moving, and frees slots their squares have taken over. */
export function stepLooseTrees(loose: LooseTrees, now: number): void {
    let changed = false;
    for (const slot of loose.slots) {
        if (slot.tree < 0) continue;
        if (slot.releasedAt >= 0) {
            if (now - slot.releasedAt > HAND_BACK_SECONDS) slot.tree = -1;
            continue;
        }
        const done =
            slot.kind === "chop"
                ? now - slot.hitAt > CHOP_IDLE_SECONDS
                : now - slot.startedAt > GROW_SECONDS;
        if (done) {
            slot.releasedAt = now;
            changed = true;
        }
    }
    if (changed) notify(loose);
}
