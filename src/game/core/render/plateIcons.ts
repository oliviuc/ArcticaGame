/**
 * A single-path vector icon drawn on pay plates (canvas `Path2D`): third-party glyphs credited
 * in `public/ASSETS.md`. `size` is the square viewBox the path data is drawn in.
 */
export interface PlateIcon {
    readonly size: number;
    readonly path: string;
}

/** Up arrow on the badge of upgrade plates. Material Design Icons `arrow-up-bold` (Apache 2.0). */
export const UPGRADE_ARROW_ICON: PlateIcon = {
    size: 24,
    path: "M15 20H9v-8H4.16L12 4.16L19.84 12H15z",
};

const paths = new Map<string, Path2D>();

/** The icon's `Path2D`, built once (Path2D only exists in the browser, so not at import). */
export function plateIconPath(icon: PlateIcon): Path2D {
    let path = paths.get(icon.path);
    if (!path) {
        path = new Path2D(icon.path);
        paths.set(icon.path, path);
    }
    return path;
}
