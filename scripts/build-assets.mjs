// Builds the optimised GLBs in public/models from the original downloads in assets-src/.
// Run with `npm run assets` after adding or changing a source model. See public/ASSETS.md.
//
// - Characters: one GLB each, scaled to ~1.8 m, unused animations and tangents removed, the
//   body and head meshes joined into one skinned mesh.
// - Props: every static model merged into one GLB. Each prop is one mesh node named by its
//   id, with scale and origin baked into the vertices so it renders at scale 1.
// Both are meshopt-compressed. Textures are Kenney's tiny palette atlases and stay PNG
// (see docs/ARCHITECTURE.md, "Palette textures stay PNG").
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
    clearNodeTransform,
    dedup,
    flatten,
    join,
    joinPrimitives,
    mergeDocuments,
    meshopt,
    prune,
    quantize,
    resample,
    unpartition,
    weld,
} from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "assets-src/kenney");
const OUT = path.join(ROOT, "public/models");

/** Uniform scale per source pack so everything matches 1 unit = 1 m (person ~1.8 m). */
const PACK_SCALE = {
    "mini-characters": 2.6,
    "mini-market": 2.7,
    "holiday-kit": 2.5,
    "survival-kit": 2.7,
};

const CHARACTERS = [
    ["mini-characters", "character-soldier"],
    ["mini-characters", "character-male-b"],
    ["mini-characters", "character-female-a"],
    ["mini-characters", "character-female-c"],
    ["mini-characters", "character-male-d"],
    ["mini-characters", "character-male-e"],
    ["mini-market", "character-employee"],
];

const KEEP_ANIMATIONS = new Set([
    "idle",
    "walk",
    "interact-right",
    "holding-right",
    "emote-yes",
    "pick-up",
    "attack-melee-right",
    "sit",
]);

/** [pack, model, optional scale override]. The output node is named after the model. */
const PROPS = [
    ["holiday-kit", "tree-snow-a"],
    ["holiday-kit", "tree-snow-b"],
    ["holiday-kit", "tree-snow-c"],
    ["holiday-kit", "rocks-large"],
    ["holiday-kit", "rocks-medium"],
    ["holiday-kit", "rocks-small"],
    ["holiday-kit", "snow-pile"],
    ["holiday-kit", "snow-bunker"],
    ["holiday-kit", "cabin-wall"],
    ["holiday-kit", "cabin-corner"],
    ["holiday-kit", "cabin-doorway"],
    ["holiday-kit", "cabin-window-a"],
    ["holiday-kit", "cabin-wall-roof"],
    ["holiday-kit", "cabin-roof-snow"],
    ["holiday-kit", "cabin-roof-snow-chimney"],
    ["holiday-kit", "floor-wood-snow"],
    ["holiday-kit", "lantern", 1.4], // a 2.4 m lamp post; the kit default is 4.3 m
    ["holiday-kit", "sled-long"],
    ["holiday-kit", "bench", 1.4], // seat height ~0.5 m
    ["holiday-kit", "snowman", 1.6], // person-sized
    ["holiday-kit", "snowman-hat", 1.4], // the snowman with a hat, a little taller
    ["holiday-kit", "sled", 1.6], // a child's sled, 1.6 m
    ["survival-kit", "fish", 3.5], // 0.72 m: oversized like every carried item, so it reads from afar
    ["survival-kit", "barrel"],
    ["survival-kit", "barrel-open"],
    ["survival-kit", "box"],
    ["survival-kit", "box-open"],
    ["survival-kit", "box-large"],
    ["survival-kit", "signpost"],
    ["survival-kit", "signpost-single"],
    ["survival-kit", "resource-planks"],
    ["survival-kit", "resource-wood"],
    ["survival-kit", "workbench"],
    ["survival-kit", "floor-old"],
    ["survival-kit", "campfire-pit"],
    ["survival-kit", "bucket"],
    ["survival-kit", "chest"],
    ["mini-market", "freezer"],
];

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });

function source(pack, model) {
    return path.join(SRC, pack, `${model}.glb`);
}

function dropTangents(document) {
    for (const mesh of document.getRoot().listMeshes()) {
        for (const prim of mesh.listPrimitives()) {
            const tangent = prim.getAttribute("TANGENT");
            if (tangent) prim.setAttribute("TANGENT", null);
        }
    }
}

/**
 * Kenney's characters come as a body mesh and a head mesh, each with its own copy of the same
 * skin and material. Joined into one mesh they draw in one call per pass and animate one
 * skeleton instead of two. Fails loudly if a model's meshes turn out not to share their bones.
 */
function joinSkinnedMeshes(document, model) {
    const nodes = document
        .getRoot()
        .listNodes()
        .filter((node) => node.getMesh() && node.getSkin());
    const [first, ...rest] = nodes;
    if (!first || rest.length === 0) return;
    const skin = first.getSkin();
    const joints = skin.listJoints();
    const bind = skin.getInverseBindMatrices().getArray();
    for (const node of rest) {
        const other = node.getSkin();
        const otherBind = other.getInverseBindMatrices().getArray();
        const sameSkin =
            other.listJoints().length === joints.length &&
            other.listJoints().every((joint, i) => joint === joints[i]) &&
            otherBind.length === bind.length &&
            otherBind.every((value, i) => value === bind[i]);
        if (!sameSkin) throw new Error(`${model}: its meshes are skinned to different bones`);
    }
    const primitives = nodes.flatMap((node) => node.getMesh().listPrimitives());
    const joined = joinPrimitives(primitives);
    const mesh = first.getMesh();
    for (const primitive of mesh.listPrimitives()) mesh.removePrimitive(primitive);
    mesh.addPrimitive(joined);
    for (const node of rest) node.dispose();
}

async function buildCharacter([pack, model]) {
    const document = await io.read(source(pack, model));
    for (const animation of document.getRoot().listAnimations()) {
        if (KEEP_ANIMATIONS.has(animation.getName())) continue;
        // Dispose children too, or their accessors stay referenced and survive prune().
        for (const channel of animation.listChannels()) channel.dispose();
        for (const sampler of animation.listSamplers()) sampler.dispose();
        animation.dispose();
    }
    dropTangents(document);
    joinSkinnedMeshes(document, model);
    const scale = PACK_SCALE[pack];
    for (const node of document.getRoot().getDefaultScene().listChildren()) {
        node.setScale([scale, scale, scale]);
    }
    await document.transform(
        prune(),
        dedup(),
        resample(),
        weld(),
        quantize(),
        meshopt({ encoder: MeshoptEncoder, level: "medium" }),
    );
    const file = path.join(OUT, "characters", `${model}.glb`);
    await io.write(file, document);
    return file;
}

/** One prop: flatten its hierarchy, bake scale, join into a single mesh node named `model`. */
async function loadProp([pack, model, scaleOverride]) {
    const document = await io.read(source(pack, model));
    dropTangents(document);
    const scene = document.getRoot().getDefaultScene();
    const scale = scaleOverride ?? PACK_SCALE[pack];
    const wrapper = document.createNode(model).setScale([scale, scale, scale]);
    for (const child of scene.listChildren()) {
        scene.removeChild(child);
        wrapper.addChild(child);
    }
    scene.addChild(wrapper);
    await document.transform(flatten());
    for (const node of scene.listChildren()) clearNodeTransform(node);
    await document.transform(join({ keepNamed: false }));
    const meshNodes = scene.listChildren().filter((node) => node.getMesh());
    if (meshNodes.length !== 1)
        throw new Error(`${model}: expected one mesh, got ${meshNodes.length}`);
    for (const node of scene.listChildren()) if (!node.getMesh()) node.dispose();
    meshNodes[0].setName(model);
    meshNodes[0].getMesh().setName(model);
    return document;
}

async function buildProps() {
    const out = new Document();
    const mainScene = out.createScene("props");
    out.getRoot().setDefaultScene(mainScene);
    for (const prop of PROPS) {
        const document = await loadProp(prop);
        const map = mergeDocuments(out, document);
        const merged = map.get(document.getRoot().getDefaultScene());
        for (const node of merged.listChildren()) mainScene.addChild(node);
        merged.dispose();
    }
    await out.transform(
        unpartition(),
        prune(),
        dedup(),
        weld(),
        meshopt({ encoder: MeshoptEncoder, level: "medium" }),
    );
    const file = path.join(OUT, "props.glb");
    await io.write(file, out);
    return file;
}

await mkdir(path.join(OUT, "characters"), { recursive: true });
for (const character of CHARACTERS)
    console.log("wrote", path.relative(ROOT, await buildCharacter(character)));
console.log("wrote", path.relative(ROOT, await buildProps()));
