export {
    addObstacle,
    addTurnedObstacle,
    boxAround,
    constrainToTerrain,
    createTerrainState,
    createTerrainWorld,
    distanceFromPond,
    distanceFromSettlement,
    expandMap,
    getMapLevel,
    type ExpandFailure,
} from "./terrain";
export {
    fellTree,
    findNearestStandingTree,
    forestSystem,
    getFelledTrees,
    getForestTrees,
    getTreeRegrowProgress,
    getForestVersion,
    isTreeStanding,
    type FellFailure,
} from "./forestState";
export type { Tree } from "./forest";
export { getGateFrames, type GateFrame } from "./mapShapes";
