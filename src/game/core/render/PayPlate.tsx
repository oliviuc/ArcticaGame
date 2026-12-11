"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, SRGBColorSpace, type Mesh, type MeshBasicMaterial } from "three";
import { formatNumber, i18n } from "@/game/core/i18n/i18n";
import { GROUND_MARKER } from "./groundMarkers";
import { drawPayPlate, PLATE_PIXELS_PER_METRE, type PayPlateView } from "./payPlateCanvas";
import type { PlateIcon } from "./plateIcons";

export type { PayPlateView } from "./payPlateCanvas";

interface PayPlateProps {
    readonly x: number;
    readonly z: number;
    /** Size on the ground in metres (x, z). */
    readonly width: number;
    readonly depth: number;
    /** What paying gets: a worker, a building... */
    readonly icon: PlateIcon;
    /**
     * Upgrade plates only: the level now (1-based) and how many there are. Adds an up-arrow
     * badge to the icon and a pip per level.
     */
    readonly level?: number;
    readonly maxLevel?: number;
    /** Polled every frame: fill in the view (visibility, price, progress). */
    readonly read: (view: PayPlateView) => void;
}

/** Hold and paid progress are redrawn in steps this fine; other changes redraw at once. */
const PROGRESS_STEPS = 64;

const quantize = (value: number) => Math.round(Math.min(Math.max(value, 0), 1) * PROGRESS_STEPS);

/**
 * The place to stand to pay for something: a see-through slab on the ground with white corner
 * marks, an icon for what it buys and the price still due. Its frame loads (a solid trace,
 * clockwise from the top) while the player stands still before money moves, and it fills from
 * the bottom as it is paid. Drawn into a small canvas texture, redrawn only when something it
 * shows changes.
 */
export function PayPlate({ x, z, width, depth, icon, level, maxLevel, read }: PayPlateProps) {
    const mesh = useRef<Mesh>(null);
    const material = useRef<MeshBasicMaterial>(null);
    const view = useRef<PayPlateView>({
        visible: false,
        price: 0,
        hold: 0,
        paid: 0,
        affordable: false,
    });
    const drawn = useRef<{
        icon: PlateIcon | null;
        level: number;
        language: string;
        price: number;
        hold: number;
        paid: number;
        affordable: boolean;
    }>({
        icon: null,
        level: -1,
        language: "",
        price: -1,
        hold: -1,
        paid: -1,
        affordable: false,
    });

    const { texture, ctx } = useMemo(() => {
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(width * PLATE_PIXELS_PER_METRE);
        canvas.height = Math.round(depth * PLATE_PIXELS_PER_METRE);
        const map = new CanvasTexture(canvas);
        map.colorSpace = SRGBColorSpace;
        map.anisotropy = 4;
        return { texture: map, ctx: canvas.getContext("2d") };
    }, [width, depth]);
    useEffect(() => () => texture.dispose(), [texture]);

    useFrame(() => {
        const m = mesh.current;
        if (!m) return;
        const v = view.current;
        read(v);
        m.visible = v.visible;
        if (!v.visible) return;
        const last = drawn.current;
        const hold = quantize(v.hold);
        const paid = quantize(v.paid);
        if (
            icon === last.icon &&
            (level ?? 0) === last.level &&
            i18n.language === last.language &&
            v.price === last.price &&
            hold === last.hold &&
            paid === last.paid &&
            v.affordable === last.affordable
        ) {
            return;
        }
        last.icon = icon;
        last.level = level ?? 0;
        last.language = i18n.language;
        last.price = v.price;
        last.hold = hold;
        last.paid = paid;
        last.affordable = v.affordable;
        const map = material.current?.map;
        if (!ctx || !map) return;
        const plateLevel =
            level !== undefined && maxLevel !== undefined
                ? { current: level, max: maxLevel }
                : null;
        drawPayPlate(ctx, icon, plateLevel, formatNumber(v.price), v);
        map.needsUpdate = true;
    });

    return (
        <mesh
            ref={mesh}
            position={[x, GROUND_MARKER.height.plate, z]}
            rotation-x={-Math.PI / 2}
            renderOrder={GROUND_MARKER.renderOrder.plate}
            visible={false}
        >
            <planeGeometry args={[width, depth]} />
            <meshBasicMaterial
                ref={material}
                map={texture}
                transparent
                depthWrite={false}
                toneMapped={false}
            />
        </mesh>
    );
}
