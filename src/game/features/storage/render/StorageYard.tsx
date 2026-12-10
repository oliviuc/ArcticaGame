"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { MAP } from "@/game/content/map";
import { useTranslation } from "@/game/core/i18n/i18n";
import { GroundPad } from "@/game/core/render/GroundPad";
import { MergedProps, type PropPiece } from "@/game/core/render/MergedProps";
import { WorldLabel } from "@/game/core/render/WorldLabel";
import { getCount } from "@/game/features/inventory";
import { ResourceStack } from "@/game/core/render/ResourceStack";
import { RESOURCE_VISUALS } from "@/game/core/render/resourceVisuals";
import type { SceneProps } from "@/game/state/game";
import { STORAGE_CAPACITY, STORAGE_INVENTORY } from "@/game/features/storage";

const { center, dropPad, takePad, padRadius } = MAP.storage;

/** Fish pile: 3 x 6 per layer inside the shelter (clear of the barrels and crate), up to 100. */
const PILE_LAYOUT = {
    columns: 3,
    rows: 6,
    spacingX: 0.76,
    spacingZ: 0.44,
    origin: [0, 0.32, -0.18] as const,
};

function StorageLabel({ game }: Pick<SceneProps, "game">) {
    const text = useRef<HTMLSpanElement>(null);
    const last = useRef(-1);
    useFrame(() => {
        const count = getCount(game.store.getState(), STORAGE_INVENTORY, "fish");
        if (count === last.current || !text.current) return;
        last.current = count;
        text.current.textContent = `${count}/${STORAGE_CAPACITY}`;
        text.current.parentElement?.classList.toggle("is-full", count >= STORAGE_CAPACITY);
    });
    return (
        <WorldLabel y={3.6}>
            <div className="label-chip">
                <span aria-hidden>{RESOURCE_VISUALS.fish.icon}</span>
                <span ref={text}>0/{STORAGE_CAPACITY}</span>
            </div>
        </WorldLabel>
    );
}

function PadLabel({ icon, text }: { icon: string; text: "world.store" | "world.take" }) {
    const { t } = useTranslation();
    return (
        <WorldLabel y={0.2}>
            <div className="pad-label">
                <span aria-hidden>{icon}</span> {t(text)}
            </div>
        </WorldLabel>
    );
}

/** Floor boards, roof and clutter, relative to the storage centre. */
const SHELTER: readonly PropPiece[] = [
    { id: "floor-old", x: -0.7, z: -0.65, scale: [2.3, 1, 1.9] },
    { id: "floor-old", x: 0.7, z: -0.65, scale: [2.3, 1, 1.9] },
    { id: "floor-old", x: -0.7, z: 0.65, scale: [2.3, 1, 1.9] },
    { id: "floor-old", x: 0.7, z: 0.65, scale: [2.3, 1, 1.9] },
    { id: "structure-roof", x: 0, z: 0, scale: [2.4, 1.25, 2] },
    { id: "barrel", x: -1.45, z: -1.15 },
    { id: "barrel-open", x: 1.45, z: -1.15 },
    { id: "box-large", x: -1.55, z: 0.9, rotation: 0.2 },
];

/** The shared fish store: shelter, pile sized by the stored amount, and the player pads. */
export function StorageYard({ game }: SceneProps) {
    const playerOn = (pad: "drop" | "take") => () => game.world.storage.activePad === pad;
    return (
        <group>
            <group position={[center.x, 0, center.z]}>
                <MergedProps pieces={SHELTER} seeThrough />
                <group position={[0, 0.12, 0]}>
                    <ResourceStack
                        resource="fish"
                        capacity={STORAGE_CAPACITY}
                        layout={PILE_LAYOUT}
                        count={() => getCount(game.store.getState(), STORAGE_INVENTORY, "fish")}
                        insideSeeThrough
                    />
                </group>
                <StorageLabel game={game} />
            </group>
            <GroundPad
                x={dropPad.x}
                z={dropPad.z}
                radius={padRadius}
                color="#3fb0ff"
                isActive={playerOn("drop")}
            />
            <GroundPad
                x={takePad.x}
                z={takePad.z}
                radius={padRadius}
                color="#ffb340"
                isActive={playerOn("take")}
            />
            <group position={[dropPad.x, 0, dropPad.z]}>
                <PadLabel icon="⬇️" text="world.store" />
            </group>
            <group position={[takePad.x, 0, takePad.z]}>
                <PadLabel icon="⬆️" text="world.take" />
            </group>
        </group>
    );
}
