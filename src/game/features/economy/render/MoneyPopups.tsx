"use client";

import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { Group } from "three";
import { BOOTHS } from "@/game/content/buildings";
import { PURCHASES } from "@/game/content/purchases";
import type { SceneProps } from "@/game/state/game";

const POOL_SIZE = 8;
const LIFETIME = 1.1;
/** Starts above the booth stock label so the two never overlap. */
const POPUP_HEIGHT = 4.1;

interface Popup {
    active: boolean;
    age: number;
    x: number;
    z: number;
    text: string;
    dirty: boolean;
}

/** "+$10" floating up from a booth after a sale (and "-$" on pads). A fixed pool of labels. */
export function MoneyPopups({ game }: SceneProps) {
    const popups = useMemo<Popup[]>(
        () =>
            Array.from({ length: POOL_SIZE }, () => ({
                active: false,
                age: 0,
                x: 0,
                z: 0,
                text: "",
                dirty: false,
            })),
        [],
    );
    const groups = useRef<(Group | null)[]>([]);
    const labels = useRef<(HTMLDivElement | null)[]>([]);

    useEffect(() => {
        const show = (x: number, z: number, text: string) => {
            const popup = popups.find((p) => !p.active) ?? popups[0];
            if (!popup) return;
            Object.assign(popup, { active: true, age: 0, x, z, text, dirty: true });
        };
        const offSale = game.events.on("saleCompleted", ({ booth, money }) => {
            const { x, z } = BOOTHS[booth].position;
            show(x, z, `+$${money}`);
        });
        const offBuy = game.events.on("purchaseCompleted", ({ purchase }) => {
            const { x, z } = PURCHASES[purchase].position;
            show(x, z, "✓");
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
            if (!group || !label) return;
            if (popup.dirty) {
                popup.dirty = false;
                label.textContent = popup.text;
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
            group.position.set(popup.x, POPUP_HEIGHT + t * 1.6, popup.z);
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
                    <Html center zIndexRange={[40, 31]} pointerEvents="none">
                        <div
                            ref={(el) => {
                                labels.current[i] = el;
                            }}
                            className="money-popup"
                            style={{ display: "none" }}
                        />
                    </Html>
                </group>
            ))}
        </group>
    );
}
