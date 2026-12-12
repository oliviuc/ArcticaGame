"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Group } from "three";
import {
    createLabelId,
    DEFAULT_LABEL_Z,
    registerLabel,
    updateLabel,
    type LabelZRange,
} from "./labelRegistry";

interface WorldLabelProps {
    /** Height above the parent's origin, in metres. */
    readonly y: number;
    readonly children: ReactNode;
    /** Polled every frame; the label hides when it returns false. */
    readonly isVisible?: () => boolean;
    /** z-index of the nearest and the furthest label of this kind. */
    readonly zRange?: LabelZRange;
}

/**
 * Screen-aligned DOM label centred on a point in the world. Always readable, never intercepts
 * input. Its content is rendered in the page (not the canvas), so it must be plain DOM;
 * content that changes often should write to DOM refs in useFrame (`useLiveText`).
 */
export function WorldLabel({ y, children, isVisible, zRange = DEFAULT_LABEL_Z }: WorldLabelProps) {
    const anchor = useRef<Group>(null);
    const [id] = useState(createLabelId);

    useLayoutEffect(() => {
        if (anchor.current) return registerLabel(id, anchor.current, zRange);
    }, [id, zRange]);

    useLayoutEffect(() => {
        updateLabel(id, children, isVisible);
    }, [id, zRange, children, isVisible]);

    return <group ref={anchor} position={[0, y, 0]} />;
}
