"use client";

import { useEffect } from "react";
import type { Game } from "@/game/state/game";
import { setMoveIntent } from "@/game/features/player";

/** Key → direction on the ground: x is east, z is south (towards the camera). */
const KEY_DIRECTIONS: Readonly<Record<string, readonly [number, number]>> = {
    KeyW: [0, -1],
    ArrowUp: [0, -1],
    KeyS: [0, 1],
    ArrowDown: [0, 1],
    KeyA: [-1, 0],
    ArrowLeft: [-1, 0],
    KeyD: [1, 0],
    ArrowRight: [1, 0],
};

/** WASD / arrow keys for desktop, sharing the joystick's move command. */
export function useKeyboardMovement(game: Game, paused: boolean): void {
    useEffect(() => {
        if (paused) return;
        const held = new Set<string>();
        const apply = () => {
            let x = 0;
            let z = 0;
            for (const code of held) {
                const direction = KEY_DIRECTIONS[code];
                if (!direction) continue;
                x += direction[0];
                z += direction[1];
            }
            setMoveIntent(game, x, z);
        };
        const down = (event: KeyboardEvent) => {
            if (!KEY_DIRECTIONS[event.code] || held.has(event.code)) return;
            event.preventDefault();
            held.add(event.code);
            apply();
        };
        const up = (event: KeyboardEvent) => {
            if (!held.delete(event.code)) return;
            apply();
        };
        const release = () => {
            if (held.size === 0) return;
            held.clear();
            apply();
        };
        window.addEventListener("keydown", down);
        window.addEventListener("keyup", up);
        window.addEventListener("blur", release);
        return () => {
            release();
            window.removeEventListener("keydown", down);
            window.removeEventListener("keyup", up);
            window.removeEventListener("blur", release);
        };
    }, [game, paused]);
}
