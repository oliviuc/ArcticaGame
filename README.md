# Arctic Typhoon

![Rush hour on the waterfront, with fishing crews on the shared boardwalk and two market stalls selling their catch](docs/screenshots/waterfront.jpg)

Mobile-first 3D top-down game. Next.js + React Three Fiber (WebGL2) + Rapier + postprocessing.

```bash
npm run dev                 # http://localhost:3000
npm run dev -- -H 0.0.0.0   # test on a phone over LAN
npm run build && npm run preview   # production build, then serve it
npm run perf                # performance budgets (needs npm run dev); see docs/PERFORMANCE.md
```

The whole game plays with one finger: drag anywhere to move (or use WASD or the arrow keys). At a free dock, stand still to fish, then tap anywhere on the screen (or press **Space**) while the marker is in the green zone for double catches, then triples after three perfect pulls. Perfect pulls within 3.25 seconds of each other earn up to $5 extra each.

Hire a fisherman to unlock **Sky routes**. Tap the balloon to compare offers. A quick delivery takes one good. A larger order pays more for reaching into new industries. Pick a destination for faster walks, extra catches and products, or higher market prices. Visit all six ports to put a lighthouse on the lake.

Tap the level badge for a village map. Tap **Show way** to pin a project and follow the golden arrows. At the grill or cannery, stand in front of a running machine and tap in the green zone for an extra steak or tin. The crew keeps working while you explore.

With a cannery and a completed tour, open **Polar Cup** in the route book. Plan the three goals before entering. Every finish pays. Beat a minute to turn the balloon blue and gold.

| Grill                                                   | Cannery                                                | Sky routes                                                    | Polar Cup                                              |
| ------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------- | ------------------------------------------------------ |
| ![Flip timing at the grill](docs/screenshots/grill.jpg) | ![A freshly pressed tin](docs/screenshots/cannery.jpg) | ![Compare cargo and rewards](docs/screenshots/sky-routes.jpg) | ![A three-goal course](docs/screenshots/polar-cup.jpg) |

Add `?perf` to the address to see the frame rate, late frames and quality tier on any device.

Project rules and architecture: see [CLAUDE.md](CLAUDE.md), [.claude/rules/](.claude/rules/) and [.claude/skills/](.claude/skills/).
