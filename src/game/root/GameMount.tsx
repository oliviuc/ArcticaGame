"use client";

import dynamic from "next/dynamic";
import { LoadingScreen } from "./LoadingOverlay";

/** The game only runs in the browser (WebGL, audio, localStorage), so it skips prerendering. */
const Game = dynamic(() => import("./Game").then((m) => m.Game), {
    ssr: false,
    loading: () => <LoadingScreen />,
});

export function GameMount() {
    return <Game />;
}
