export { Fish } from "@/game/core/ui/ResourceIcon";
import { useId } from "react";

/** Bevels are part of the glyphs, so the small HUD stays sharp at any canvas resolution. */
export function Star() {
    const id = useId();
    const shape =
        "M32 3 Q35 3 37 8 L43 20 57 22 Q65 23 60 30 L49 40 52 54 Q53 62 45 59 L32 52 18 59 Q11 62 12 54 L15 40 4 30 Q-1 24 7 22 L21 20 28 6 Q29 3 32 3Z";
    return (
        <svg viewBox="0 0 64 68" aria-hidden className="level-star">
            <defs>
                <linearGradient id={id} x2="0" y2="1">
                    <stop stopColor="#fff594" />
                    <stop offset=".45" stopColor="#ffdb28" />
                    <stop offset="1" stopColor="#ff9700" />
                </linearGradient>
            </defs>
            <path
                d={shape}
                transform="translate(0 4)"
                fill="#c85a0c"
                stroke="#102c55"
                strokeWidth="4"
            />
            <path d={shape} fill={`url(#${id})`} stroke="#ff9a0b" strokeWidth="2" />
            <path
                d="M32 7 34 30 55 26 36 37 46 54 31 42 17 54 26 37 8 26 28 30Z"
                fill="#ffad04"
                opacity=".54"
            />
            <path
                d="M9 26 23 23 31 8"
                fill="none"
                stroke="#fffaba"
                strokeWidth="4"
                strokeLinecap="round"
            />
        </svg>
    );
}

export function Bolt() {
    return (
        <svg viewBox="0 0 64 64" aria-hidden>
            <path
                d="M32 5H55L39 26H55L19 60L26 36H11Z"
                stroke="#175692"
                strokeLinejoin="round"
                strokeWidth="6"
                fill="#ff9600"
            />
            <path
                d="M32 3H55L39 24H55L19 58L26 34H11Z"
                stroke="#fff599"
                strokeWidth="2.5"
                strokeLinejoin="round"
                fill="#ffd212"
            />
            <path d="M32 5H49L21 25Z" fill="#fff494" />
        </svg>
    );
}
