import { BoxGeometry, CylinderGeometry, SphereGeometry, type BufferGeometry } from "three";
import { MAP } from "@/game/content/map";
import { mergeParts, placePart } from "@/game/core/render/models/paintGeometry";

/**
 * The cannery: a toy can factory, built in code in the village's chunky style. Metal dropped
 * into its bin rides a running belt under a big red press that slams it into a can, steam
 * bursting out, a lamp flashing and a gear turning on its side; the can rolls off on to the
 * pallet (the storage's cans). The fish it cans wait on ice in a wooden crate against its front.
 * Drawn round its block's middle (`MAP.cannery.center`), x along it, the bin at its west end and
 * the pallet at its east end; +z is south (the camera's side).
 */
const CANNERY = MAP.cannery;

/** The factory's parts, the bin and the pallet, in the cannery's frame (metres). */
export const CANNERY_SHAPE = {
    body: { halfWidth: 1.5, height: 0.95, depth: 1.3 },
    belt: { from: -2.1, to: 2.1, y: 1.05, width: 0.72, rib: 0.26 },
    /** The press over the belt's middle: its head's travel, up and stamped down. */
    press: {
        upY: 2.2,
        downY: 1.52,
        size: [0.82, 0.42, 0.82] as const,
        beamY: 2.85,
        lampY: 3.12,
    },
    /** The gear turning on the south face while it works (its own mesh). */
    gear: { x: 0.95, y: 0.48, z: 0.67, radius: 0.32, teeth: 10 },
    bin: {
        x: CANNERY.hopper.x - CANNERY.center.x,
        width: 1.3,
        depth: 1.45,
        height: 0.72,
        floor: 0.14,
    },
    /** The fish crate against the south face: slatted wood with a rim of ice. */
    crate: {
        x: CANNERY.fishCrate.x - CANNERY.center.x,
        z: CANNERY.fishCrate.z - CANNERY.center.z,
        width: CANNERY.fishCrate.halfWidth * 2,
        depth: CANNERY.fishCrate.halfDepth * 2,
        height: 0.6,
        floor: 0.16,
    },
    pallet: { x: CANNERY.output.x - CANNERY.center.x, size: 1.55, top: CANNERY.outputTop },
    colors: {
        steel: "#3f8fd6",
        steelDark: "#2c6aa3",
        hazard: "#ffcc33",
        hazardDark: "#2a2a30",
        belt: "#2b3136",
        rib: "#596470",
        rail: "#c3ccd6",
        press: "#ef3b3b",
        pressDark: "#a82525",
        bin: "#8794a1",
        pallet: "#d2a56a",
        palletDark: "#946c3e",
        gear: "#ffbf2e",
        bolt: "#fff3c4",
        crate: "#c98f55",
        crateDark: "#8d5c33",
        ice: "#cfefff",
    },
} as const;

const box = (w: number, h: number, d: number, color: string, x: number, y: number, z: number) =>
    placePart(new BoxGeometry(w, h, d), color, x, y, z);

function bodyParts(): BufferGeometry[] {
    const { body, belt, press, colors: c } = CANNERY_SHAPE;
    const w = body.halfWidth * 2;
    const parts = [
        box(w, body.height, body.depth, c.steel, 0, body.height / 2, 0),
        box(w + 0.06, 0.12, body.depth + 0.06, c.steelDark, 0, 0.06, 0),
        // The belt running the whole length on its rails, end rollers and legs.
        box(belt.to - belt.from, 0.07, belt.width, c.belt, 0, belt.y - 0.035, 0),
    ];
    // Hazard stripes round the top of the body.
    const stripes = 12;
    for (let i = 0; i < stripes; i++) {
        const x = -w / 2 + (w / stripes) * (i + 0.5);
        const color = i % 2 === 0 ? c.hazard : c.hazardDark;
        parts.push(box(w / stripes, 0.16, body.depth + 0.04, color, x, body.height - 0.1, 0));
    }
    for (const side of [-1, 1]) {
        parts.push(
            box(
                belt.to - belt.from,
                0.1,
                0.06,
                c.rail,
                0,
                belt.y + 0.02,
                side * (belt.width / 2 + 0.04),
            ),
        );
    }
    for (const x of [belt.from, belt.to]) {
        parts.push(
            placePart(
                new CylinderGeometry(0.09, 0.09, belt.width + 0.12, 10),
                c.rail,
                x,
                belt.y - 0.06,
                0,
                Math.PI / 2,
            ),
        );
        for (const side of [-1, 1]) {
            parts.push(
                box(0.08, belt.y - 0.1, 0.08, c.steelDark, x, (belt.y - 0.1) / 2, side * 0.3),
            );
        }
    }
    // The press's arm: a post behind the belt (out of the camera's way) and a narrow striped
    // beam reaching over it, so the big red head shows either side of it; the warning lamp's
    // base on top.
    const reach = 0.56;
    parts.push(
        box(
            0.22,
            press.beamY - body.height,
            0.22,
            c.steelDark,
            0,
            (press.beamY + body.height) / 2,
            -reach,
        ),
    );
    for (let i = 0; i < 4; i++) {
        const z = -reach - 0.12 + i * 0.22;
        parts.push(box(0.34, 0.3, 0.22, i % 2 === 0 ? c.hazard : c.hazardDark, 0, press.beamY, z));
    }
    parts.push(
        placePart(
            new CylinderGeometry(0.16, 0.2, 0.12, 12),
            c.hazardDark,
            0,
            press.beamY + 0.21,
            0,
        ),
    );
    return parts;
}

function binParts(): BufferGeometry[] {
    const { bin, colors: c } = CANNERY_SHAPE;
    const halfW = bin.width / 2;
    const halfD = bin.depth / 2;
    const parts = [box(bin.width, bin.floor, bin.depth, c.steelDark, bin.x, bin.floor / 2, 0)];
    for (const [dx, dz, sx, sz] of [
        [0, halfD - 0.05, bin.width, 0.1],
        [0, -halfD + 0.05, bin.width, 0.1],
        [halfW - 0.05, 0, 0.1, bin.depth],
        [-halfW + 0.05, 0, 0.1, bin.depth],
    ] as const) {
        parts.push(
            box(sx, bin.height, sz, c.bin, bin.x + dx, bin.height / 2, dz),
            box(sx + 0.04, 0.09, sz + 0.04, c.hazard, bin.x + dx, bin.height, dz),
        );
    }
    return parts;
}

/** The fish crate: a floor of ice, slatted wooden sides on corner posts and a rim. */
function crateParts(): BufferGeometry[] {
    const { crate, colors: c } = CANNERY_SHAPE;
    const halfW = crate.width / 2;
    const halfD = crate.depth / 2;
    const parts = [
        box(crate.width, crate.floor, crate.depth, c.ice, crate.x, crate.floor / 2, crate.z),
    ];
    for (const [dx, dz, sx, sz] of [
        [0, halfD - 0.04, crate.width, 0.08],
        [0, -halfD + 0.04, crate.width, 0.08],
        [halfW - 0.04, 0, 0.08, crate.depth],
        [-halfW + 0.04, 0, 0.08, crate.depth],
    ] as const) {
        // Two slats a side with a gap between them, so the fish show through.
        for (const y of [0.17, 0.43]) {
            parts.push(box(sx, 0.2, sz, c.crate, crate.x + dx, y, crate.z + dz));
        }
        parts.push(
            box(sx + 0.05, 0.07, sz + 0.05, c.crateDark, crate.x + dx, crate.height, crate.z + dz),
        );
    }
    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            parts.push(
                box(
                    0.12,
                    crate.height + 0.06,
                    0.12,
                    c.crateDark,
                    crate.x + sx * (halfW - 0.03),
                    (crate.height + 0.06) / 2,
                    crate.z + sz * (halfD - 0.03),
                ),
            );
        }
    }
    return parts;
}

function palletParts(): BufferGeometry[] {
    const { pallet, colors: c } = CANNERY_SHAPE;
    const parts = [];
    for (const dz of [-0.6, 0, 0.6]) {
        parts.push(box(pallet.size, 0.08, 0.16, c.palletDark, pallet.x, 0.04, dz));
    }
    for (let i = 0; i < 6; i++) {
        const dx = -pallet.size / 2 + 0.12 + (i * (pallet.size - 0.24)) / 5;
        parts.push(box(0.2, 0.06, pallet.size, c.pallet, pallet.x + dx, pallet.top - 0.03, 0));
    }
    return parts;
}

export function createCanneryGeometry(): BufferGeometry {
    return mergeParts([...bodyParts(), ...binParts(), ...crateParts(), ...palletParts()]);
}

/** The press's moving head (its own mesh): a fat red block with a stamping plate and its rod. */
export function createPressHeadGeometry(): BufferGeometry {
    const { press, colors: c } = CANNERY_SHAPE;
    const [x, y, z] = press.size;
    return mergeParts([
        placePart(new BoxGeometry(x, y, z), c.press, 0, 0, 0),
        placePart(new BoxGeometry(x + 0.06, 0.1, z + 0.06), c.pressDark, 0, y / 2 - 0.05, 0),
        placePart(new BoxGeometry(x * 0.78, 0.07, z * 0.78), "#30363c", 0, -y / 2 - 0.03, 0),
        placePart(new CylinderGeometry(0.09, 0.09, 1.3, 10), c.rail, 0, y / 2 + 0.65, 0),
    ]);
}

/** The belt's ribs (their own mesh, slid along while it runs). */
export function createBeltRibsGeometry(): BufferGeometry {
    const { belt, colors: c } = CANNERY_SHAPE;
    const parts = [];
    for (let x = belt.from + belt.rib / 2; x < belt.to - belt.rib / 2; x += belt.rib) {
        parts.push(box(0.06, 0.02, belt.width - 0.06, c.rib, x, belt.y + 0.005, 0));
    }
    return mergeParts(parts);
}

/** The gear on the south face, round its own middle (its own mesh, turned while it works). */
export function createGearGeometry(): BufferGeometry {
    const { gear, colors: c } = CANNERY_SHAPE;
    const parts = [
        placePart(
            new CylinderGeometry(gear.radius, gear.radius, 0.1, 16),
            c.gear,
            0,
            0,
            0,
            Math.PI / 2,
        ),
        placePart(new SphereGeometry(0.09, 8, 6), c.bolt, 0, 0, 0.06),
    ];
    for (let i = 0; i < gear.teeth; i++) {
        const angle = (i / gear.teeth) * Math.PI * 2;
        parts.push(
            placePart(
                new BoxGeometry(0.12, 0.14, 0.1),
                c.gear,
                Math.cos(angle) * (gear.radius + 0.05),
                Math.sin(angle) * (gear.radius + 0.05),
                0,
                0,
                0,
                angle,
            ),
        );
    }
    return mergeParts(parts);
}

/** The warning lamp's dome on the gantry (its own mesh, flashing while the press works). */
export function createLampGeometry(): BufferGeometry {
    const sphere = new SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    sphere.scale(1, 1.3, 1);
    return placePart(sphere, "#ffffff", 0, CANNERY_SHAPE.press.lampY, 0);
}
