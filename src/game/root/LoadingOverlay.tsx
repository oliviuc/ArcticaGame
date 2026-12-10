"use client";

import { useProgress } from "@react-three/drei";

/** Shown while the game code downloads (as the dynamic import fallback) and while models load. */
export function LoadingScreen({ progress }: { progress?: number }) {
    return (
        <div className="loading-screen" data-testid="loading">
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
