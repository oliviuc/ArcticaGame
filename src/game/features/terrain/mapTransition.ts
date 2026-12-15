import { STEP_SECONDS } from "@/game/content/balance";
import { MAP_LEVELS, type MapLevel } from "@/game/content/mapLevels";
import type { Point } from "@/game/core/math/vec2";
import { leaveScale, popScale } from "@/game/core/render/motion/popIn";
import type { SquashMove } from "@/game/core/render/motion/squash";
import type { Game } from "@/game/state/game";
import type { MapGrowth } from "@/game/state/gameWorld";
import { getMapLevel } from "./terrain";

/**
 * How the map changes when it grows. Presentation only: the bigger map is playable at once.
 *
 * First the ground is cleared, fast: everything of the smaller map that the bigger one drops or
 * moves (the hut, the fence, the bushes, the rock walls, decoration, the paths, the market and
 * whoever stands at it) hops and squashes away in a quick ripple out from the house; the old rock
 * walls are pushed outwards as they sink, and the new ones rise right behind that ripple
 * (`followingSize`), so the world is never without its walls for long. Then everything else the
 * bigger map adds or moved springs up, all at once: the cabin first, the rest in a ripple out to
 * the furthest trees. Something that moved (the market) is shown flying from its old place to its new one in
 * between (RevealEffects).
 *
 * Two rules keep it clean, and new things must keep them (docs/FEATURES.md, terrain):
 * - Nothing new stands where something old still is: at every distance from the house, the new
 *   ripple starts only after the old one has finished there (`MAP_TRANSITION` is tested for it).
 * - The ground is never empty for long: the centre is bare for about a tenth of a second, the
 *   rest even less, so going away is quick and short, and springing up follows straight on.
 *
 * Times are seconds since the map grew: going away takes the first 0.5 s, springing up the
 * next second (`MAP_TRANSITION_SECONDS`, 1.5 s), and the camera, pulled back over the whole map
 * meanwhile, comes back to the player over the half second after that (useMapReveal.ts).
 */
export const MAP_TRANSITION = {
    /** The first piece goes, as the camera sets off outwards. */
    clearStart: 0.05,
    /** From the nearest piece going to the furthest. */
    clearSpread: 0.05,
    /** One piece going: a small hop, then down to nothing. Everything has gone by 0.5 s. */
    leave: 0.4,
    /**
     * The first new piece (the cabin) springs up, once everything old has gone. Further out the
     * new ripple runs slower than the old one, so it never catches it.
     */
    placeStart: 0.5,
    /** From the nearest new piece springing up to the furthest tree. */
    placeSpread: 0.35,
    /** One piece springing up. Everything has settled by 1.5 s. */
    pop: 0.65,
    /** The cabin springing up, squashed wide at first. */
    house: 0.9,
    /** How far the cliffs stand beyond the world's edge, in metres. */
    cliffs: 30,
} as const;

/** Everything has settled by then. */
export const MAP_TRANSITION_SECONDS =
    MAP_TRANSITION.placeStart + MAP_TRANSITION.placeSpread + MAP_TRANSITION.pop;

/** The time when no transition plays: everything stands at the current level, as built. */
export const MAP_TRANSITION_IDLE = 1e6;

/** When the map last grew in this session (from what level, and when), or null. */
export function getMapGrowth(game: Game): MapGrowth | null {
    return game.world.terrain.growth;
}

/**
 * Seconds since the map grew, at `alpha` of the way to the next simulation step; IDLE if it
 * has not grown in this session (a map loaded already big shows no transition).
 */
export function getMapTransitionTime(game: Game, alpha: number): number {
    const growth = game.world.terrain.growth;
    if (!growth) return MAP_TRANSITION_IDLE;
    return Math.max(game.world.time + alpha * STEP_SECONDS - growth.at, 0);
}

/** True while the transition plays (pieces are going or springing up). */
export function isMapTransitionPlaying(game: Game, alpha: number): boolean {
    return getMapTransitionTime(game, alpha) < MAP_TRANSITION_SECONDS;
}

/** The ripples run out from the middle of the house the map grew to. */
export function transitionOrigin(level: MapLevel): Point {
    return MAP_LEVELS[level].house.center;
}

/** How far from `origin` anything of `level` stands (cliffs included), in metres. */
export function transitionReach(level: MapLevel, origin: Point): number {
    const { world } = MAP_LEVELS[level];
    const dx = Math.max(origin.x - world.minX, world.maxX - origin.x);
    const dz = Math.max(origin.z - world.minZ, world.maxZ - origin.z);
    return Math.hypot(dx, dz) + MAP_TRANSITION.cliffs;
}

/** When a piece `distance` of `reach` metres from the origin starts going. */
export function leavingAt(distance: number, reach: number): number {
    return MAP_TRANSITION.clearStart + MAP_TRANSITION.clearSpread * Math.min(distance / reach, 1);
}

/** When a piece `distance` of `reach` metres from the origin starts springing up. */
export function arrivingAt(distance: number, reach: number): number {
    return MAP_TRANSITION.placeStart + MAP_TRANSITION.placeSpread * Math.min(distance / reach, 1);
}

/** When a piece `distance` of `reach` metres from the origin has gone. */
export function goneAt(distance: number, reach: number): number {
    return leavingAt(distance, reach) + MAP_TRANSITION.leave;
}

/** Size of a piece that goes (1 as built, 0 gone), `elapsed` seconds in. */
export function leavingSize(elapsed: number, distance: number, reach: number): number {
    return leaveScale((elapsed - leavingAt(distance, reach)) / MAP_TRANSITION.leave);
}

/**
 * Size of a new piece that springs up right behind the clearing rather than with the placing
 * (the rock walls): as soon as nothing old is left at its distance, or once the clearing has
 * finished if it stands further out than anything old. So the walls are never gone for long:
 * they read as pushed back.
 */
export function followingSize(elapsed: number, distance: number, leaveReach: number): number {
    const at = goneAt(Math.min(distance, leaveReach), leaveReach);
    return popScale((elapsed - at) / MAP_TRANSITION.pop);
}

/** Size of a piece that springs up (0 not yet, ~1.15 at its overshoot, then 1). */
export function arrivingSize(elapsed: number, distance: number, reach: number): number {
    return popScale((elapsed - arrivingAt(distance, reach)) / MAP_TRANSITION.pop);
}

/** Where something stands at each map level; null at a level that does not have it. */
export type MapPlaces = (level: MapLevel) => Point | null;

/**
 * Writes how something drawn at its place at the current level shows during the transition:
 * if it moved, it goes from its old place (offset back there) with the clearing, then springs
 * up at the new one with the rest; if it is new, it only springs up; if it stays, it stands.
 */
export function moveWithMap(
    game: Game,
    alpha: number,
    places: MapPlaces,
    out: SquashMove,
): SquashMove {
    const growth = game.world.terrain.growth;
    const level = getMapLevel(game.store.getState());
    const now = places(level);
    const was = growth ? places(growth.from) : now;
    if (now && was && now.x === was.x && now.z === was.z) return stand(out);
    return moveFrom(game, alpha, was, now, out);
}

/**
 * The same for something that moved with the market (`MapLevelDef.marketShift`) and is drawn
 * where it stands now, at (`x`, `z`): a stall section, a queuing customer.
 */
export function moveWithMarket(
    game: Game,
    alpha: number,
    x: number,
    z: number,
    out: SquashMove,
): SquashMove {
    const growth = game.world.terrain.growth;
    if (!growth) return stand(out);
    const level = getMapLevel(game.store.getState());
    const was = MAP_LEVELS[growth.from].marketShift;
    const to = MAP_LEVELS[level].marketShift;
    if (was.x === to.x && was.z === to.z) return stand(out);
    const scratch = MARKET_SCRATCH;
    scratch.was.x = x + was.x - to.x;
    scratch.was.z = z + was.z - to.z;
    scratch.now.x = x;
    scratch.now.z = z;
    return moveFrom(game, alpha, scratch.was, scratch.now, out);
}

const MARKET_SCRATCH = { was: { x: 0, z: 0 }, now: { x: 0, z: 0 } };

/**
 * The same for something that stays at (`x`, `z`) but goes and comes back with the rest, so it
 * is never seen on its own on the bare ground (customers out on the road while the market
 * moves).
 */
export function moveInPlace(
    game: Game,
    alpha: number,
    x: number,
    z: number,
    out: SquashMove,
): SquashMove {
    if (!game.world.terrain.growth) return stand(out);
    MARKET_SCRATCH.now.x = x;
    MARKET_SCRATCH.now.z = z;
    return moveFrom(game, alpha, MARKET_SCRATCH.now, MARKET_SCRATCH.now, out);
}

function stand(out: SquashMove): SquashMove {
    out.size = 1;
    out.offsetX = 0;
    out.offsetZ = 0;
    return out;
}

function moveFrom(
    game: Game,
    alpha: number,
    was: Point | null,
    now: Point | null,
    out: SquashMove,
): SquashMove {
    const growth = game.world.terrain.growth;
    const elapsed = getMapTransitionTime(game, alpha);
    if (!growth || elapsed >= MAP_TRANSITION_SECONDS) return stand(out);
    const level = getMapLevel(game.store.getState());
    const origin = transitionOrigin(level);
    out.offsetX = 0;
    out.offsetZ = 0;
    const wasDistance = was ? Math.hypot(was.x - origin.x, was.z - origin.z) : 0;
    const leaveReach = transitionReach(growth.from, origin);
    if (was && elapsed < goneAt(wasDistance, leaveReach)) {
        out.size = leavingSize(elapsed, wasDistance, leaveReach);
        if (now) {
            out.offsetX = was.x - now.x;
            out.offsetZ = was.z - now.z;
        }
        return out;
    }
    if (!now) {
        out.size = 0;
        return out;
    }
    const distance = Math.hypot(now.x - origin.x, now.z - origin.z);
    out.size = arrivingSize(elapsed, distance, transitionReach(level, origin));
    return out;
}
