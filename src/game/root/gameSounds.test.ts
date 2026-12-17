import { expect, it, vi } from "vitest";
import { createGame } from "./createGame";
import { connectGameSounds } from "./gameSounds";

const play = vi.hoisted(() => vi.fn());
vi.mock("@/game/core/audio/soundPlayer", () => ({
    createSoundPlayer: () => ({ play, setMuted: vi.fn(), dispose: vi.fn() }),
}));

it("uses the same rising pop for loose goods, storage deposits and cash", () => {
    const game = createGame();
    const audio = connectGameSounds(game, { muted: false });
    game.events.emit("lootPickedUp", { resource: "log", x: 0, z: 0 });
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

it.each(["fisherman_1", "salesperson_1", "lumberjack_1", "hunter_1", "miner_1"] as const)(
    "plays the same hire fanfare for %s",
    (worker) => {
        play.mockClear();
        const game = createGame();
        const audio = connectGameSounds(game, { muted: false });
        game.events.emit("workerArriving", { worker, x: 0, z: 0 });
        game.events.emit("purchaseCompleted", { purchase: worker });
        game.events.emit("workerLanded", { worker, x: 0, z: 0 });
        game.events.emit("purchaseCompleted", { purchase: "grill" });
        audio.dispose();
        expect(play.mock.calls.map(([sound]) => sound)).toEqual([
            "hireCall",
            "purchase",
            "hireLand",
            "purchase",
            "unlock",
        ]);
    },
);

it("thuds deeper for a knockout than for a blow, and pops higher for each piece of meat", () => {
    play.mockClear();
    const game = createGame();
    const audio = connectGameSounds(game, { muted: false });
    const { x, z } = game.world.player;
    game.events.emit("bearHit", { bear: 0, inventory: "player", fromX: x, fromZ: z });
    game.events.emit("bearKnockedOut", {
        bear: 0,
        inventory: "player",
        amount: 3,
        x,
        z,
        fromX: x,
        fromZ: z,
    });
    for (let index = 0; index < 3; index++) game.events.emit("meatLanded", { index, amount: 3 });
    audio.dispose();
    const calls = play.mock.calls.map(([sound, options]) => [sound, options.rate]);
    expect(calls.map(([sound]) => sound)).toEqual([
        "impact",
        "powder",
        "bonk",
        "pop",
        "pop",
        "pop",
    ]);
    const [blow, , knockout, ...pops] = calls.map(([, rate]) => rate);
    expect(knockout).toBeLessThan(blow);
    expect(pops[1]).toBeGreaterThan(pops[0]);
    expect(pops[2]).toBeGreaterThan(pops[1]);
});
