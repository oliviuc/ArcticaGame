import type { Object3D } from "three";
import type { ResourceId } from "@/game/content/resources";
import { getFishMesh } from "@/game/core/render/models/fishModel";
import {
    getCanMesh,
    getIngotMesh,
    getMeatMesh,
    getSteakMesh,
} from "@/game/core/render/models/goodsModels";
import { getLogMesh } from "@/game/core/render/models/logModel";
import { getPropMesh, type PropMesh } from "@/game/core/render/models/models";
import { RESOURCE_VISUALS } from "./resourceVisuals";

/** Models built in code, by the id a resource visual names in `built`. */
const BUILT_MODELS = {
    log: getLogMesh,
    fish: getFishMesh,
    meat: getMeatMesh,
    steak: getSteakMesh,
    ingot: getIngotMesh,
    can: getCanMesh,
} as const satisfies Record<string, () => PropMesh>;
export type BuiltModelId = keyof typeof BUILT_MODELS;

/** Geometry, material and transform of one unit of `resource`, from props.glb or built in code. */
export function getResourceMesh(nodes: Record<string, Object3D>, resource: ResourceId): PropMesh {
    const model = RESOURCE_VISUALS[resource].model;
    return "built" in model ? BUILT_MODELS[model.built]() : getPropMesh(nodes, model.prop);
}
