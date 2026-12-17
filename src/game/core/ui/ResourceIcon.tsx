import { useId } from "react";
import type { ResourceId } from "@/game/content/resources";

export function Fish() {
    const scales = useId();
    return (
        <svg viewBox="0 0 76 60" aria-hidden className="quest-fish">
            <defs>
                <linearGradient id={scales} x2="0" y2="1">
                    <stop stopColor="#164459" />
                    <stop offset=".38" stopColor="#63b1b0" />
                    <stop offset=".65" stopColor="#f8905b" />
                    <stop offset="1" stopColor="#ffe8ab" />
                </linearGradient>
            </defs>
            <g strokeLinejoin="round" strokeLinecap="round" stroke="#193e4c" strokeWidth="2.4">
                <path
                    fill="#c16c45"
                    d="M26 30Q14 24 3 15L8 31L3 47L25 35M30 22L25 8L45 17M30 41L23 50L39 44"
                />
                <path fill={`url(#${scales})`} d="M17 29Q45 3 72 28L73 33Q52 54 17 34Z" />
                <path fill="#ffe7bd" stroke="none" d="M22 34Q48 44 71 32Q49 52 22 34" />
                <path fill="#df6b3a" d="M51 34L37 41L41 34Z" strokeWidth="1.4" />
                <path d="M55 21Q49 31 56 37M65 33L72 31" fill="none" strokeWidth="1.6" />
                <circle cx="61" cy="27" r="3.8" fill="#142e3b" stroke="#ffe09a" strokeWidth="1.7" />
                <path
                    d="M30 26h.1M39 22h.1M36 29h.1M45 27h.1M47 21h.1"
                    stroke="#fff1cb"
                    strokeWidth="2.8"
                />
            </g>
        </svg>
    );
}

/** Silhouettes and colours match the goods carried over the player's head. */
export function ResourceIcon({ resource }: { resource: ResourceId }) {
    return (
        <span className="resource-icon" aria-hidden>
            {resource === "fish" ? (
                <Fish />
            ) : (
                <svg
                    viewBox="0 0 64 64"
                    fill="none"
                    strokeWidth="3.2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                >
                    {resource === "log" && (
                        <g stroke="#793628" transform="rotate(-32 32 32)">
                            <path fill="#c76228" d="M16 12H49A12 20 0 0 1 49 52H16Z" />
                            <path fill="#934021" stroke="none" d="M16 41L60 38Q58 50 49 50H16Z" />
                            <path d="M23 19H52M36 26H46" stroke="#ffa637" strokeWidth="5" />
                            <ellipse fill="#ffe3a0" cx="16" cy="32" rx="13" ry="20" />
                            <ellipse stroke="#de7b34" cx="16" cy="32" rx="7" ry="13" />
                            <path d="M15 29V35M22 19L26 15" />
                        </g>
                    )}
                    {resource === "metal" && (
                        <g stroke="#393878">
                            <path fill="#7654f7" d="M5 28L12 17L26 28L34 53L16 51Z" />
                            <path fill="#17d7fe" d="M19 42L23 13L39 3L50 20L40 51L29 56Z" />
                            <path stroke="none" fill="#4283fd" d="M39 6L48 20L39 50L29 55L36 22Z" />
                            <path stroke="#defeff" strokeWidth="4" d="M31 14L27 17L25 33" />
                            <path fill="#ffd42b" d="M32 55L42 34L57 29L60 45L48 58Z" />
                            <path stroke="#fffabc" d="M44 41L53 36" />
                        </g>
                    )}
                    {resource === "meat" && (
                        <g stroke="#a22e29">
                            <path
                                fill="#fff7d8"
                                d="M27 44L17 54C16 66 2 60 6 52C-1 45 6 37 12 42L21 32Z"
                            />
                            <path
                                fill="#f84642"
                                d="M14 34Q30 1 49 8C68 15 61 46 32 50Q14 53 14 34Z"
                            />
                            <path stroke="#ffab81" strokeWidth="6" d="M26 28Q35 13 45 16" />
                            <path stroke="#c42632" strokeWidth="7" d="M31 43Q45 41 52 31" />
                        </g>
                    )}
                    {resource === "steak" && (
                        <g stroke="#712840">
                            <path
                                fill="#ffdd9a"
                                d="M4 40Q4 30 22 22Q35 1 52 13C69 26 55 55 28 56Q4 58 4 40Z"
                            />
                            <path
                                fill="#e97237"
                                d="M10 40Q12 34 26 26Q40 7 51 20C61 33 43 49 29 49Q9 51 10 40Z"
                            />
                            <path d="M22 35L30 43M30 27L41 39M40 21L49 30" strokeWidth="5" />
                        </g>
                    )}
                    {resource === "can" && (
                        <g stroke="#2c467f">
                            <path fill="#30cafa" d="M10 15H54V50C48 62 16 62 10 50Z" />
                            <ellipse cx="32" cy="15" rx="23" ry="9" fill="#ecfdff" />
                            <path
                                fill="#ff9920"
                                strokeWidth="2"
                                d="M16 32L24 35Q37 23 49 37Q39 51 24 40L16 44Z"
                            />
                            <path d="M15 49Q30 57 49 49M27 15H36" stroke="#c6faff" />
                        </g>
                    )}
                </svg>
            )}
        </span>
    );
}
