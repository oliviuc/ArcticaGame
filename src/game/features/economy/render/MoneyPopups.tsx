"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { Group } from "three";
import { boothPosition } from "@/game/content/buildings";
import { purchasePosition, PURCHASES } from "@/game/content/purchases";
import { formatNumber } from "@/game/core/i18n/i18n";
import type { LabelZRange } from "@/game/core/render/labels/labelRegistry";
import { WorldLabel } from "@/game/core/render/labels/WorldLabel";
import { CashIcon } from "@/game/core/ui/CashIcon";
import { getMapLevel } from "@/game/features/terrain";
import type { SceneProps } from "@/game/state/game";

const POOL_SIZE = 8;
const LIFETIME = 1.1;
const RISE = 1.4;
/** Share of the lifetime after which a popup fades out. */
const FADE_FROM = 0.7;
/** Start heights: above a booth's stock label, or above a pad's price card. */
const START_HEIGHT = { cash: 4.1, done: 3.2, pickup: 3.7 } as const;

/** Over every other world label. */
const POPUP_Z: LabelZRange = [40, 31];

type PopupKind = keyof typeof START_HEIGHT;

interface Popup {
    active: boolean;
    age: number;
    x: number;
    z: number;
    kind: PopupKind;
    text: string;
    dirty: boolean;
}

/** Rises and fades every active popup; writes the DOM only for popups that changed. */
function updatePopups(
    popups: readonly Popup[],
    groups: readonly (Group | null)[],
    labels: readonly (HTMLDivElement | null)[],
    texts: readonly (HTMLSpanElement | null)[],
    delta: number,
): void {
    for (let i = 0; i < popups.length; i++) {
        const popup = popups[i];
        const group = groups[i];
        const label = labels[i];
        const text = texts[i];
        if (!popup || !group || !label || !text) continue;
        if (popup.dirty) {
            popup.dirty = false;
            text.textContent = popup.text;
            label.classList.toggle("is-done", popup.kind === "done");
            label.style.opacity = "1";
        }
        if (!popup.active) continue;
        popup.age += delta;
        const t = popup.age / LIFETIME;
        if (t >= 1) {
            popup.active = false;
            continue;
        }
        group.position.set(popup.x, START_HEIGHT[popup.kind] + t * RISE, popup.z);
        if (t > FADE_FROM) label.style.opacity = String(1 - (t - FADE_FROM) / (1 - FADE_FROM));
    }
}

/**
 * "+10" (with the cash icon) rising from a booth after a sale (the money itself drops onto
 * the booth's cash pile), "✓" on a finished pad. A fixed pool of labels.
 */
export function MoneyPopups({ game }: SceneProps) {
    const popups = useMemo<Popup[]>(
        () =>
            Array.from({ length: POOL_SIZE }, () => ({
                active: false,
                age: 0,
                x: 0,
                z: 0,
                kind: "cash",
                text: "",
                dirty: false,
            })),
        [],
    );
    const groups = useRef<(Group | null)[]>([]);
    const labels = useRef<(HTMLDivElement | null)[]>([]);
    const texts = useRef<(HTMLSpanElement | null)[]>([]);

    useEffect(() => {
        const show = (x: number, z: number, kind: PopupKind, text: string) => {
            const popup = popups.find((p) => !p.active) ?? popups[0];
            if (!popup) return;
            Object.assign(popup, { active: true, age: 0, x, z, kind, text, dirty: true });
        };
        const offSale = game.events.on("saleCompleted", ({ booth, money }) => {
            const { x, z } = boothPosition(getMapLevel(game.store.getState()), booth);
            show(x, z, "cash", `+${formatNumber(money)}`);
        });
        let collected = 0;
        const offPickup = game.events.on("cashCollected", ({ amount, remaining }) => {
            collected += amount;
            if (remaining > 0 && game.world.economy.collectLeft > amount) return;
            const { x, z } = game.world.player;
            show(x, z, "pickup", "+" + formatNumber(collected));
            collected = 0;
        });
        const offBuy = game.events.on("purchaseCompleted", ({ purchase }) => {
            // Hires show the arrival celebration on their pad.
            if (PURCHASES[purchase].effect.kind === "hire") return;
            const { x, z } = purchasePosition(getMapLevel(game.store.getState()), purchase);
            show(x, z, "done", "✓");
        });
        return () => {
            offPickup();
            offSale();
            offBuy();
        };
    }, [game, popups]);

    useFrame((_, delta) => {
        updatePopups(popups, groups.current, labels.current, texts.current, delta);
    });

    return (
        <group>
            {popups.map((popup, i) => (
                <group
                    key={i}
                    ref={(g) => {
                        groups.current[i] = g;
                    }}
                >
                    <WorldLabel y={0} zRange={POPUP_Z} isVisible={() => popup.active}>
                        <div
                            ref={(el) => {
                                labels.current[i] = el;
                            }}
                            className="money-popup"
                        >
                            <CashIcon />
                            <span
                                ref={(el) => {
                                    texts.current[i] = el;
                                }}
                            />
                        </div>
                    </WorldLabel>
                </group>
            ))}
        </group>
    );
}
