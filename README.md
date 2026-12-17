# Arctic Typhoon

![The level 2 village with the market open, lanterns along the streets and fishing docks on the pond](docs/screenshots/village.jpg)

Mobile-first 3D top-down game. Next.js + React Three Fiber (WebGL2) + Rapier + postprocessing.

```bash
npm run dev                 # http://localhost:3000
npm run dev -- -H 0.0.0.0   # test on a phone over LAN
npm run build && npm run preview   # production build, then serve it
npm run perf                # performance budgets (needs npm run dev); see docs/PERFORMANCE.md
```

Drag anywhere or use WASD or the arrow keys to move. Press **Space** or tap **Dash** to glide forward. At a free dock, stand still to fish. Press **Space** or tap **Reel** in the green zone for double catches, then triples after three perfect pulls.

Aim for the gold band to earn an extra $4. On level 2, dash through trees, ore and wildlife to hit harder and recharge faster. Chain successful actions within 3.25 seconds to earn up to $5 extra per hit.

Tap the level badge for the village map and the current town order. Bring the goods to the notice board by the fire, then tap **Deliver** or press **E**. Every third order starts a 14-second Aurora Rush and pays an extra $60.

Add `?perf` to the address to see the frame rate, late frames and quality tier on any device.

Project rules and architecture: see [CLAUDE.md](CLAUDE.md), [.claude/rules/](.claude/rules/) and [.claude/skills/](.claude/skills/).
