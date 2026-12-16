import { useId } from "react";
import type { ResourceId } from "@/game/content/resources";

export function Fish() {
    const scales = useId();
    return (
        <svg viewBox="0 0 76 60" aria-hidden className="quest-fish">
            <defs>
                <linearGradient id={scales} x2="0" y2="1">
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
                <path fill={`url(#${scales})`} d="M17 32Q43 -2 68 23Q78 34 67 43Q44 59 17 32Z" />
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
