"use client";

import { useFrame } from "@react-three/fiber";
import { projectLabels } from "./labelRegistry";

/**
 * Moves every world label to its anchor once per frame. Mounted by the game root as the last
 * thing in the canvas, so it runs after the camera and the characters have moved.
 */
export function LabelProjector() {
    useFrame(({ camera, size }) => projectLabels(camera, size.width, size.height));
    return null;
}
