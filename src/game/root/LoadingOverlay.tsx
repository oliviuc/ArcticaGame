"use client";

import { useProgress } from "@react-three/drei";

interface LoadingScreenProps {
    readonly progress?: number;
    /** Fade the screen in over the game (restart) and call this once it fully covers it. */
    readonly onCovered?: () => void;
}

/** Shown while the game code downloads (as the dynamic import fallback) and while models load. */
export function LoadingScreen({ progress, onCovered }: LoadingScreenProps) {
    return (
        <div
            className={`loading-screen${onCovered ? " is-covering" : ""}`}
            data-testid="loading"
            onAnimationEnd={(event) => {
                if (event.target === event.currentTarget) onCovered?.();
            }}
        >
            <div className="loading-screen__title">Arctic Typhoon</div>
            <div className="loading-screen__bar">
                <div
                    className="loading-screen__fill"
                    style={{ width: `${Math.round((progress ?? 0) * 100)}%` }}
                />
            </div>
        </div>
    );
}

/** Covers the canvas until the models in the scene have loaded. */
export function LoadingOverlay() {
    const { active, progress } = useProgress();
    if (!active && progress >= 100) return null;
    return <LoadingScreen progress={progress / 100} />;
}
