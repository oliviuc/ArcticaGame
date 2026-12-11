export {
    addResource,
    createInventory,
    getCount,
    getFreeSpace,
    getInventory,
    removeResource,
    setCapacity,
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
export { boothInventoryId, workerInventoryId } from "./inventoryIds";
