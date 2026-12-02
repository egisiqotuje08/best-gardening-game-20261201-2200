# SEASONFALL GARDEN

[![make.fun · best-gardening-game-20261201-2200](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![rank](https://make.fun/badge/best-gardening-game-20261201-2200/egisiqotuje08/best-gardening-game-20261201-2200/rank.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![reward](https://make.fun/badge/best-gardening-game-20261201-2200/egisiqotuje08/best-gardening-game-20261201-2200/reward.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)

A complete gardening game for the desktop browser: one year, four seasons,
twelve spacious raised beds under a fenced sky, with a gardener standing
in the yard, tool in hand. Plant nine crops — Ruby Radish, Climbing Pea
and White Garlic for spring; Lantern Tomato, Moon Melon and Sun Disc
Sunflower for summer; Harvest Pumpkin, Golden Maize and Frost Kale for
autumn — each pays off on its own schedule and sells for double in its
star season. Every crop reads from its silhouette at every stage, seed
to ripe: radish rosettes, tomato trellises, melon vines, pumpkin sprawl,
pea teepees, maize stalks, sunflower discs, kale frills and garlic
blades. Rotate crop families and the soil grows RICH, half again as
fast; repeat a family and the bed tires. Water and rain soak the soil
and carry to tomorrow, and a crop kept properly wet ripens PRIME, worth
half again more. The bed inspector reads growth, moisture, soil and
prime progress in one line, the garden log narrates the day, and a goal
bar tracks the year's earnings toward grade S. Fill the daily market
orders — a main order and a smaller second order for a different crop —
sell the basket when the price is right, and finish the year rich.

## Play

Open `game/index.html` in a desktop browser, or serve the folder:

```
node serve.ts --port 8902
```

Then visit http://localhost:8902.

- Mouse: click a bed to apply the current tool; click panels and toolbar buttons.
- Keys 1–9 select seed, W water, H harvest, X clear, E ends the day,
  S sells the basket, D delivers the order, F refills the can, R restarts.

## The year

Spring, Summer, Autumn and Winter run seven days each, and the garden
changes with them — blossom flecks, summer sun-glow, fallen autumn
leaves, snow resting on the winter beds. Radish ripens in 2 days; pea
and kale in 3; tomato, sunflower and garlic in 4; melon and maize in 5;
pumpkin in 6. Each crop doubles in its star season — three crops star
in each of Spring, Summer and Autumn — while radish grows at full pace
through winter and hardy kale and garlic at three-quarter pace. The
watering can holds six pours and refills free. Weather — sun, cloud,
rain, drought, frost — lands on the soil each night, and tomorrow's
forecast is always on screen, so every watering decision is a small
wager on the night ahead.

Two systems reward planning. Soil rotation: radish and garlic are
ROOTs, tomato, maize and sunflower FRUITs, melon, pumpkin and pea
VINEs, kale a LEAF — plant a different family than the bed last fed
and the soil turns RICH (+50% growth, read from the soil's deep tint);
repeat the family and it turns TIRED (half speed, pale and cracked).
Prime harvests: a crop that spends nearly every night in soil at
moisture 2 or more ripens PRIME and sells for x1.5, gold-tagged on the
bed frame and counted in the basket.

## Structure

- `game/src/config.js` — nine crops, families, seasons, weather, geometry, palette
- `game/src/random.js` — seeded generator for weather and orders
- `game/src/soil.js` — crop families, rotation, prime quality
- `game/src/garden.js` — beds, moisture, growth, the night
- `game/src/economy.js` — prices, prime prices, seed buying, basket, market orders, grades
- `game/src/input.js` — mouse and keyboard become garden actions
- `game/src/fx.js` — pour arcs, splash rings, sparkles, floating labels
- `game/src/render.js` — calendar, beds, plants, panels, toolbar, can in hand
- `game/src/audio.js` — procedural WebAudio, no sound files
- `game/src/shots.js` — a scripted gardener that plays the real rules
- `game/src/main.js` — boot, loop, screenshot scenes

## Hand-in

`node main.ts` (with `MAKEFUN_OUTPUT_DIR=out` outside the grader) copies
`game/` and `screenshots/` to the output and writes `dossier.json`.

Grades at year end: S at 1600 coins earned, A at 1100, B at 650, C at 300.
A scripted gardener playing the same rules — rotating families, watering
deep for prime, planting ahead of each star season — earns 3269–3863 in
a year across seeds 1–5, so the S grade is a fair target for a careful
player who waters against the forecast instead of by habit.
