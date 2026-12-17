"use client";

import { useDrag } from "@use-gesture/react";
import { useTranslation } from "@/game/core/i18n/i18n";
import { useRef } from "react";
import type { Game } from "@/game/state/game";
import { setMoveIntent } from "@/game/features/player";

/** Knob travel in CSS pixels; full speed at the edge. */
const RADIUS = 52;
/**
 * A finger must travel this far (CSS pixels) before a press counts as steering: until then it
 * is a tap (a reel), which neither moves the player nor brings the joystick up under the finger.
 */
const TAP_SLOP = 12;

/**
 * Floating joystick: press anywhere in the play area and drag. Screen right is world +x and
 * screen down is world +z (the camera looks north). Writes the DOM directly while dragging.
 * `onPress` runs as a finger touches down anywhere, before any drag: the game's one-finger tap.
 * The joystick only comes up under the finger once it drags; `hideAtRest` hides it otherwise
 * (while fishing, when a press is a tap).
 */
export function Joystick({
    game,
    onPress,
    hideAtRest = false,
}: {
    game: Game;
    onPress?: () => void;
    hideAtRest?: boolean;
}) {
    const { t } = useTranslation();
    const zone = useRef<HTMLDivElement>(null);
    const base = useRef<HTMLDivElement>(null);
    const knob = useRef<HTMLDivElement>(null);
    const steering = useRef(false);

    const bind = useDrag(
        ({ first, last, initial: [ix, iy], movement: [mx, my] }) => {
            const zoneEl = zone.current;
            const baseEl = base.current;
            const knobEl = knob.current;
            if (!zoneEl || !baseEl || !knobEl) return;
            if (first) {
                steering.current = false;
                onPress?.();
            }
            if (last) {
                steering.current = false;
                setMoveIntent(game, 0, 0);
                baseEl.classList.remove("is-active");
                baseEl.style.left = "";
                baseEl.style.top = "";
                knobEl.style.transform = "";
                return;
            }
            const length = Math.hypot(mx, my);
            if (!steering.current) {
                if (length < TAP_SLOP) return;
                // Now it's a drag: the joystick comes up where the finger first touched.
                steering.current = true;
                const rect = zoneEl.getBoundingClientRect();
                baseEl.style.left = `${ix - rect.left}px`;
                baseEl.style.top = `${iy - rect.top}px`;
                baseEl.classList.add("is-active");
            }
            const scale = length > RADIUS ? RADIUS / length : 1;
            knobEl.style.transform = `translate(${mx * scale}px, ${my * scale}px)`;
            setMoveIntent(game, mx / RADIUS, my / RADIUS);
        },
        { pointer: { capture: true }, filterTaps: false },
    );

    return (
        <div ref={zone} className="joystick-zone" {...bind()}>
            <div ref={base} className={hideAtRest ? "joystick is-hidden-at-rest" : "joystick"}>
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
