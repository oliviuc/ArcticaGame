import { ExtrudeGeometry, RingGeometry, Shape } from "three";

/**
 * Chunky, with rounded edges, like a toy: they catch the light and cast a small shadow. An
 * extrusion has two material groups: 0 the faces, 1 the sides and bevel.
 */
const BEVEL = {
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 1,
} as const;

/** A thick ">" lying on the ground, pointing along +z, about 1 m wide. */
export function createChevronGeometry() {
    const shape = new Shape()
        .moveTo(0, 0.32)
        .lineTo(0.5, -0.16)
        .lineTo(0.5, -0.46)
        .lineTo(0, 0.02)
        .lineTo(-0.5, -0.46)
        .lineTo(-0.5, -0.16)
        .closePath();
    return (
        new ExtrudeGeometry(shape, { depth: 0.08, ...BEVEL })
            // Shape +y → -z and its thickness upwards, then turned to point along +z.
            .rotateX(-Math.PI / 2)
            .rotateY(Math.PI)
    );
}

/** A fat arrow standing upright, pointing down, centred on its middle. */
export function createMarkerGeometry() {
    const shape = new Shape()
        .moveTo(0, -0.6)
        .lineTo(0.52, -0.04)
        .lineTo(0.2, -0.04)
        .lineTo(0.2, 0.55)
        .lineTo(-0.2, 0.55)
        .lineTo(-0.2, -0.04)
        .lineTo(-0.52, -0.04)
        .closePath();
    return new ExtrudeGeometry(shape, { depth: 0.2, ...BEVEL }).center();
}

/** A thin flat ring of radius 1, lying on the ground. */
export function createPulseGeometry() {
    return new RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2);
}
