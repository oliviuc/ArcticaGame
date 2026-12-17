# Arctic Typhoon

![The level 2 village with the market open, lanterns along the streets and fishing docks on the pond](docs/screenshots/village.jpg)

Mobile-first 3D top-down game. Next.js + React Three Fiber (WebGL2) + Rapier + postprocessing.

```bash
npm run dev                 # http://localhost:3000
npm run dev -- -H 0.0.0.0   # test on a phone over LAN
npm run build && npm run preview   # production build, then serve it
npm run perf                # performance budgets (needs npm run dev); see docs/PERFORMANCE.md
```

The whole game plays with one finger: drag anywhere to move (or use WASD or the arrow keys). At a free dock, stand still to fish, then tap anywhere on the screen (or press **Space**) while the marker is in the green zone for double catches, then triples after three perfect pulls. Perfect pulls within 3.25 seconds of each other earn up to $5 extra each.

Tap the level badge for the village map.

Add `?perf` to the address to see the frame rate, late frames and quality tier on any device.

Project rules and architecture: see [CLAUDE.md](CLAUDE.md), [.claude/rules/](.claude/rules/) and [.claude/skills/](.claude/skills/).
