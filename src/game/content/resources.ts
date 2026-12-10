export interface ResourceDef {
    /** Money a customer pays for one unit. */
    readonly sellPrice: number;
}

export const RESOURCES = {
    fish: { sellPrice: 5 },
} as const satisfies Record<string, ResourceDef>;

export type ResourceId = keyof typeof RESOURCES;
