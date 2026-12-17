import { useEffect, useMemo } from "react";
import { CanvasTexture, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from "three";
import { MAP_LEVELS, atMarket, type MapLevel } from "@/game/content/mapLevels";
import { MAP } from "@/game/content/map";
import { cottagePoint, COTTAGES } from "@/game/content/neighborhood";
import { FENCE_LAYOUTS } from "./fence/fenceLayout";
import { DECOR_BY_LEVEL } from "./sceneryLayout";
import { applyRevealFade } from "./reveal/revealMaterial";

const size = 96;

/** One translucent light map across the snow and paving, including contact shadows
 * under the eaves. The lanterns still light the streets on the lowest quality tier. */
function paint(level: MapLevel) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 768;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Cannot paint village lighting");
    ctx.scale(canvas.width / size, canvas.height / size);
    ctx.translate(size / 2, size / 2);
    function pool(x: number, z: number, w: number, d: number, strength: number, shadow = false) {
        if (!ctx) return;
        ctx.save();
        ctx.translate(x, z);
        ctx.scale(w, d);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        if (shadow) {
            g.addColorStop(0, "#17204d");
            g.addColorStop(0.54, "#243062b0");
            g.addColorStop(1, "#24306200");
        } else {
            g.addColorStop(0, "#fff1b4");
            g.addColorStop(0.27, "#ffcd7ecd");
            g.addColorStop(0.61, "#ff955750");
            g.addColorStop(1, "#ff805400");
        }
        ctx.globalAlpha = strength * (shadow ? 0.78 : 0.18);
        ctx.fillStyle = g;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
    }
    const { house, plaza } = MAP_LEVELS[level];
    for (const piece of DECOR_BY_LEVEL[level]) {
        if (piece.id.startsWith("tree-")) {
            const scale = typeof piece.scale === "number" ? piece.scale : 1;
            pool(piece.x, piece.z, 2 * scale, 1.8 * scale, 0.66, true);
        }
    }
    if (level === 1) pool(-18.65, -2.12, 1.75, 1.45, 0.54, true);
    const hall = atMarket(level, { x: -2.7, z: 8 });
    pool(hall.x, hall.z, 5, 4.25, 0.72, true);
    pool(hall.x, hall.z + 2.55, 4.9, 2.65, 0.6);
    pool(MAP.storage.center.x, MAP.storage.center.z, 2.35, 2.35, 0.78, true);
    pool(house.center.x, house.center.z, 4.6, house.halfDepth * 1.7, 0.88, true);
    pool(house.center.x, house.door.z + 0.49, 4.65, 3.2, 0.87);
    if (plaza) {
        for (const c of COTTAGES) {
            const porch = cottagePoint(c, 0, c.depth / 2 + 0.45);
            pool(c.x, c.z, c.width * 0.92, c.depth, 0.85, true);
            pool(porch.x, porch.z, c.width * 0.92, 2.42, 0.82);
        }
        pool(plaza.center.x, plaza.center.z, 5, 5, 0.69);
        pool(-4.1, 6, 2.35, 2.35, 0.51);
        pool(3.7, 6, 2.35, 2.35, 0.51);
    }
    for (const post of FENCE_LAYOUTS[level].posts) pool(post.x, post.z, 3.25, 3.25, 0.56);
    for (const piece of DECOR_BY_LEVEL[level]) {
        if (piece.id === "lantern") pool(piece.x, piece.z, 3, 2.95, 0.85);
    }
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    const material = new MeshBasicMaterial({
        map,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
    });
    // World-space vertices keep the reveal wave aligned with the paths.
    const geometry = new PlaneGeometry(size, size).rotateX(-Math.PI / 2);
    return { material, map, geometry };
}

export function StreetLight({ level, leaving }: { level: MapLevel; leaving: boolean }) {
    const light = useMemo(() => {
        const result = paint(level);
        applyRevealFade(result.material, leaving);
        return result;
    }, [level, leaving]);
    useEffect(
        () => () => {
            light.material.dispose();
            light.geometry.dispose();
            light.map.dispose();
        },
        [light],
    );
    return (
        <mesh
            geometry={light.geometry}
            material={light.material}
            position-y={0.018}
            renderOrder={0.5}
        />
    );
}
