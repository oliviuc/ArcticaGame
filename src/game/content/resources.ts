export interface ResourceDef {
    readonly name: string;
    /** Money a customer pays for one unit. */
    readonly sellPrice: number;
}

export const RESOURCES = {
    fish: { name: "Fish", sellPrice: 5 },
} as const satisfies Record<string, ResourceDef>;

export type ResourceId = keyof typeof RESOURCES;
