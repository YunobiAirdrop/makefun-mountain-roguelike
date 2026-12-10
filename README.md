# makefun-mountain-roguelike

[![make.fun bounty](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/YunobiAirdrop/makefun-mountain-roguelike/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/YunobiAirdrop/makefun-mountain-roguelike/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

Entry for the make.fun bounty
[When the Mountain Calls: The ASCII Roguelike](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890).

An original browser ASCII roguelike: one `@` crosses a seeded mountain pass
of nine connected regions on keyboard turns. Each seed sets one quest —
recover the relic, break the curse, or drive out the beast — with a true
clue on the trailhead cairn. Gear found in the pass gates the danger
(crampons for the icefall, rope for the deep ford, lantern for the dark
shrine), and once the quest is settled the pass changes behind you:
landslide, flood and storm wolves on the way home. Death ends the run and
reports its outcome.

Ordinary encounters are the heart: every enemy telegraphs its next move
(lunge down a straight line, bite, or stalk), and the player answers with
position (step off the line and it whiffs, EXPOSED), terrain (shove it off
the cliff edge or into an oil slick, brace at a choke), gear (oil flask,
rope snare, salt) or a ration-paid retreat.

## Run

```sh
node serve.ts          # then open http://localhost:8080
# hand in: copies game/ + screenshots/ to /output, writes dossier.json
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Source split by job: `game/src/rng.js` (seeded random), `world.js`
(pass generation + changed return), `combat.js` (telegraphed encounters),
`render.js` (ASCII map + panel), `main.js` (state and keyboard turns),
`shots.js` (screenshot scenes). Original ASCII art and code; no external
assets, no libraries.

## License

MIT — see [LICENSE](LICENSE).
