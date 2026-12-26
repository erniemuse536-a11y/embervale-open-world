# embervale-open-world

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/erniemuse536-a11y/embervale-open-world/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/erniemuse536-a11y/embervale-open-world/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**Embervale — The Twelve Sunshards** is a complete open world adventure that runs in a desktop browser with no build step, no libraries, no assets and no network requests. Long ago the sun broke over the vale and its twelve shards scattered from Frostspire Peak to the Ember Lighthouse. You are the orange-haired explorer who brings the light home.

The world is a 2600×2600 vale with five biomes (snowfields, pine forest, meadow, desert and open water), a river with a plank bridge, Lake Miren, dirt roads, and three villages — Emberbrook, Pinehollow and Dunemarket — whose chimneys smoke and whose windows light up at night. Eight landmarks wait to be discovered, from the turning Old Windmill and the Whisperwood Heart to the Sunken Ruins and Crystal Hollow; each discovery raises a banner. Villagers wander their villages, sheep graze, deer flee, butterflies drift by day and fireflies glow by night, while cloud shadows slide over the grass and a full day/night cycle turns every four minutes.

## How to play

- **WASD / arrow keys** — move (touch: drag to move)
- **Shift** — sprint on foot, gallop on horseback (watch your stamina)
- **Click or J** — swing your sword at the slimes; they drop coins and sometimes hearts
- **E** — mount or dismount Cinder, your ember-maned horse
- **Mouse wheel** — zoom · **P / Esc** — pause · **M** — mute

Follow the golden compass at the top of the screen to the nearest sunshard, or navigate by the minimap. Collect all twelve shards to win; lose all six hearts to the slimes and you wake at the Emberbrook well. Every sprite is drawn with canvas paths and every sound is synthesized with WebAudio — the whole game is `game/index.html` plus one JavaScript module.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Any static file server works too: serve the `game/` folder and open `index.html`. The entry program `main.ts` (Node 22) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>
