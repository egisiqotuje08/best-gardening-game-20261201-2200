# SEASONFALL GARDEN

[![make.fun · best-gardening-game-20261201-2200](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![rank](https://make.fun/badge/best-gardening-game-20261201-2200/egisiqotuje08/best-gardening-game-20261201-2200/rank.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![reward](https://make.fun/badge/best-gardening-game-20261201-2200/egisiqotuje08/best-gardening-game-20261201-2200/reward.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)

A complete gardening game for the desktop browser: one year, four seasons,
eighteen raised beds under a fenced sky, with a gardener standing in the
rows, tool in hand. Plant Ruby Radish, Lantern Tomato, Moon Melon and
Harvest Pumpkin — each pays off on its own schedule and sells for double
in its star season. Rotate crop families and the soil grows RICH, half
again as fast; repeat a family and the bed tires. Water and rain soak the
soil and carry to tomorrow, and a crop kept properly wet ripens PRIME,
worth half again more. Coins buy lasting upgrades in the garden shop —
compost that lifts a bed's soil, a Big Can that holds nine pours, and a
beehive whose bees pollinate nearby flowers so they ripen prime sooner —
while the two top-right beds stand under a glasshouse that ignores the
winter slowdown. The bed inspector spells out growth, moisture,
soil and prime progress for the bed under your cursor, the garden log
narrates the day, every night closes with a clean day-end summary —
coins earned, crops harvested, orders delivered, and tomorrow's weather
and star crops — and a goal bar tracks the year's earnings toward grade
S. Fill the daily market orders — a main order and a smaller second
order for a different crop — sell the basket when the price is right,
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

Spring, Summer, Autumn and Winter run seven days each, and the garden
changes with them — blossom flecks, summer sun-glow, fallen autumn leaves,
snow resting on the winter beds. Radish ripens in 2 days and doubles in
Spring; tomato (4 days) and melon (5 days) double in Summer; pumpkin
(6 days) doubles in Autumn. The watering can holds six pours and refills
free; the shop's Big Can (40 coins) raises it to nine for the year.
Weather — sun, cloud, rain, drought, frost — lands on the soil each
night, and the forecast for tomorrow and the day after is always on
screen, so every watering decision is a small wager on the nights ahead.

Two systems reward planning. Soil rotation: radish is a ROOT, tomato a
FRUIT, melon and pumpkin VINEs — plant a different family than the bed
last fed and the soil turns RICH (+50% growth, dark and gold-flecked);
repeat the family and it turns TIRED (half speed, pale and cracked). Prime harvests: a crop that
spends nearly every night in soil at moisture 2 or more ripens PRIME and
sells for x1.5, gold-tagged on the bed and counted in the basket.

The garden shop turns earnings into depth. Compost (25 coins) lifts the
selected bed one soil level — tired to fresh, fresh to rich, or a rich
next planting on an empty bed. The Beehive (60) sends bees to flowering
crops within one cell of the hive; a pollinated crop needs one fewer wet
night to ripen prime. And the glasshouse over the two top-right beds
keeps summer crops at full pace through winter, when open beds grow at
half speed.

## Structure

- `game/src/config.js` — crops, families, seasons, weather, geometry, palette
- `game/src/random.js` — seeded generator for weather and orders
- `game/src/soil.js` — crop families, rotation, compost, prime quality and pollination
- `game/src/garden.js` — beds, moisture, growth, glasshouse pace, the night
- `game/src/economy.js` — prices, prime prices, seed and garden-shop buying, basket, market orders, grades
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
deep for prime, planting ahead of each star season, and buying the Big
Can and Beehive when the purse allows — earns 3443–4086 in a year across
seeds 1–5 (101 crops harvested, 75 of them prime, on seed 1), so the S
grade is a fair target for a careful player who waters against the
forecast instead of by habit.
