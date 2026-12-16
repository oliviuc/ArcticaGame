"use client";

import { useDrag } from "@use-gesture/react";
import { useTranslation } from "@/game/core/i18n/i18n";
import { useRef } from "react";
import type { Game } from "@/game/state/game";
import { setMoveIntent } from "@/game/features/player";

/** Knob travel in CSS pixels; full speed at the edge. */
const RADIUS = 52;

/**
 * Floating joystick: press anywhere in the play area and drag. Screen right is world +x and
 * screen down is world +z (the camera looks north). Writes the DOM directly while dragging.
 */
export function Joystick({ game }: { game: Game }) {
    const { t } = useTranslation();
    const zone = useRef<HTMLDivElement>(null);
    const base = useRef<HTMLDivElement>(null);
    const knob = useRef<HTMLDivElement>(null);

    const bind = useDrag(
        ({ first, last, initial: [ix, iy], movement: [mx, my] }) => {
            const zoneEl = zone.current;
            const baseEl = base.current;
            const knobEl = knob.current;
            if (!zoneEl || !baseEl || !knobEl) return;
            if (first) {
                const rect = zoneEl.getBoundingClientRect();
                baseEl.style.left = `${ix - rect.left}px`;
                baseEl.style.top = `${iy - rect.top}px`;
                baseEl.classList.add("is-active");
            }
            if (last) {
                setMoveIntent(game, 0, 0);
                baseEl.classList.remove("is-active");
                baseEl.style.left = "";
                baseEl.style.top = "";
                knobEl.style.transform = "";
                return;
            }
            const length = Math.hypot(mx, my);
            const scale = length > RADIUS ? RADIUS / length : 1;
            knobEl.style.transform = `translate(${mx * scale}px, ${my * scale}px)`;
            setMoveIntent(game, mx / RADIUS, my / RADIUS);
        },
        { pointer: { capture: true }, filterTaps: false },
    );

    return (
        <div ref={zone} className="joystick-zone" {...bind()}>
            <div ref={base} className="joystick">
                <div className="joystick__marks" aria-hidden>
                    <i />
                    <i />
                    <i />
                    <i />
                </div>
                <div className="joystick__hint" aria-hidden>
                    <span>{t("hud.drag")}</span>
                    <span>
                        <kbd>WASD</kbd> {t("hud.move")}
                    </span>
                </div>
                <div ref={knob} className="joystick__knob" />
            </div>
        </div>
    );
}
