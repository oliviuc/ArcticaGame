"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { BOOTH_IDS, BOOTHS, type BoothId } from "@/game/content/buildings";
import { MAP } from "@/game/content/map";
import { GroundPad } from "@/game/core/render/GroundPad";
import { MARKER_COLORS } from "@/game/core/render/groundMarkers";
import { MergedProps, type PropPiece } from "@/game/core/render/MergedProps";
import { Prop } from "@/game/core/render/Prop";
import { ResourceStack } from "@/game/core/render/ResourceStack";
import { StockLabel } from "@/game/core/render/StockLabel";
import type { StackLayout } from "@/game/core/render/UnitStack";
import { boothInventoryId, getCount } from "@/game/features/inventory";
import {
    BOOTH_CAPACITY,
    getBoothPoints,
    getBoothRuntime,
    isBoothBuilt,
} from "@/game/features/marketplace";
import type { SceneProps } from "@/game/state/game";

/** Fish on the counter are drawn larger (see RESOURCE_VISUALS): 2 x 2 per layer. */
const DISPLAY_LAYOUT = {
    columns: 2,
    rows: 2,
    spacingX: 0.85,
    spacingZ: 0.6,
    origin: [0, 1, -0.18],
} satisfies StackLayout;

const BUILD_SECONDS = 0.7;
/** The shelter sits behind the seller; the stock sign hangs on its roof. */
const SHELTER_Z = -2.6;
const STOCK_LABEL_Y = 2.9;
/** See-through when the player walks behind it. */
const SHELTER: readonly PropPiece[] = [
    { id: "structure-roof", x: 0, z: SHELTER_Z, scale: [1.9, 1.45, 1] },
];

/** Overshooting pop used when a booth appears. */
function popScale(t: number): number {
    if (t >= 1) return 1;
    return Math.sin(t * Math.PI * 0.5) * (1 + 0.25 * Math.sin(t * Math.PI));
}

function BoothModel({ game, booth }: Pick<SceneProps, "game"> & { booth: BoothId }) {
    const group = useRef<Group>(null);
    const age = useRef(-1);
    useFrame((_, delta) => {
        const g = group.current;
        if (!g) return;
        const built = isBoothBuilt(game.store.getState(), booth);
        if (!built) {
            g.visible = false;
            age.current = -1;
            return;
        }
        g.visible = true;
        // Booths built at load appear instantly; new ones pop up.
        if (age.current < 0) age.current = game.world.time < 1 ? BUILD_SECONDS : 0;
        if (age.current < BUILD_SECONDS) {
            age.current += delta;
            const s = popScale(Math.min(age.current / BUILD_SECONDS, 1));
            g.scale.set(s, s, s);
        } else g.scale.set(1, 1, 1);
    });
    return (
        <group ref={group}>
            {/* The shelter stands behind the seller so the camera can see them at the counter. */}
            <MergedProps pieces={SHELTER} seeThrough />
            <Prop id="freezer" position={[0, 0, 0]} />
            <Prop id="barrel-open" position={[-1.5, 0, -0.4]} />
            <Prop id="box-open" position={[1.45, 0, -0.3]} rotation-y={0.3} />
            <ResourceStack
                resource="fish"
                capacity={BOOTH_CAPACITY}
                layout={DISPLAY_LAYOUT}
                count={() => getCount(game.store.getState(), boothInventoryId(booth), "fish")}
            />
        </group>
    );
}

/** Behind-the-counter spot: the player sells here when no salesperson is hired. */
function OperatorPad({ game, booth }: Pick<SceneProps, "game"> & { booth: BoothId }) {
    const { operator } = getBoothPoints(booth);
    const runtime = getBoothRuntime(game, booth);
    return (
        <GroundPad
            x={operator.x}
            z={operator.z}
            radius={MAP.market.operatorZoneRadius}
            color={MARKER_COLORS.sell}
            isVisible={() => isBoothBuilt(game.store.getState(), booth) && !runtime.staffed}
            isActive={() => runtime.playerOperating}
        />
    );
}

/** All marketplace booths: counter, canopy, displayed stock, queue lane and sell spot. */
export function Booths({ game }: SceneProps) {
    return (
        <group>
            {BOOTH_IDS.map((booth) => {
                const { x, z } = BOOTHS[booth].position;
                return (
                    <group key={booth}>
                        <group position={[x, 0, z]}>
                            <BoothModel game={game} booth={booth} />
                            <group position={[0, 0, SHELTER_Z]}>
                                <StockLabel
                                    resource="fish"
                                    capacity={BOOTH_CAPACITY}
                                    count={() =>
                                        getCount(
                                            game.store.getState(),
                                            boothInventoryId(booth),
                                            "fish",
                                        )
                                    }
                                    y={STOCK_LABEL_Y}
                                    warnWhen="empty"
                                    isVisible={() => isBoothBuilt(game.store.getState(), booth)}
                                />
                            </group>
                        </group>
                        <OperatorPad game={game} booth={booth} />
                    </group>
                );
            })}
        </group>
    );
}
