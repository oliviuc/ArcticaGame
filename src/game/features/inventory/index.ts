export {
    acceptsResource,
    addResource,
    createInventory,
    createLimitedInventory,
    getCount,
    getFreeSpace,
    getFreeSpaceFor,
    getInventory,
    getLimit,
    getTotal,
    removeCargo,
    removeEach,
    removeResource,
    setLimits,
    stepTransferAnyStream,
    stepTransferStream,
    transferResource,
} from "./inventory";
export type {
    AddFailure,
    CapacityFailure,
    RemoveFailure,
    TransferFailure,
    TransferStreamResult,
} from "./inventory";
export { hopperInventoryId, siteInventoryId, workerInventoryId } from "./inventoryIds";
