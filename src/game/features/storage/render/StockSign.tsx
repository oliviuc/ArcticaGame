"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { PlaneGeometry, MeshStandardMaterial, type Group } from "three";
import type { ResourceId } from "@/game/content/resources";
import { createStockFace } from "@/game/core/render/signs/stockFace";
import {
    createStockSignBoardGeometry,
    STOCK_SIGN_COLORS,
    type StockSignShape,
} from "./stockSignGeometry";

/** How far the face floats off the board, in metres. */
const FACE_GAP = 0.004;
/** The board swells by `growth` when the count changes and settles over `seconds`. */
const BUMP = { growth: 0.1, seconds: 0.22 } as const;

interface StockSignProps {
    readonly resource: ResourceId;
    /** Polled every frame: units in the store. */
    readonly count: () => number;
    /** Most units the store keeps. */
    readonly capacity: number;
    readonly shape: StockSignShape;
}

/**
 * A store's wooden stock sign, centred on its parent group's origin and facing +z: the board
 * and its painted face with the resource and "12/100" (`stockFace.ts`), in red once the store
 * is full. Every change of the count bumps the board.
 */
export function StockSign({ resource, count, capacity, shape }: StockSignProps) {
    const { width, height, depth } = shape;
    const sign = useMemo(
        () => ({
            // A little smaller than the board, so its rounded corners stay bare wood.
            face: new PlaneGeometry(width - 0.06, height - 0.06),
            stock: createStockFace(width, height, {
                resources: [resource],
                warnWhen: "full",
                wood: STOCK_SIGN_COLORS.wood,
            }),
            board: createStockSignBoardGeometry(shape),
            wood: new MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.9,
                flatShading: true,
            }),
        }),
        [shape, width, height, resource],
    );
    useEffect(
        () => () => {
            sign.stock.dispose();
            sign.face.dispose();
            sign.board.dispose();
            sign.wood.dispose();
        },
        [sign],
    );
    const source = useMemo(() => ({ count, capacity: () => capacity }), [count, capacity]);
    const group = useRef<Group>(null);
    const bump = useRef(0);
    useFrame((_, delta) => {
        if (sign.stock.update(source) !== 0) bump.current = 1;
        if (bump.current > 0 && group.current) {
            bump.current = Math.max(0, bump.current - delta / BUMP.seconds);
            group.current.scale.setScalar(1 + BUMP.growth * bump.current);
        }
    });
    return (
        <group ref={group}>
            <mesh geometry={sign.board} material={sign.wood} castShadow receiveShadow />
            <mesh geometry={sign.face} position-z={depth / 2 + FACE_GAP} receiveShadow>
                <meshStandardMaterial map={sign.stock.texture} roughness={0.8} />
            </mesh>
        </group>
    );
}
