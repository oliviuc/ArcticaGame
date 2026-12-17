import { BoxGeometry, Matrix4, MeshStandardMaterial, ShaderLib, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";
import {
    createSeeThroughBuilding,
    getSeeThroughContentsMaterial,
    getSeeThroughDepthMaterial,
    hiddenShare,
    patchSeeThroughShader,
    SEE_THROUGH_ANCHORS,
    SEE_THROUGH_RENDER_ORDER,
    setSeeThroughTarget,
    updateSeeThrough,
} from "./seeThrough";

const count = (text: string, part: string) => text.split(part).length - 1;

/** A building of the given size standing on the ground at the origin. */
function building(width: number, height: number, depth: number) {
    const geometry = new BoxGeometry(width, height, depth).translate(0, height / 2, 0);
    return createSeeThroughBuilding([{ geometry, material: new MeshStandardMaterial() }]);
}

/** The game's camera: south of the player and high above, looking down at about 55 degrees. */
const camera = new Vector3(0, 50, 35);
/** The buildings in these tests are not moved, so world and local space are the same. */
const toWorld = new Matrix4();

describe("see-through buildings", () => {
    it("finds its anchors in three's standard material shader (guards three upgrades)", () => {
        const source = ShaderLib.standard.fragmentShader;
        expect(count(source, SEE_THROUGH_ANCHORS.declarations)).toBe(1);
        expect(count(source, SEE_THROUGH_ANCHORS.fade)).toBe(1);
        expect(source).toContain("varying vec3 vViewPosition;");
    });

    it("patches the cut in just before the colour is written, opened per building", () => {
        const open = { value: 1 };
        const shader = { uniforms: {}, fragmentShader: ShaderLib.standard.fragmentShader };
        patchSeeThroughShader(shader, open);
        const fade = shader.fragmentShader.indexOf("diffuseColor.a = mix(1.0, seeThroughOpacity");
        expect(shader.fragmentShader).toContain("uniform float seeThroughOpen;");
        expect(fade).toBeGreaterThan(0);
        expect(fade).toBeLessThan(shader.fragmentShader.indexOf(SEE_THROUGH_ANCHORS.fade));
        expect(shader.uniforms).toHaveProperty("seeThroughOpen", open);
        expect(shader.uniforms).toHaveProperty("seeThroughTarget");
    });

    it("gives a building single-pass copies, blended only while its cut is open", () => {
        const source = new MeshStandardMaterial();
        const cut = createSeeThroughBuilding([{ geometry: new BoxGeometry(), material: source }]);
        const material = cut.parts[0]?.material;
        expect(material).not.toBe(source);
        expect(material?.forceSinglePass).toBe(true);
        setSeeThroughTarget(0, 2.5); // in front: the cut stays shut
        updateSeeThrough(cut, toWorld, camera, 1 / 60);
        expect(material?.transparent).toBe(true); // its first frames compile the blended program
        for (let i = 0; i < 3; i++) updateSeeThrough(cut, toWorld, camera, 1 / 60);
        expect(material?.transparent).toBe(false);
        expect(source.transparent).toBe(false);

        const house = building(4, 4, 4);
        const wall = house.parts[0]?.material;
        for (let i = 0; i < 3; i++) updateSeeThrough(house, toWorld, camera, 1 / 60);
        expect(wall?.transparent).toBe(false);
        setSeeThroughTarget(0, -2.5); // behind the house
        updateSeeThrough(house, toWorld, camera, 0.05);
        expect(wall?.transparent).toBe(true);
        setSeeThroughTarget(0, 2.5);
        for (let i = 0; i < 120; i++) updateSeeThrough(house, toWorld, camera, 1 / 60);
        expect(wall?.transparent).toBe(false);
    });

    it("draws the depth pass first, then buildings, then what is hidden inside them", () => {
        const depth = getSeeThroughDepthMaterial();
        expect(depth.colorWrite).toBe(false);
        expect(depth.transparent).toBe(true); // same pass as the buildings, after the opaque scene
        expect(SEE_THROUGH_RENDER_ORDER.depth).toBeLessThan(SEE_THROUGH_RENDER_ORDER.building);
        expect(SEE_THROUGH_RENDER_ORDER.building).toBeLessThan(SEE_THROUGH_RENDER_ORDER.contents);
        const source = new MeshStandardMaterial();
        const contents = getSeeThroughContentsMaterial(source);
        expect(contents.transparent).toBe(true);
        expect(getSeeThroughContentsMaterial(source)).toBe(contents);
    });

    it("measures how much of the player the building's real shape hides", () => {
        const house = building(4, 4, 4);
        setSeeThroughTarget(0, -2.5); // right behind it
        expect(hiddenShare(house, toWorld, camera)).toBe(1);
        setSeeThroughTarget(0, 2.5); // right in front of it, touching
        expect(hiddenShare(house, toWorld, camera)).toBe(0);
        setSeeThroughTarget(2.5, -1); // beside it
        expect(hiddenShare(house, toWorld, camera)).toBe(0);
        setSeeThroughTarget(0, -12); // far behind, in plain view
        expect(hiddenShare(house, toWorld, camera)).toBe(0);

        const lowWall = building(4, 0.8, 0.3);
        setSeeThroughTarget(0, -0.5); // legs hidden, head and chest in view
        const share = hiddenShare(lowWall, toWorld, camera);
        expect(share).toBeGreaterThan(0);
        expect(share).toBeLessThan(0.5);
    });

    it("casts no rays at a building the sight lines to the player cannot touch", () => {
        const house = building(4, 4, 4);
        const occluder = house.occluders[0];
        if (!occluder) throw new Error("the building has no occluder");
        const raycast = vi.spyOn(occluder, "raycastFirst");
        setSeeThroughTarget(20, 6); // well off to the side
        expect(hiddenShare(house, toWorld, camera)).toBe(0);
        expect(raycast).not.toHaveBeenCalled();
        // Moved over the player, the same building is tested again.
        const moved = new Matrix4().makeTranslation(20, 0, 8.5);
        expect(hiddenShare(house, moved, camera)).toBe(1);
        expect(raycast).toHaveBeenCalled();
    });

    it("opens only once the player is mostly hidden, gradually, and closes fully after", () => {
        const house = building(4, 4, 4);
        const step = (frames: number) => {
            for (let i = 0; i < frames; i++) updateSeeThrough(house, toWorld, camera, 1 / 60);
        };

        const lowWall = building(4, 0.8, 0.3);
        setSeeThroughTarget(0, -0.5); // partly hidden: the cut stays shut
        for (let i = 0; i < 60; i++) updateSeeThrough(lowWall, toWorld, camera, 1 / 60);
        expect(lowWall.open.value).toBe(0);

        setSeeThroughTarget(0, -2.5);
        expect(updateSeeThrough(house, toWorld, camera, 0.05)).toBe(true);
        expect(house.open.value).toBeGreaterThan(0);
        expect(house.open.value).toBeLessThan(1);
        step(90);
        expect(house.open.value).toBeCloseTo(1, 2);

        setSeeThroughTarget(0, 2.5);
        step(90);
        expect(updateSeeThrough(house, toWorld, camera, 1 / 60)).toBe(false);
        expect(house.open.value).toBe(0);
    });
});
