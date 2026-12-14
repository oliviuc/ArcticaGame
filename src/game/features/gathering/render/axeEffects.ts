import { BufferGeometry, Color, Float32BufferAttribute } from "three";

/**
 * Curved streaks in the plane of the blades. Each fades from a hot white edge through gold
 * to a transparent inner edge, with a separate fine line that runs past the tip of the tail.
 */
export function createAxeTrails(count: number, radius: number): BufferGeometry {
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const segments = 24;
    const edge = new Color("#fff9c2");
    const gold = new Color("#ffae21");
    const ember = new Color("#ff6417");
    const vertex = (angle: number, r: number, y: number, color: Color, alpha: number) => {
        positions.push(Math.sin(angle) * r, y, Math.cos(angle) * r);
        colors.push(color.r, color.g, color.b, alpha);
    };
    const span = (Math.PI * 2) / count;
    for (let axe = 0; axe < count; axe++) {
        for (let i = 0; i <= segments; i++) {
            const t = i / segments;
            const angle = axe * span - span * 0.78 * t;
            const r = radius - 0.2 * t * t;
            const fade = 1 - t;
            const y = -0.1 - 0.18 * t;
            const start = positions.length / 3;
            vertex(angle, r + fade * 0.09, y, gold, 0);
            vertex(angle, r, y, edge, fade);
            vertex(angle, r - fade * 0.14, y, gold, fade * 0.95);
            vertex(angle, r - fade * 0.65, y, ember, 0);
            vertex(angle - 0.18, r + 0.15, y, edge, fade * 0.9);
            vertex(angle - 0.18, r + 0.15 + fade * 0.06, y, gold, 0);
            if (i === segments) continue;
            for (const offset of [0, 1, 2, 4]) {
                const a = start + offset;
                indices.push(a, a + 1, a + 6, a + 1, a + 7, a + 6);
            }
        }
    }
    const trails = new BufferGeometry();
    trails.setAttribute("position", new Float32BufferAttribute(positions, 3));
    trails.setAttribute("color", new Float32BufferAttribute(colors, 4));
    trails.setIndex(indices);
    return trails;
}

/** A short, camera-facing burst of pointed glints, with a white centre and amber tips. */
export function createAxeFlash(): BufferGeometry {
    const positions: number[] = [];
    const colors: number[] = [];
    const tip = new Color("#ff8a15");
    const base = new Color("#ffda44");
    for (let i = 0; i < 10; i++) {
        const angle = (i * Math.PI) / 5;
        const x = Math.cos(angle);
        const y = Math.sin(angle);
        const reach = i % 2 === 0 ? 1 : 0.58;
        const point = (distance: number, width: number, color: Color) => {
            positions.push(x * distance - y * width, y * distance + x * width, 0);
            colors.push(color.r, color.g, color.b);
        };
        point(0.2, -0.08, base);
        point(reach, 0, tip);
        point(0.2, 0.08, base);
        positions.push(0, 0, 0);
        colors.push(1, 1, 1);
        point(0.33, -0.11, base);
        point(0.33, 0.11, base);
    }
    const flash = new BufferGeometry();
    flash.setAttribute("position", new Float32BufferAttribute(positions, 3));
    flash.setAttribute("color", new Float32BufferAttribute(colors, 3));
    return flash;
}
