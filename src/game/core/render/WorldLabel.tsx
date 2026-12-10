"use client";

import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef, type ReactNode } from "react";
import { useLabelPortal } from "./useLabelPortal";

interface WorldLabelProps {
    /** Height above the parent's origin, in metres. */
    readonly y: number;
    readonly children: ReactNode;
    /** Polled every frame; the label hides when it returns false. */
    readonly isVisible?: () => boolean;
}

/**
 * Screen-aligned DOM label anchored to a point in the world. Always readable, never
 * intercepts input. Content updates that happen often should write to DOM refs in useFrame.
 */
export function WorldLabel({ y, children, isVisible }: WorldLabelProps) {
    const wrapper = useRef<HTMLDivElement>(null);
    const shown = useRef(true);
    const portal = useLabelPortal();

    useFrame(() => {
        if (!isVisible || !wrapper.current) return;
        const next = isVisible();
        if (next === shown.current) return;
        shown.current = next;
        wrapper.current.style.display = next ? "" : "none";
    });

    return (
        <Html
            center
            position={[0, y, 0]}
            zIndexRange={[30, 0]}
            pointerEvents="none"
            portal={portal}
        >
            <div ref={wrapper} className="world-label">
                {children}
            </div>
        </Html>
    );
}
