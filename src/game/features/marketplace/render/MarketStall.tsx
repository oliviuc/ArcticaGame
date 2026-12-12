"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
    CanvasTexture,
    MeshStandardMaterial,
    PlaneGeometry,
    SRGBColorSpace,
    type Group,
} from "three";
import { useStore } from "zustand";
import { BOOTH_IDS, boothPosition } from "@/game/content/buildings";
import { useTranslation } from "@/game/core/i18n/i18n";
import { CANVAS_FONT } from "@/game/core/render/plates/payPlateCanvas";
import { SeeThroughMeshes } from "@/game/core/render/seeThrough/SeeThroughMeshes";
import type { SeeThroughPart } from "@/game/core/render/seeThrough/seeThrough";
import { countBuiltBooths, isBoothBuilt } from "@/game/features/marketplace";
import { getMapLevel, moveWithMarket } from "@/game/features/terrain";
import type { SceneProps } from "@/game/state/game";
import {
    createSignBoardGeometry,
    createStallBulbsGeometry,
    createStallSectionGeometry,
    STALL,
} from "./marketStallGeometry";
import { animatePop, createPop, type Pop } from "@/game/core/render/motion/popWhenBuilt";
import { SquashGroup } from "@/game/core/render/motion/SquashGroup";

/** Canvas pixels per metre of sign. */
const SIGN_PIXELS_PER_METRE = 360;

const SIGN_STYLE = {
    woodTop: "#93592f",
    woodBottom: "#77441f",
    trim: "#b57a45",
    text: "#ffffff",
    textEdge: "#4a2812",
} as const;

/** The sign's painted face: wood, a light trim and the market's name. */
function drawSign(canvas: HTMLCanvasElement, label: string): void {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { width: w, height: h } = canvas;
    const wood = ctx.createLinearGradient(0, 0, 0, h);
    wood.addColorStop(0, SIGN_STYLE.woodTop);
    wood.addColorStop(1, SIGN_STYLE.woodBottom);
    ctx.fillStyle = wood;
    ctx.fillRect(0, 0, w, h);
    const inset = h * 0.09;
    ctx.strokeStyle = SIGN_STYLE.trim;
    ctx.lineWidth = h * 0.035;
    ctx.beginPath();
    ctx.roundRect(inset, inset, w - inset * 2, h - inset * 2, h * 0.08);
    ctx.stroke();

    let size = h * 0.56;
    ctx.font = `900 ${size}px ${CANVAS_FONT}`;
    const fit = (w - inset * 4) / ctx.measureText(label).width;
    if (fit < 1) {
        size *= fit;
        ctx.font = `900 ${size}px ${CANVAS_FONT}`;
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = size * 0.16;
    ctx.strokeStyle = SIGN_STYLE.textEdge;
    ctx.strokeText(label, w / 2, h * 0.54);
    ctx.fillStyle = SIGN_STYLE.text;
    ctx.fillText(label, w / 2, h * 0.54);
}

/**
 * One section of the stall per counter; it pops up when its counter is built, and moves with
 * the market when the map grows.
 */
function StallSection({ game, clock, booth, parts }: StallSectionProps) {
    const group = useRef<Group>(null);
    const pop = useRef<Pop>(createPop());
    useFrame((_, delta) => {
        if (!group.current) return;
        const built = isBoothBuilt(game.store.getState(), booth);
        animatePop(group.current, built, pop.current, delta, game.world.time < 1);
    });
    const { x, z } = boothPosition(useStore(game.store, getMapLevel), booth);
    return (
        <SquashGroup x={x} z={z} move={(out) => moveWithMarket(game, clock.alpha, x, z, out)}>
            <group ref={group}>
                <SeeThroughMeshes parts={parts} />
            </group>
        </SquashGroup>
    );
}

interface StallSectionProps extends SceneProps {
    readonly booth: (typeof BOOTH_IDS)[number];
    readonly parts: readonly SeeThroughPart[];
}

/**
 * The sign over the first `sections` sections, centred on them. Each size of the market has its
 * own sign; the one that fits pops up when the market grows.
 */
function StallSign({ game, clock, sections, label }: StallSignProps) {
    const group = useRef<Group>(null);
    const pop = useRef<Pop>(createPop());
    const counters = BOOTH_IDS.slice(0, sections);
    const level = useStore(game.store, getMapLevel);
    const x = counters.reduce((sum, id) => sum + boothPosition(level, id).x, 0) / sections;
    const z = boothPosition(level, BOOTH_IDS[0] ?? "booth_1").z + STALL.backZ;
    const width = sections * STALL.width - STALL.sign.inset * 2;
    const { height, depth } = STALL.sign;

    const sign = useMemo(() => {
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(width * SIGN_PIXELS_PER_METRE);
        canvas.height = Math.round(height * SIGN_PIXELS_PER_METRE);
        drawSign(canvas, label);
        const texture = new CanvasTexture(canvas);
        texture.colorSpace = SRGBColorSpace;
        texture.anisotropy = 4;
        const face = new PlaneGeometry(width - 0.1, height - 0.1).translate(
            0,
            0,
            depth / 2 + 0.005,
        );
        const board = createSignBoardGeometry(width);
        const woodMaterial = new MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.85,
            flatShading: true,
        });
        const faceMaterial = new MeshStandardMaterial({ map: texture, roughness: 0.8 });
        const parts: readonly SeeThroughPart[] = [
            { geometry: board, material: woodMaterial },
            { geometry: face, material: faceMaterial },
        ];
        return {
            parts,
            dispose() {
                texture.dispose();
                face.dispose();
                board.dispose();
                woodMaterial.dispose();
                faceMaterial.dispose();
            },
        };
    }, [width, height, depth, label]);
    useEffect(() => () => sign.dispose(), [sign]);

    useFrame((_, delta) => {
        if (!group.current) return;
        const shown = countBuiltBooths(game.store.getState()) === sections;
        animatePop(group.current, shown, pop.current, delta, game.world.time < 1);
    });

    return (
        <SquashGroup x={x} z={z} move={(out) => moveWithMarket(game, clock.alpha, x, z, out)}>
            <group position-y={STALL.sign.y} rotation-x={STALL.sign.tilt}>
                <group ref={group}>
                    <SeeThroughMeshes parts={sign.parts} />
                </group>
            </group>
        </SquashGroup>
    );
}

interface StallSignProps extends SceneProps {
    readonly sections: number;
    readonly label: string;
}

/**
 * The market: one wooden stall with a red and white striped awning, glowing bulbs along its
 * edge and a snowy sign with its name. It is built in sections, one per counter, so it starts
 * small and grows by a section when the second counter is bought.
 */
export function MarketStall({ game, clock }: SceneProps) {
    const { t } = useTranslation();
    const label = t("world.market").toLocaleUpperCase();
    const section = useMemo(() => {
        const frame = createStallSectionGeometry();
        const bulbs = createStallBulbsGeometry();
        const wood = new MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.8,
            flatShading: true,
        });
        const glow = new MeshStandardMaterial({
            vertexColors: true,
            emissive: "#ffb347",
            emissiveIntensity: 1.6,
            toneMapped: false,
        });
        const parts: readonly SeeThroughPart[] = [
            { geometry: frame, material: wood },
            { geometry: bulbs, material: glow },
        ];
        return {
            parts,
            dispose() {
                frame.dispose();
                bulbs.dispose();
                wood.dispose();
                glow.dispose();
            },
        };
    }, []);
    useEffect(() => () => section.dispose(), [section]);

    return (
        <group>
            {BOOTH_IDS.map((booth) => (
                <StallSection
                    key={booth}
                    game={game}
                    clock={clock}
                    booth={booth}
                    parts={section.parts}
                />
            ))}
            {BOOTH_IDS.map((_, i) => (
                <StallSign key={i} game={game} clock={clock} sections={i + 1} label={label} />
            ))}
        </group>
    );
}
