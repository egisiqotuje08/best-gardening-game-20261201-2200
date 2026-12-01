# SEASONFALL GARDEN

[![make.fun · best-gardening-game-20261201-2200](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![rank](https://make.fun/badge/best-gardening-game-20261201-2200/egisiqotuje08/best-gardening-game-20261201-2200/rank.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![reward](https://make.fun/badge/best-gardening-game-20261201-2200/egisiqotuje08/best-gardening-game-20261201-2200/reward.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)

A complete gardening game for the desktop browser: one year, four seasons,
eighteen beds. Plant radish, tomato, melon and pumpkin — each pays off on its
own schedule and sells for double in its star season. Water and rain soak the
soil and carry to tomorrow; a dry bed stalls, frost pins sprouts, drought
bites. Fill the daily market order, sell the basket when the price is right,
and finish the year rich.

## Play

Open `game/index.html` in a desktop browser, or serve the folder:

```
node serve.ts --port 8902
```

Then visit http://localhost:8902.

- Mouse: click a bed to apply the current tool; click panels and toolbar buttons.
- Keys 1–4 select seed, 5 water, 6 harvest, 7 clear, E ends the day,
  S sells the basket, D delivers the order, F refills the can, R restarts.

## The year

Spring, Summer, Autumn and Winter run seven days each. Radish ripens in 2
days and doubles in Spring; tomato (4 days) and melon (5 days) double in
Summer; pumpkin (6 days) doubles in Autumn. The watering can holds six
pours and refills free. Weather — sun, cloud, rain, drought, frost — lands
on the soil each night, and tomorrow's forecast is always on screen, so
every watering decision is a small wager on the night ahead.

## Structure

- `game/src/config.js` — crops, seasons, weather, geometry, palette
- `game/src/random.js` — seeded generator for weather and orders
- `game/src/garden.js` — beds, moisture, growth, the night
- `game/src/economy.js` — prices, seed buying, basket, market order, grades
- `game/src/input.js` — mouse and keyboard become garden actions
- `game/src/fx.js` — droplets, sparkles, floating labels
- `game/src/render.js` — calendar, beds, plants, panels, toolbar, can in hand
- `game/src/audio.js` — procedural WebAudio, no sound files
- `game/src/shots.js` — a scripted gardener that plays the real rules
- `game/src/main.js` — boot, loop, screenshot scenes

## Hand-in

`node main.ts` (with `MAKEFUN_OUTPUT_DIR=out` outside the grader) copies
`game/` and `screenshots/` to the output and writes `dossier.json`.

Grades at year end: S at 1600 coins earned, A at 1100, B at 650, C at 300.
A scripted gardener playing the same rules earns over 3700 in a year, so the
S grade is a fair target for a careful player who waters against the
forecast and plants ahead of each star season.
