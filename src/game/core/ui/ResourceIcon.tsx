import { RESOURCE_ART } from "./resourceArt";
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
                    {RESOURCE_ART[resource].map(([d, fill, stroke, width]) => (
                        <path key={d} d={d} fill={fill} stroke={stroke} strokeWidth={width} />
                    ))}
                </svg>
            )}
        </span>
    );
}
