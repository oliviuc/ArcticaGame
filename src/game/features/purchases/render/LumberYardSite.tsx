"use client";

import { useEffect, useMemo } from "react";
import {
    AdditiveBlending,
    CanvasTexture,
    MeshBasicMaterial,
    MeshStandardMaterial,
    PlaneGeometry,
    RepeatWrapping,
    SpriteMaterial,
    SRGBColorSpace,
} from "three";
import { useStore } from "zustand";
import { MAP } from "@/game/content/map";
import { PURCHASE_IDS, PURCHASES, type PurchaseId } from "@/game/content/purchases";
import { useTranslation } from "@/game/core/i18n/i18n";
import { createDirtTextures } from "@/game/core/render/ground/groundTextures";
import { createGlowTexture, LANTERN_GLOW_STOPS } from "@/game/core/render/lighting/glowTexture";
import { CANVAS_FONT, drawIcon } from "@/game/core/render/plates/payPlateCanvas";
import { ResourceStack } from "@/game/core/render/stacks/ResourceStack";
import type { StackLayout } from "@/game/core/render/stacks/UnitStack";
import { recordFrom } from "@/game/core/records";
import { SquashGroup } from "@/game/core/render/motion/SquashGroup";
import { getMaterialsBrought, isPurchaseAvailable } from "@/game/features/purchases";
import { moveWithMap, type MapPlaces } from "@/game/features/terrain";
import type { SceneProps } from "@/game/state/game";
import {
    BARRIER,
    createBarrierBoards,
    createLanternGlass,
    createYardSiteGeometry,
    createYardSiteGround,
    getLanternSpot,
    SIGN_FACE_OFFSET,
    YARD_SITE,
} from "./yardSiteGeometry";
import { isOpenAt } from "./purchasePlaces";
import { CONSTRUCTION_PLATE_ICONS } from "./purchaseVisuals";

const { center } = MAP.lumberYard.site;

/** The plot stands from the map level its purchase opens at (it springs up with the map). */
const SITE_PLACES = recordFrom(
    PURCHASE_IDS,
    (purchase): MapPlaces =>
        (level) =>
            isOpenAt(purchase, level) ? center : null,
);
const placesOf = (purchase: PurchaseId) => SITE_PLACES[purchase];

/** The logs brought so far: rows of five side by side, their sawn ends to the camera. */
const PILE_LAYOUT = {
    columns: 5,
    rows: 1,
    spacingX: 0.4,
    spacingZ: 0,
    origin: [YARD_SITE.pile.x, 0, YARD_SITE.pile.z],
    yaw: Math.PI / 2,
    stagger: "x",
    yawJitter: 0.03,
} satisfies StackLayout;

/** The lantern's soft halo. */
const LANTERN_GLOW = { size: 1.6, opacity: 0.55 } as const;

/** Canvas pixels per metre of sign. */
const SIGN_PIXELS_PER_METRE = 240;

const SIGN_STYLE = {
    woodLight: "#f1d3a3",
    woodDark: "#e2b980",
    grain: "rgba(150, 95, 45, 0.16)",
    border: "#b7814c",
    ink: "#4a2c17",
} as const;

/**
 * Diagonal orange and white hazard stripes, for the barriers' boards: the box's front and back
 * faces each show the whole texture, repeated along the board.
 */
function createStripeTexture(): CanvasTexture {
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (ctx) {
        ctx.fillStyle = "#fbfbf6";
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = "#f26f1f";
        for (const start of [-size, 0, size]) {
            ctx.beginPath();
            ctx.moveTo(start, size);
            ctx.lineTo(start + size / 2, 0);
            ctx.lineTo(start + size, 0);
            ctx.lineTo(start + size / 2, size);
            ctx.closePath();
            ctx.fill();
        }
    }
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.wrapS = RepeatWrapping;
    texture.repeat.set(Math.round(BARRIER.length / BARRIER.height / 1.4), 1);
    return texture;
}

/** The sign's painted face: light planks with a darker rim, a hammer over the word "build". */
function drawBuildSign(canvas: HTMLCanvasElement, label: string): void {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { width: w, height: h } = canvas;
    const wood = ctx.createLinearGradient(0, 0, 0, h);
    wood.addColorStop(0, SIGN_STYLE.woodLight);
    wood.addColorStop(1, SIGN_STYLE.woodDark);
    ctx.fillStyle = wood;
    ctx.fillRect(0, 0, w, h);
    // Plank seams and a little grain.
    ctx.fillStyle = SIGN_STYLE.grain;
    for (let i = 1; i < 4; i++) ctx.fillRect(0, (h * i) / 4 - h * 0.006, w, h * 0.012);
    const rim = h * 0.05;
    ctx.strokeStyle = SIGN_STYLE.border;
    ctx.lineWidth = rim;
    ctx.strokeRect(rim / 2, rim / 2, w - rim, h - rim);

    ctx.fillStyle = SIGN_STYLE.ink;
    const iconSize = h * 0.42;
    drawIcon(ctx, CONSTRUCTION_PLATE_ICONS.lumber_yard, w / 2, h * 0.37, iconSize);

    let size = h * 0.24;
    ctx.font = `900 ${size}px ${CANVAS_FONT}`;
    const fit = (w * 0.84) / ctx.measureText(label).width;
    if (fit < 1) {
        size *= fit;
        ctx.font = `900 ${size}px ${CANVAS_FONT}`;
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, w / 2, h * 0.76);
}

/** The plot's meshes, materials and sign texture, built once per sign text. */
function useYardSite(label: string) {
    const site = useMemo(() => {
        const { width, height } = YARD_SITE.sign;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(width * SIGN_PIXELS_PER_METRE);
        canvas.height = Math.round(height * SIGN_PIXELS_PER_METRE);
        drawBuildSign(canvas, label);
        const sign = new CanvasTexture(canvas);
        sign.colorSpace = SRGBColorSpace;
        sign.anisotropy = 4;
        const stripes = createStripeTexture();
        const dirt = createDirtTextures();
        const glow = createGlowTexture(LANTERN_GLOW_STOPS);
        return {
            geometry: {
                parts: createYardSiteGeometry(),
                ground: createYardSiteGround(),
                face: new PlaneGeometry(width, height),
                boards: createBarrierBoards(),
                glass: createLanternGlass(),
            },
            materials: {
                parts: new MeshStandardMaterial({
                    vertexColors: true,
                    roughness: 0.85,
                    flatShading: true,
                }),
                ground: new MeshStandardMaterial({
                    map: dirt.map,
                    normalMap: dirt.normalMap,
                    roughness: 0.95,
                }),
                face: new MeshStandardMaterial({ map: sign, roughness: 0.8 }),
                boards: new MeshStandardMaterial({ map: stripes, roughness: 0.7 }),
                glass: new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
                halo: new SpriteMaterial({
                    map: glow,
                    transparent: true,
                    opacity: LANTERN_GLOW.opacity,
                    blending: AdditiveBlending,
                    depthWrite: false,
                    toneMapped: false,
                }),
            },
            textures: [sign, stripes, glow, dirt.map, dirt.normalMap],
        };
    }, [label]);
    useEffect(
        () => () => {
            for (const geometry of Object.values(site.geometry)) geometry.dispose();
            for (const material of Object.values(site.materials)) material.dispose();
            for (const texture of site.textures) texture.dispose();
        },
        [site],
    );
    return site;
}

function Site({ game, clock, purchase }: SceneProps & { purchase: PurchaseId }) {
    const { t } = useTranslation();
    const { geometry, materials } = useYardSite(t("world.build").toLocaleUpperCase());
    const { x, z, y, tilt } = YARD_SITE.sign;
    const brought = () => getMaterialsBrought(game.store.getState(), purchase);
    const needed = PURCHASES[purchase].materials?.amount ?? 0;
    const lantern = useMemo(() => getLanternSpot(), []);
    return (
        <SquashGroup
            x={center.x}
            z={center.z}
            move={(out) => moveWithMap(game, clock.alpha, placesOf(purchase), out)}
        >
            <mesh
                geometry={geometry.ground}
                material={materials.ground}
                position-y={0.02}
                receiveShadow
            />
            <mesh geometry={geometry.parts} material={materials.parts} castShadow receiveShadow />
            <mesh geometry={geometry.boards} material={materials.boards} castShadow />
            <mesh geometry={geometry.glass} material={materials.glass} />
            <sprite
                position={[lantern.x, lantern.y, lantern.z]}
                scale={LANTERN_GLOW.size}
                material={materials.halo}
                renderOrder={2}
            />
            <group position={[x, y, z]} rotation-x={tilt}>
                <mesh
                    geometry={geometry.face}
                    material={materials.face}
                    position-z={SIGN_FACE_OFFSET}
                />
            </group>
            <ResourceStack resource="log" capacity={needed} layout={PILE_LAYOUT} count={brought} />
        </SquashGroup>
    );
}

/**
 * The lumber yard's plot while it can be built (map level 2, before the log crib and the lumber
 * camp stand): a rounded patch of flattened earth in soft snowbanks, fenced by short, thick
 * snow-capped posts with golden rope wrapped round each, a small entrance over the build plate,
 * striped A-frame barriers, a glowing lantern on a corner post, a big BUILD sign in the middle
 * with the build plate in front of it, and the logs brought for it piling up between stakes. Scenery
 * only: nothing on it is solid.
 */
export function LumberYardSite({ game, clock, purchase }: SceneProps & { purchase: PurchaseId }) {
    const available = useStore(game.store, (s) => isPurchaseAvailable(s, purchase));
    return available ? <Site game={game} clock={clock} purchase={purchase} /> : null;
}
