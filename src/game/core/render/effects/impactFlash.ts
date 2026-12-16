import { BufferGeometry, Color, Float32BufferAttribute } from "three";

/**
 * A short, camera-facing burst of pointed glints, with a white centre and coloured tips (amber
 * for an axe in wood, as default): every hit of a tool flashes one. Lies in the xy plane.
 */
export function createImpactFlash(tipColor = "#ff8a15", baseColor = "#ffda44"): BufferGeometry {
    const positions: number[] = [];
    const colors: number[] = [];
    const tip = new Color(tipColor);
    const base = new Color(baseColor);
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
