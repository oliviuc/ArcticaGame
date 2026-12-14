import { expect, it, vi } from "vitest";
import { createGame } from "./createGame";
import { connectGameSounds } from "./gameSounds";

const play = vi.hoisted(() => vi.fn());
vi.mock("@/game/core/audio/soundPlayer", () => ({
    createSoundPlayer: () => ({ play, setMuted: vi.fn(), dispose: vi.fn() }),
}));

it("uses the same rising pop for loose logs, storage deposits and cash", () => {
    const game = createGame();
    const audio = connectGameSounds(game, { muted: false });
    game.events.emit("logPickedUp", { x: 0, z: 0 });
    game.events.emit("resourceTransferred", {
        from: "player",
        to: "storage",
        resource: "log",
        amount: 1,
    });
    game.events.emit("cashCollected", { pile: "market", amount: 1, remaining: 0 });
    audio.dispose();
    expect(play.mock.calls).toEqual([["pop"], ["pop"], ["pop"]]);
});

it("gives a fisherman's arrival its own fanfare instead of the unlock chime", () => {
    play.mockClear();
    const game = createGame();
    const audio = connectGameSounds(game, { muted: false });
    game.events.emit("workerArriving", { worker: "fisherman_1", x: 0, z: 0 });
    game.events.emit("purchaseCompleted", { purchase: "fisherman_1" });
    game.events.emit("workerLanded", { worker: "fisherman_1", x: 0, z: 0 });
    game.events.emit("purchaseCompleted", { purchase: "salesperson_1" });
    audio.dispose();
    expect(play.mock.calls.map(([sound]) => sound)).toEqual([
        "hireCall",
        "purchase",
        "hireLand",
        "purchase",
        "unlock",
    ]);
});
