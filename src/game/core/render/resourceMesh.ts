import type { Object3D } from "three";
import type { ResourceId } from "@/game/content/resources";
import { getLogMesh } from "./logModel";
import { getPropMesh, type PropMesh } from "./models";
import { getPlankMesh } from "./plankModel";
import { RESOURCE_VISUALS } from "./resourceVisuals";

/** Models built in code, by the id a resource visual names in `built`. */
const BUILT_MODELS = { log: getLogMesh, plank: getPlankMesh } as const satisfies Record<
    string,
    () => PropMesh
>;
export type BuiltModelId = keyof typeof BUILT_MODELS;

/** Geometry, material and transform of one unit of `resource`, from props.glb or built in code. */
export function getResourceMesh(nodes: Record<string, Object3D>, resource: ResourceId): PropMesh {
    const model = RESOURCE_VISUALS[resource].model;
    return "built" in model ? BUILT_MODELS[model.built]() : getPropMesh(nodes, model.prop);
}
