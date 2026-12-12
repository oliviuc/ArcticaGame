import { Object3D, PerspectiveCamera } from "three";
import { describe, expect, it } from "vitest";
import {
    bindLabelElement,
    createLabelId,
    projectLabels,
    registerLabel,
    updateLabel,
    useLabelEntries,
    type LabelElement,
} from "./labelRegistry";

const WIDTH = 400;
const HEIGHT = 800;

/** A camera at the origin looking down -z, onto a 400 x 800 view. */
function createCamera(): PerspectiveCamera {
    const camera = new PerspectiveCamera(50, WIDTH / HEIGHT, 1, 201);
    camera.updateProjectionMatrix();
    return camera;
}

function createElement(): LabelElement {
    return { style: { display: "none", transform: "", zIndex: "" } };
}

/** A registered label at (x, y, z) with its element bound, as after mounting. */
function mountLabel(x: number, y: number, z: number, isVisible?: () => boolean) {
    const anchor = new Object3D();
    anchor.position.set(x, y, z);
    const id = createLabelId();
    const remove = registerLabel(id, anchor, [30, 0]);
    updateLabel(id, "content", isVisible);
    const element = createElement();
    bindLabelElement(id, element);
    return { id, anchor, element, remove };
}

describe("world labels", () => {
    it("lists a label's content for the layer until it is removed", () => {
        const label = mountLabel(0, 0, -10);
        expect(useLabelEntries.getState().entries).toContainEqual({
            id: label.id,
            content: "content",
        });
        updateLabel(label.id, "changed", undefined);
        const entries = useLabelEntries.getState().entries.filter(({ id }) => id === label.id);
        expect(entries).toEqual([{ id: label.id, content: "changed" }]);
        label.remove();
        expect(useLabelEntries.getState().entries.some(({ id }) => id === label.id)).toBe(false);
    });

    it("places a label where its anchor is on screen", () => {
        const centre = mountLabel(0, 0, -10);
        const upRight = mountLabel(1, 1, -10);
        projectLabels(createCamera(), WIDTH, HEIGHT);
        expect(centre.element.style.display).toBe("block");
        expect(centre.element.style.transform).toBe("translate3d(200px,400px,0)");
        const [x, y] = upRight.element.style.transform.match(/-?[\d.]+(?=px)/g)?.map(Number) ?? [];
        expect(x).toBeGreaterThan(200);
        expect(y).toBeLessThan(400); // up in the world is up the screen
        centre.remove();
        upRight.remove();
    });

    it("follows the anchor's parents and puts nearer labels on top", () => {
        const parent = new Object3D();
        parent.position.set(0, 0, -100);
        const far = mountLabel(0, 0, 0);
        parent.add(far.anchor);
        const near = mountLabel(0, 0, -5);
        projectLabels(createCamera(), WIDTH, HEIGHT);
        expect(far.element.style.zIndex).toBe("15"); // half way to the far plane
        expect(Number(near.element.style.zIndex)).toBeGreaterThan(15);
        far.remove();
        near.remove();
    });

    it("hides a label that says so, or that is behind the camera, and shows it again", () => {
        let visible = false;
        const label = mountLabel(0, 0, -10, () => visible);
        const behind = mountLabel(0, 0, 10);
        const camera = createCamera();
        projectLabels(camera, WIDTH, HEIGHT);
        expect(label.element.style.display).toBe("none");
        expect(label.element.style.transform).toBe(""); // never placed while hidden
        expect(behind.element.style.display).toBe("none");
        visible = true;
        projectLabels(camera, WIDTH, HEIGHT);
        expect(label.element.style.display).toBe("block");
        visible = false;
        projectLabels(camera, WIDTH, HEIGHT);
        expect(label.element.style.display).toBe("none");
        label.remove();
        behind.remove();
    });

    it("hides a label while what it belongs to is squashed into the ground", () => {
        const parent = new Object3D();
        const label = mountLabel(0, 0, -10);
        parent.add(label.anchor);
        const camera = createCamera();
        parent.scale.set(1.3, 0.2, 1.3);
        projectLabels(camera, WIDTH, HEIGHT);
        expect(label.element.style.display).toBe("none");
        parent.scale.set(1, 1, 1);
        projectLabels(camera, WIDTH, HEIGHT);
        expect(label.element.style.display).toBe("block");
        label.remove();
    });

    it("writes nothing while a label stays put", () => {
        const label = mountLabel(0, 0, -10);
        const camera = createCamera();
        projectLabels(camera, WIDTH, HEIGHT);
        let writes = 0;
        const style = label.element.style;
        const watched: LabelElement = {
            style: {
                get display() {
                    return style.display;
                },
                set display(value) {
                    writes++;
                    style.display = value;
                },
                get transform() {
                    return style.transform;
                },
                set transform(value) {
                    writes++;
                    style.transform = value;
                },
                get zIndex() {
                    return style.zIndex;
                },
                set zIndex(value) {
                    writes++;
                    style.zIndex = value;
                },
            },
        };
        bindLabelElement(label.id, watched);
        projectLabels(camera, WIDTH, HEIGHT); // a new element is placed once
        expect(writes).toBe(3);
        projectLabels(camera, WIDTH, HEIGHT);
        projectLabels(camera, WIDTH, HEIGHT);
        expect(writes).toBe(3);
        label.remove();
    });
});
