"use client";

import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { Group } from "three";
import { BOOTHS } from "@/game/content/buildings";
import { PURCHASES } from "@/game/content/purchases";
import { useLabelPortal } from "@/game/core/render/useLabelPortal";
import { CashIcon } from "@/game/core/ui/CashIcon";
import type { SceneProps } from "@/game/state/game";

const POOL_SIZE = 8;
const LIFETIME = 1.1;
const RISE = 1.4;
/** Start heights: above a booth's stock label, or above a pad's price card. */
const START_HEIGHT = { cash: 4.1, done: 3.2 } as const;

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
    const portal = useLabelPortal();

    useEffect(() => {
        const show = (x: number, z: number, kind: PopupKind, text: string) => {
            const popup = popups.find((p) => !p.active) ?? popups[0];
            if (!popup) return;
            Object.assign(popup, { active: true, age: 0, x, z, kind, text, dirty: true });
        };
        const offSale = game.events.on("saleCompleted", ({ booth, money }) => {
            const { x, z } = BOOTHS[booth].position;
            show(x, z, "cash", `+${money}`);
        });
        const offBuy = game.events.on("purchaseCompleted", ({ purchase }) => {
            const { x, z } = PURCHASES[purchase].position;
            show(x, z, "done", "✓");
        });
        return () => {
            offSale();
            offBuy();
        };
    }, [game, popups]);

    useFrame((_, delta) => {
        popups.forEach((popup, i) => {
            const group = groups.current[i];
            const label = labels.current[i];
            const text = texts.current[i];
            if (!group || !label || !text) return;
            if (popup.dirty) {
                popup.dirty = false;
                text.textContent = popup.text;
                label.classList.toggle("is-done", popup.kind === "done");
                label.style.display = "";
            }
            if (!popup.active) return;
            popup.age += delta;
            const t = popup.age / LIFETIME;
            if (t >= 1) {
                popup.active = false;
                label.style.display = "none";
                return;
            }
            group.position.set(popup.x, START_HEIGHT[popup.kind] + t * RISE, popup.z);
            label.style.opacity = `${t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3}`;
        });
    });

    return (
        <group>
            {popups.map((_, i) => (
                <group
                    key={i}
                    ref={(g) => {
                        groups.current[i] = g;
                    }}
                >
                    <Html center zIndexRange={[40, 31]} pointerEvents="none" portal={portal}>
                        <div
                            ref={(el) => {
                                labels.current[i] = el;
                            }}
                            className="money-popup"
                            style={{ display: "none" }}
                        >
                            <CashIcon />
                            <span
                                ref={(el) => {
                                    texts.current[i] = el;
                                }}
                            />
                        </div>
                    </Html>
                </group>
            ))}
        </group>
    );
}
