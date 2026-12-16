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

export function Fish() {
    return (
        <svg viewBox="0 0 76 60" aria-hidden className="quest-fish">
            <defs>
                <linearGradient id="scales" x2="0" y2="1">
                    <stop stopColor="#ff6927" />
                    <stop offset=".55" stopColor="#ffac21" />
                    <stop offset="1" stopColor="#ffdf66" />
                </linearGradient>
            </defs>
            <g strokeLinejoin="round" strokeLinecap="round" stroke="#a83614" strokeWidth="2.5">
                <path
                    fill="#ff6920"
                    d="M25 30Q15 16 4 17Q1 24 8 33Q2 40 5 49Q17 48 26 36M28 22Q25 14 19 10Q34 4 47 16M37 46 25 53 26 43"
                />
                <path fill="url(#scales)" d="M17 32Q43 -2 68 23Q78 34 67 43Q44 59 17 32Z" />
                <path fill="#fff1bf" stroke="none" d="M23 36Q51 43 70 32Q72 42 57 46Q40 50 23 36" />
                <path fill="#ff6a22" d="M43 35Q37 33 31 38L40 43Q45 43 43 35" />
                <circle cx="57" cy="27" r="8" stroke="none" fill="#fff" />
                <circle cx="59" cy="27" r="5.7" stroke="none" fill="#112b50" />
                <circle cx="60" cy="25" r="2" fill="#fff" stroke="none" />
                <path d="M64 37Q67 39 71 35" fill="none" />
                <path
                    d="M32 23Q40 18 48 18M26 28 27 27"
                    stroke="#ffed86"
                    strokeWidth="3.6"
                    fill="none"
                />
            </g>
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
