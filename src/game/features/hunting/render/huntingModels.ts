import {
    CircleGeometry,
    TorusGeometry,
    ConeGeometry,
    CylinderGeometry,
    SphereGeometry,
    type BufferGeometry,
} from "three";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";

/**
 * A big round polar bear and a hunter's club, built in code (no pack in use has either):
 * chunky, creamy and toy-like, so it reads against the snow from the camera.
 */
export const BEAR_MODEL = {
    colors: {
        fur: "#fff3d6",
        shade: "#ead3a6",
        muzzle: "#fffaf0",
        nose: "#1d1a24",
        eye: "#141019",
        shine: "#ffffff",
        innerEar: "#c99a86",
        pad: "#5c4a52",
        cheek: "#ffb3a0",
        claw: "#3a3036",
    },
    /** The height of the middle of its back, where hits land. */
    hitY: 0.85,
    /** Where its health bar floats. */
    barY: 2.05,
} as const;

/** A round, chunky polar bear facing +z, standing on the origin, about 1.8 m nose to tail. */
export function createBearGeometry(): BufferGeometry {
    const c = BEAR_MODEL.colors;
    const body = new SphereGeometry(0.62, 12, 8);
    body.scale(0.95, 0.82, 1.3);
    const belly = new SphereGeometry(0.5, 10, 6);
    belly.scale(0.92, 0.6, 1.15);
    const hump = new SphereGeometry(0.4, 8, 6);
    hump.scale(1, 0.75, 1.1);
    const head = new SphereGeometry(0.445, 12, 8);
    head.scale(1, 0.9, 0.94);
    const muzzle = new SphereGeometry(0.21, 8, 6);
    muzzle.scale(1, 0.78, 1.15);
    const parts = [
        placePart(body, c.fur, 0, 0.86, -0.1),
        placePart(belly, c.shade, 0, 0.6, -0.05),
        placePart(hump, c.fur, 0, 1.18, 0.12),
        placePart(head, c.fur, 0, 1.1, 0.78),
        // A striped knitted scarf stands out between the firs and against bright snow.
        placePart(
            new TorusGeometry(0.465, 0.11, 6, 14).scale(1, 1.05, 1),
            "#e82439",
            0,
            0.987,
            0.457,
            -0.2,
            0,
            0,
        ),
        placePart(new TorusGeometry(0.478, 0.083, 5, 14), "#ffb114", 0, 0.99, 0.33, -0.2, 0, 0),
        placePart(
            new SphereGeometry(0.15, 7, 4).scale(0.75, 0.72, 2.3),
            "#e82439",
            0.54,
            1,
            0.17,
            0.3,
            -0.2,
            0.15,
        ),
        placePart(new SphereGeometry(0.1, 6, 4), "#ffce38", 0.61, 1.1, -0.14),
        // The muzzle, with a big shiny black nose on the end and rosy cheeks either side.
        placePart(muzzle, c.muzzle, 0, 1.0, 1.1),
        placePart(new SphereGeometry(0.085, 6, 4), c.nose, 0, 1.06, 1.33),
        placePart(new SphereGeometry(0.03, 5, 4), c.shine, 0.025, 1.1, 1.4),
        placePart(new SphereGeometry(0.075, 6, 4), c.cheek, -0.26, 0.98, 0.98),
        placePart(new SphereGeometry(0.075, 6, 4), c.cheek, 0.26, 0.98, 0.98),
        // Beady eyes with a glint, and round ears.
        placePart(new SphereGeometry(0.06, 6, 4), c.eye, -0.17, 1.22, 1.08),
        placePart(new SphereGeometry(0.06, 6, 4), c.eye, 0.17, 1.22, 1.08),
        placePart(new SphereGeometry(0.022, 4, 3), c.shine, -0.155, 1.25, 1.13),
        placePart(new SphereGeometry(0.022, 4, 3), c.shine, 0.185, 1.25, 1.13),
        placePart(new SphereGeometry(0.16, 6, 4), c.fur, -0.31, 1.45, 0.68),
        placePart(new SphereGeometry(0.16, 6, 4), c.fur, 0.31, 1.45, 0.68),
        placePart(new CircleGeometry(0.09, 8), c.innerEar, -0.31, 1.46, 0.825),
        placePart(new CircleGeometry(0.09, 8), c.innerEar, 0.31, 1.46, 0.825),
        // A stubby tail.
        placePart(new SphereGeometry(0.11, 6, 4), c.fur, 0, 1.0, -0.88),
    ];
    // Four stout legs (open tubes: the body and the paws cap them), claws peeking out in front.
    for (const x of [-0.34, 0.34]) {
        for (const z of [-0.48, 0.42]) {
            parts.push(
                placePart(new CylinderGeometry(0.17, 0.15, 0.52, 7, 1, true), c.fur, x, 0.26, z),
            );
            parts.push(placePart(new SphereGeometry(0.17, 7, 4), c.fur, x, 0.06, z + 0.05));
            // Claws on the front paws only (the back ones hide under it).
            if (z < 0) continue;
            for (const claw of [-0.07, 0, 0.07]) {
                parts.push(
                    placePart(
                        new ConeGeometry(0.025, 0.08, 4),
                        c.claw,
                        x + claw,
                        0.05,
                        z + 0.21,
                        Math.PI / 2,
                    ),
                );
            }
        }
    }
    return mergeParts(parts);
}

/** The club: a stout handle with a big knobbly head at `reach` up it (+y from the grip). */
export const CLUB_MODEL = {
    reach: 0.78,
    colors: {
        handle: "#b9773f",
        grip: "#5b3720",
        head: "#8a5530",
        knob: "#6d4024",
        band: "#ffbc37",
    },
} as const;

export function createClubGeometry(): BufferGeometry {
    const { reach, colors } = CLUB_MODEL;
    const head = new SphereGeometry(0.22, 10, 8);
    head.scale(1, 1.35, 1);
    const parts = [
        placePart(new CylinderGeometry(0.06, 0.075, 0.72, 8), colors.handle, 0, 0.3, 0),
        placePart(new CylinderGeometry(0.08, 0.08, 0.2, 8), colors.grip, 0, 0, 0),
        placePart(new CylinderGeometry(0.1, 0.1, 0.07, 8), colors.band, 0, 0.6, 0),
        placePart(head, colors.head, 0, reach, 0),
    ];
    // Knobs round the head, so it reads as a club and not a ball on a stick.
    for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const y = reach + (i % 2 === 0 ? 0.1 : -0.08);
        parts.push(
            placePart(
                new SphereGeometry(0.065, 6, 4),
                colors.knob,
                Math.cos(angle) * 0.21,
                y,
                Math.sin(angle) * 0.21,
            ),
        );
    }
    return mergeParts(parts);
}
