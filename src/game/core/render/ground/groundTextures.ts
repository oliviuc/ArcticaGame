import { CanvasTexture, NoColorSpace, RepeatWrapping, SRGBColorSpace } from "three";

/** Metres of ground one texture tile covers. Ground meshes use world metres as their UVs. */
export const SNOW_TILE = 10;
export const COBBLE_TILE = 2.4;
export const DIRT_TILE = 7;

const SIZE = 512;

/** A colour map and the normal map that gives it relief under the sun. */
export interface SurfaceTextures {
    readonly map: CanvasTexture;
    readonly normalMap: CanvasTexture;
}

/** Deterministic 0..1 hash of a pixel, so the textures come out the same on every load. */
function hash(x: number, y: number, seed: number): number {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0), 1);
    return t * t * (3 - 2 * t);
}

/**
 * Smooth value noise that repeats every SIZE pixels: octaves of `cells` lattice cells across
 * the tile, each a fraction of the one before. Returns 0..1 per pixel.
 */
function tileableNoise(octaves: readonly { cells: number; weight: number }[], seed: number) {
    const out = new Float32Array(SIZE * SIZE);
    let total = 0;
    octaves.forEach(({ cells, weight }, o) => {
        total += weight;
        const step = SIZE / cells;
        for (let y = 0; y < SIZE; y++) {
            const gy = y / step;
            const y0 = Math.floor(gy);
            const ty = smoothstep(0, 1, gy - y0);
            for (let x = 0; x < SIZE; x++) {
                const gx = x / step;
                const x0 = Math.floor(gx);
                const tx = smoothstep(0, 1, gx - x0);
                const s = seed + o * 101;
                const a = hash(x0 % cells, y0 % cells, s);
                const b = hash((x0 + 1) % cells, y0 % cells, s);
                const c = hash(x0 % cells, (y0 + 1) % cells, s);
                const d = hash((x0 + 1) % cells, (y0 + 1) % cells, s);
                const top = a + (b - a) * tx;
                const bottom = c + (d - c) * tx;
                out[y * SIZE + x]! += (top + (bottom - top) * ty) * weight;
            }
        }
    });
    for (let i = 0; i < out.length; i++) out[i]! /= total;
    return out;
}

function makeTexture(
    image: ImageData,
    tileMetres: number,
    colorSpace: typeof SRGBColorSpace | typeof NoColorSpace,
): CanvasTexture {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas is not available");
    ctx.putImageData(image, 0, 0);
    const texture = new CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.colorSpace = colorSpace;
    texture.repeat.set(1 / tileMetres, 1 / tileMetres);
    texture.anisotropy = 4;
    return texture;
}

/**
 * A tangent-space normal map from a height field (0..1 per pixel, wrapping at the edges).
 * Canvas rows run down while the texture's v runs up, hence the sign of the y slope.
 */
function normalMapFrom(height: Float32Array, strength: number, tileMetres: number) {
    const image = new ImageData(SIZE, SIZE);
    const at = (x: number, y: number) =>
        height[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)] ?? 0;
    for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
            const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
            const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
            const length = Math.hypot(dx, dy, 1);
            const i = (y * SIZE + x) * 4;
            image.data[i] = (-dx / length) * 127.5 + 127.5;
            image.data[i + 1] = (dy / length) * 127.5 + 127.5;
            image.data[i + 2] = (1 / length) * 127.5 + 127.5;
            image.data[i + 3] = 255;
        }
    }
    return makeTexture(image, tileMetres, NoColorSpace);
}

/**
 * Fresh snow: soft wind-blown drifts and fine grain as relief, bluish in the hollows and
 * bright on the crests, with a scatter of glinting crystals.
 */
export function createSnowTextures(): SurfaceTextures {
    const height = tileableNoise(
        [
            { cells: 2, weight: 1 },
            { cells: 5, weight: 0.55 },
            { cells: 12, weight: 0.3 },
            { cells: 32, weight: 0.14 },
            { cells: 128, weight: 0.09 },
        ],
        7,
    );
    const image = new ImageData(SIZE, SIZE);
    for (let y = 0; y < SIZE; y++) {
        for (let x = 0; x < SIZE; x++) {
            const p = y * SIZE + x;
            const t = smoothstep(0.28, 0.72, height[p] ?? 0);
            const glint = hash(x, y, 3) > 0.9965 ? 1 : 0;
            const i = p * 4;
            image.data[i] = 210 + 42 * t + glint * 6;
            image.data[i + 1] = 225 + 28 * t + glint * 4;
            image.data[i + 2] = 241 + 14 * t;
            image.data[i + 3] = 255;
        }
    }
    return {
        map: makeTexture(image, SNOW_TILE, SRGBColorSpace),
        normalMap: normalMapFrom(height, 22, SNOW_TILE),
    };
}

/**
 * Packed earth in the snow's soft style (a building plot): the same gentle drifts as relief,
 * a warm darker brown in the hollows and a lighter one on the crests, nothing else.
 */
export function createDirtTextures(): SurfaceTextures {
    const height = tileableNoise(
        [
            { cells: 2, weight: 1 },
            { cells: 5, weight: 0.55 },
            { cells: 12, weight: 0.3 },
            { cells: 32, weight: 0.12 },
        ],
        19,
    );
    const hollow = [150, 104, 66];
    const crest = [196, 148, 101];
    const image = new ImageData(SIZE, SIZE);
    for (let p = 0; p < SIZE * SIZE; p++) {
        const t = smoothstep(0.28, 0.72, height[p] ?? 0);
        for (let c = 0; c < 3; c++) {
            const low = hollow[c] ?? 0;
            image.data[p * 4 + c] = low + ((crest[c] ?? 0) - low) * t;
        }
        image.data[p * 4 + 3] = 255;
    }
    return {
        map: makeTexture(image, DIRT_TILE, SRGBColorSpace),
        normalMap: normalMapFrom(height, 22, DIRT_TILE),
    };
}

/** Pale, cool stone shades with a touch of warmth, picked per stone, so paths sit in the snow. */
const STONES: readonly (readonly [number, number, number])[] = [
    [216, 196, 186],
    [206, 188, 182],
    [224, 206, 194],
    [198, 182, 178],
    [218, 200, 188],
    [210, 194, 190],
];
const GROUT: readonly [number, number, number] = [164, 150, 158];
const SNOW: readonly [number, number, number] = [234, 239, 246];
const ROWS = 7;
/** Gap between stones and how far in from their edge they round up to full height, in pixels. */
const JOINT = 6;
const BEVEL = 14;

interface StoneRow {
    /** Where the row starts, so joints don't line up with the row above. */
    readonly shift: number;
    /** Right edge of each stone, measured from `shift`; the last one is SIZE. */
    readonly ends: readonly number[];
}

/** Rows of 5–7 stones of uneven width that wrap round the tile. */
function layoutRows(): StoneRow[] {
    const rows: StoneRow[] = [];
    for (let r = 0; r < ROWS; r++) {
        const count = 5 + Math.floor(hash(r, 0, 41) * 3);
        const weights = Array.from({ length: count }, (_, i) => 0.7 + hash(r, i, 42) * 0.6);
        const sum = weights.reduce((a, b) => a + b, 0);
        let end = 0;
        const ends = weights.map((w) => (end += (w / sum) * SIZE));
        rows.push({ shift: hash(r, 0, 43) * SIZE, ends });
    }
    return rows;
}

/**
 * Rounded cobblestones in staggered rows of uneven stones: each a slightly different pale shade,
 * domed so the sun catches its top and its edges fall into the joints, the joints mostly packed
 * with snow and a dusting of snow over some stones.
 */
export function createCobbleTextures(): SurfaceTextures {
    const rows = layoutRows();
    const rowHeight = SIZE / ROWS;
    const height = new Float32Array(SIZE * SIZE);
    const image = new ImageData(SIZE, SIZE);
    const snowInJoints = tileableNoise([{ cells: 6, weight: 1 }], 44);
    const dusting = tileableNoise(
        [
            { cells: 4, weight: 1 },
            { cells: 16, weight: 0.5 },
        ],
        48,
    );
    for (let y = 0; y < SIZE; y++) {
        const r = Math.floor(y / rowHeight);
        const row = rows[r] ?? rows[0]!;
        const top = r * rowHeight;
        for (let x = 0; x < SIZE; x++) {
            const local = (x - row.shift + SIZE) % SIZE;
            let s = 0;
            while (s < row.ends.length - 1 && local >= (row.ends[s] ?? SIZE)) s++;
            const left = s === 0 ? 0 : (row.ends[s - 1] ?? 0);
            const right = row.ends[s] ?? SIZE;
            // Distance inside a rounded box: positive within the stone, up to its middle.
            const inset = JOINT / 2 + hash(r, s, 45) * 2;
            const halfW = (right - left) / 2 - inset;
            const halfH = rowHeight / 2 - inset;
            const corner = Math.min(halfW, halfH) * 0.8;
            const qx = Math.abs(local - (left + right) / 2) - (halfW - corner);
            const qy = Math.abs(y - (top + rowHeight / 2)) - (halfH - corner);
            const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
            const inside = corner - outside - Math.max(Math.min(Math.max(qx, qy), 0), -corner);
            const p = y * SIZE + x;
            const grain = hash(x, y, 46);
            const dome = Math.sqrt(smoothstep(0, BEVEL, inside));
            height[p] = dome * (0.92 + grain * 0.08);
            const i = p * 4;
            if (inside <= 0) {
                const snowy = smoothstep(0.5, 0.68, snowInJoints[p] ?? 0);
                for (let c = 0; c < 3; c++) {
                    const g = GROUT[c] ?? 0;
                    image.data[i + c] = g + ((SNOW[c] ?? 0) - g) * snowy + grain * 8;
                }
            } else {
                const stone = STONES[Math.floor(hash(r, s, 47) * STONES.length)] ?? STONES[0]!;
                // Darker towards the joints, lighter on the stone's top-left where the sun is.
                const nx = (local - (left + right) / 2) / halfW;
                const ny = (y - (top + rowHeight / 2)) / halfH;
                const light = 0.8 + 0.16 * dome + 0.05 * (1 - (nx + ny) / 2) + grain * 0.04;
                const dust = smoothstep(0.6, 0.82, dusting[p] ?? 0) * 0.5;
                for (let c = 0; c < 3; c++) {
                    const lit = (stone[c] ?? 0) * light;
                    image.data[i + c] = lit + ((SNOW[c] ?? 0) - lit) * dust;
                }
            }
            image.data[i + 3] = 255;
        }
    }
    return {
        map: makeTexture(image, COBBLE_TILE, SRGBColorSpace),
        normalMap: normalMapFrom(height, 3, COBBLE_TILE),
    };
}
