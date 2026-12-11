export {
    acceptsResource,
    addResource,
    convertResource,
    createInventory,
    createLimitedInventory,
    getCount,
    getFreeSpace,
    getFreeSpaceFor,
    getInventory,
    getLimit,
    getTotal,
    removeResource,
    setCapacity,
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
export { boothInventoryId, siteInventoryId, workerInventoryId } from "./inventoryIds";
