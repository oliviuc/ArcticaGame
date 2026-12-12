import { CanvasTexture, SRGBColorSpace } from "three";

/**
 * A small round glow for halos and light on the ground: `stops` are the colours from its middle
 * (0) to its edge (1), the last one fully transparent. The caller disposes of it.
 */
export function createGlowTexture(stops: readonly (readonly [number, string])[]): CanvasTexture {
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (ctx) {
        const half = size / 2;
        const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
        for (const [offset, color] of stops) gradient.addColorStop(offset, color);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, size, size);
    }
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return texture;
}

/** A lantern's warm halo. */
export const LANTERN_GLOW_STOPS = [
    [0, "rgba(255, 200, 110, 1)"],
    [0.4, "rgba(255, 170, 70, 0.45)"],
    [1, "rgba(255, 150, 50, 0)"],
] as const;
