import type { ReactNode } from "react";
import { Vector3, type Camera, type Object3D } from "three";
import { create } from "zustand";

/**
 * World labels: DOM chips that follow a point in the 3D scene. A label is declared inside the
 * canvas (`WorldLabel`), its content is rendered by the page's own React tree (`LabelLayer`,
 * beside the canvas), and one pass per frame (`projectLabels`) moves every shown label to
 * where its anchor is on screen. Hidden labels cost nothing per frame.
 *
 * This replaces drei's `Html`, which gave every label its own React root and projected each
 * one every frame, shown or not (measured: 0.45 ms a frame for 56 labels on a 4x throttled
 * CPU, most of them hidden).
 */

/** z-index of the nearest and the furthest label; the nearer of two overlapping labels is on top. */
export type LabelZRange = readonly [near: number, far: number];

export const DEFAULT_LABEL_Z: LabelZRange = [30, 0];

/** What the layer renders for one label. */
export interface LabelEntry {
    readonly id: number;
    readonly content: ReactNode;
}

/** The part of a DOM element the projection writes to. */
export interface LabelElement {
    readonly style: { display: string; transform: string; zIndex: string };
}

interface LabelTarget {
    readonly anchor: Object3D;
    readonly zRange: LabelZRange;
    element: LabelElement | null;
    /** Polled every frame; the label hides while it returns false. */
    isVisible: (() => boolean) | undefined;
    /** What is written to the element right now. */
    shown: boolean;
    x: number;
    y: number;
    z: number;
}

/** Label content, for the DOM layer to render. Changes only when labels mount or re-render. */
export const useLabelEntries = create<{ readonly entries: readonly LabelEntry[] }>(() => ({
    entries: [],
}));

/** Per-frame data of every label: never React state. */
const targets = new Map<number, LabelTarget>();

let nextId = 1;

export function createLabelId(): number {
    return nextId++;
}

/** Adds a label anchored to `anchor`. Returns its removal. */
export function registerLabel(id: number, anchor: Object3D, zRange: LabelZRange): () => void {
    targets.set(id, {
        anchor,
        zRange,
        element: null,
        isVisible: undefined,
        shown: false,
        x: 0,
        y: 0,
        z: NaN,
    });
    return () => {
        targets.delete(id);
        useLabelEntries.setState(({ entries }) => ({
            entries: entries.filter((entry) => entry.id !== id),
        }));
    };
}

/** Sets what a registered label shows and when. */
export function updateLabel(
    id: number,
    content: ReactNode,
    isVisible: (() => boolean) | undefined,
): void {
    const target = targets.get(id);
    if (!target) return;
    target.isVisible = isVisible;
    useLabelEntries.setState(({ entries }) => {
        const entry = { id, content };
        const known = entries.some((other) => other.id === id);
        return {
            entries: known
                ? entries.map((other) => (other.id === id ? entry : other))
                : [...entries, entry],
        };
    });
}

/** The DOM layer hands over (or takes back) the element it rendered for a label. */
export function bindLabelElement(id: number, element: LabelElement | null): void {
    const target = targets.get(id);
    if (!target) return;
    target.element = element;
    // A new element starts hidden (CSS) and unplaced.
    target.shown = false;
    target.z = NaN;
}

/**
 * A label whose anchor is squashed lower than this (its world height scale: something it
 * belongs to going away or still springing up) is hidden until what it belongs to stands.
 */
const MIN_ANCHOR_HEIGHT_SCALE = 0.6;

/** The anchor's world height scale: the length of its world matrix's y axis. */
function heightScale(anchor: Object3D): number {
    const e = anchor.matrixWorld.elements;
    return Math.hypot(e[4] ?? 0, e[5] ?? 0, e[6] ?? 0);
}

/** Positions closer than this (CSS pixels) to what is written are left alone. */
const EPSILON = 0.001;

const scratch = { point: new Vector3(), eye: new Vector3() };

function hide(target: LabelTarget, element: LabelElement): void {
    if (!target.shown) return;
    target.shown = false;
    element.style.display = "none";
}

/**
 * Moves every shown label to its anchor's place on a `width` x `height` (CSS pixels) view.
 * Call once per frame after everything has moved. Writes to the DOM only what changed.
 */
export function projectLabels(camera: Camera, width: number, height: number): void {
    if (targets.size === 0) return;
    const { point, eye } = scratch;
    // Also refreshes `matrixWorldInverse`, which the renderer otherwise only does when it draws.
    camera.updateMatrixWorld();
    eye.setFromMatrixPosition(camera.matrixWorld);
    const { near, far } = clipRange(camera);
    for (const target of targets.values()) {
        const element = target.element;
        if (!element) continue;
        if (target.isVisible && !target.isVisible()) {
            hide(target, element);
            continue;
        }
        target.anchor.updateWorldMatrix(true, false);
        if (heightScale(target.anchor) < MIN_ANCHOR_HEIGHT_SCALE) {
            hide(target, element);
            continue;
        }
        point.setFromMatrixPosition(target.anchor.matrixWorld);
        const distance = point.distanceTo(eye);
        point.applyMatrix4(camera.matrixWorldInverse);
        // The camera looks down its own -z: anything at +z is behind it.
        if (point.z > 0) {
            hide(target, element);
            continue;
        }
        point.applyMatrix4(camera.projectionMatrix);
        const x = (point.x * width) / 2 + width / 2;
        const y = -(point.y * height) / 2 + height / 2;
        const moved = Math.abs(x - target.x) > EPSILON || Math.abs(y - target.y) > EPSILON;
        if (moved || !target.shown) {
            target.x = x;
            target.y = y;
            element.style.transform = `translate3d(${x}px,${y}px,0)`;
        }
        // Nearer labels on top: linear in the distance, from `near` at the near plane.
        const [zNear, zFar] = target.zRange;
        const slope = (zFar - zNear) / (far - near);
        const z = Math.round(slope * distance + zFar - slope * far);
        if (z !== target.z) {
            target.z = z;
            element.style.zIndex = String(z);
        }
        if (!target.shown) {
            target.shown = true;
            element.style.display = "block";
        }
    }
}

function clipRange(camera: Camera): { near: number; far: number } {
    return "near" in camera &&
        "far" in camera &&
        typeof camera.near === "number" &&
        typeof camera.far === "number"
        ? { near: camera.near, far: camera.far }
        : { near: 0, far: 1 };
}
