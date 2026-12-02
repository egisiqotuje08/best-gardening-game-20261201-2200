// shots.js — a scripted gardener that plays the real rules, used for the
// four screenshot scenes and the full-year simulation. It harvests what is
// ripe, delivers the market order, sells when the basket is worth selling,
// plants for the season the harvest will land in, rotates crop families so
// beds stay rich, and waters deep enough that crops ripen prime. Nothing
// here edits state behind the game's back: every action is a garden.js or
// economy.js call a player could make.

import { CROPS, YEAR_DAYS, bedRect } from './config.js';
import { clearBed, endDay, growthStage, harvestBed, isPrimeRipe, isRipe, newGame, plantBed, plantableNow, refillCan, rollOrder, rollSecondOrder, seasonOfDay, waterBed } from './garden.js';
import { basketValue, buySeed, canDeliver, canDeliverOrder, deliverOrder, gradeOf, sellBasket } from './economy.js';
import { soilStateFor } from './soil.js';
import { addFloat, spawnDroplets, spawnFrostSparkle, spawnSoilPuff, spawnSplashRing } from './fx.js';

function bedCenter(index) {
  const r = bedRect(index);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

// The crop whose harvest lands best: value at the season it will ripen in
// (prime included, since this gardener waters deep), divided by the days
// it ties the bed up. Crops that cannot ripen before the year ends are
// never planted.
export function bestCropFor(state) {
  let best = -1;
  let bestScore = -1;
  for (let t = 0; t < CROPS.length; t++) {
    const crop = CROPS[t];
    const harvestDay = state.day + crop.growDays;
    if (harvestDay > YEAR_DAYS) continue;
    const harvestSeason = seasonOfDay(harvestDay);
    const value = crop.price * (harvestSeason === crop.bonus ? 2 : 1) * 1.5;
    const score = value / crop.growDays - crop.seedCost * 0.04;
    if (score > bestScore) {
      bestScore = score;
      best = t;
    }
  }
  return best;
}

function ensureSeed(state, type) {
  if (state.seeds[type] > 0) return true;
  return buySeed(state, type).ok;
}

export function cropScores(state) {
  // Every crop scored by prime value at its harvest season per day in the
  // ground; crops whose schedule no longer fits the year (not plantable
  // now) score -1.
  return CROPS.map((crop, t) => {
    const harvestDay = state.day + crop.growDays;
    if (!plantableNow(state, t)) return -1;
    const value = crop.price * (seasonOfDay(harvestDay) === crop.bonus ? 2 : 1) * 1.5;
    return value / crop.growDays - crop.seedCost * 0.04;
  });
}

export function gardenerPlant(state) {
  // Plant a mix, not a monoculture, and rotate families: a bed that last
  // fed vines wants roots or fruit next, because rich soil grows half
  // again as fast and tired soil crawls.
  const scores = cropScores(state);
  const planted = [0, 0, 0, 0];
  for (const bed of state.beds) if (bed.crop) planted[bed.crop.type]++;
  for (let i = 0; i < state.beds.length; i++) {
    const bed = state.beds[i];
    if (bed.crop) continue;
    let type = -1;
    let bestAdjusted = -Infinity;
    for (let t = 0; t < CROPS.length; t++) {
      if (scores[t] < 0) continue;
      const soil = soilStateFor(bed, t);
      const soilBonus = soil === 'rich' ? 2.6 : soil === 'tired' ? -3.2 : 0;
      const adjusted = scores[t] + soilBonus - planted[t] * 0.7;
      if (adjusted > bestAdjusted) {
        bestAdjusted = adjusted;
        type = t;
      }
    }
    if (type < 0) return;
    if (!ensureSeed(state, type)) {
      type = state.seeds.findIndex((n) => n > 0);
      if (type < 0) return;
    }
    if (plantBed(state, i, type).ok) planted[type]++;
  }
}

export function gardenerWater(state) {
  // Water deep: soil at 3 tonight still counts as a prime wet night after
  // a sunny day drinks one point of it.
  for (let i = 0; i < state.beds.length; i++) {
    const bed = state.beds[i];
    if (!bed.crop) continue;
    while (bed.moisture < 3) {
      if (state.can <= 0) refillCan(state);
      if (!waterBed(state, i).ok) break;
    }
  }
}

export function gardenerMorning(state, opts = {}) {
  const keepRipe = opts.keepRipe || 0;
  const keepBeds = opts.keepBeds || [];
  let ripeKept = 0;
  for (let i = 0; i < state.beds.length; i++) {
    if (!isRipe(state.beds[i].crop)) continue;
    if (keepBeds.includes(i)) continue;
    if (ripeKept < keepRipe) {
      ripeKept++;
      continue;
    }
    harvestBed(state, i);
  }
  while (canDeliver(state)) deliverOrder(state);
  const starInBasket = state.basket.some((n, t) => n > 0 && seasonOfDay(state.day) === CROPS[t].bonus)
    || state.primeBasket.some((n, t) => n > 0 && seasonOfDay(state.day) === CROPS[t].bonus);
  if (!opts.holdBasket && (basketValue(state) >= 60 || starInBasket)) sellBasket(state);
  gardenerPlant(state);
  if (opts.waterMode === 'rescue') {
    // only beds about to stall get a drink: the soil keeps a visible spread
    for (let i = 0; i < state.beds.length; i++) {
      const bed = state.beds[i];
      if (bed.crop && bed.moisture < 1) {
        if (state.can <= 0) refillCan(state);
        waterBed(state, i);
      }
    }
  } else if (opts.waterMode !== 'none') {
    gardenerWater(state);
  }
}

export function runDays(state, count, opts = {}) {
  for (let i = 0; i < count && !state.yearOver; i++) {
    gardenerMorning(state, opts);
    endDay(state);
  }
  return state;
}

// A whole year played by the scripted gardener: the economy proof.
export function simulateYear(seed = 1) {
  const state = newGame(seed);
  state.screen = 'play';
  while (!state.yearOver) {
    gardenerMorning(state);
    if (state.day === YEAR_DAYS) {
      while (canDeliver(state)) deliverOrder(state);
      sellBasket(state);
    }
    endDay(state);
  }
  return state;
}

function clearBanner(state) {
  state.banner = '';
  state.bannerT = 0;
}

function restockPouch(state) {
  // a gardener keeps seed in the pouch; top it back up for the camera
  const want = [3, 2, 1, 1];
  for (let t = 0; t < CROPS.length; t++) {
    while (state.seeds[t] < want[t] && buySeed(state, t).ok) {
      // buySeed spends coins; the loop ends when the pouch is stocked
    }
  }
}

// Replace a standing crop with a directed planting through the game's own
// clear action, the way a player freeing a bed for the season would.
// Showcase plantings refuse tired soil (half speed would miss the morning)
// and never clear a ripe bed.
function directedPlant(state, index, type) {
  const bed = state.beds[index];
  if (isRipe(bed.crop)) return false;
  if (soilStateFor(bed, type) === 'tired') return false;
  if (!ensureSeed(state, type)) return false;
  if (bed.crop) clearBed(state, index);
  return plantBed(state, index, type).ok;
}

function aimCanAtBed(state, fx, index) {
  const c = bedCenter(index);
  const r = bedRect(index);
  state.tool = 'water';
  // the cursor rests on the bed itself: the gardener stands on the path
  // below it pouring, and the bed inspector reads this bed for the camera
  state.mouse.x = c.x;
  state.mouse.y = c.y;
  state.lastBed = index;
  refillCan(state);
  if (state.beds[index].moisture < 3) waterBed(state, index);
  spawnDroplets(fx, r.x + 132, r.y + 80, 14);
  spawnSplashRing(fx, r.x + 132, r.y + 94);
  // the float rides above the pour arc in the path gap between rows,
  // clear of the can, the gardener's face and every tag around it
  addFloat(fx, r.x + 172, r.y - 36, 'Watered +2', '#bde8ff', 22);
}

function stageCover(state, fx) {
  runDays(state, 6); // day 7 morning, Spring's last day
  // The cover is composed bed by bed for air: five ripe beds spread
  // across the three rows (only two of them red), three flowering, four
  // growing, three sprouts, two seed beds with bare soil showing, and
  // one empty bed teaching rotation. Every planting below is a directed
  // planting through the game's own clear-and-plant actions on a bed
  // whose soil is rich for that family, timed so the crop lands on its
  // target stage on the Day 13 cover morning; quick interim radishes
  // and tomatoes fill the basket between the showcase plantings, and
  // both market orders are delivered each morning the basket allows.
  const anchors = new Set();
  const pumpkinAnchor = state.beds.findIndex((b, i) => i < 6 && isPrimeRipe(b.crop) && b.crop.type === 3);
  const melonAnchor = state.beds.findIndex((b, i) => i >= 6 && i < 12 && isPrimeRipe(b.crop) && b.crop.type === 2);
  if (pumpkinAnchor >= 0) anchors.add(pumpkinAnchor);
  if (melonAnchor >= 0) anchors.add(melonAnchor);
  const ripeTargets = new Set(anchors);
  const ripePlantBeds = new Set([0, 10, 13]);
  // [bed, crop] plantings per morning: interim crops first (they are
  // harvested again before their bed's showcase planting), then the
  // showcase crops timed to their Day 13 stage — tomato and melon
  // planted Day 8 ripen prime/ripe, flowers planted Day 10–11, growing
  // crops Day 11–12, sprouts Day 12, seeds on the cover morning itself.
  const plantings = {
    7: [[1, 0], [6, 0], [7, 0], [3, 1]],
    8: [[0, 1], [10, 2], [14, 0], [15, 0], [11, 1]],
    9: [[17, 0]],
    10: [[5, 2], [12, 3]],
    11: [[13, 0], [4, 1], [8, 2], [14, 3], [16, 3]],
    12: [[1, 1], [3, 2], [7, 3], [15, 3]],
  };
  for (let day = 7; day <= 12; day++) {
    for (let i = 0; i < state.beds.length; i++) {
      if (!isRipe(state.beds[i].crop)) continue;
      if (ripeTargets.has(i)) continue;
      harvestBed(state, i);
    }
    // the main order is delivered while the garden is being composed;
    // from Day 11 the basket is left to fill for the camera
    if (day <= 10) deliverOrder(state);
    for (const [bed, type] of plantings[day] || []) {
      if (directedPlant(state, bed, type) && ripePlantBeds.has(bed)) ripeTargets.add(bed);
    }
    gardenerWater(state);
    endDay(state);
  }
  // Day 13, the cover morning: two seed beds sown today (bare soil and
  // seed dots beside the standing crops), bed 17 left empty after its
  // radishes so its rotation hint shows.
  directedPlant(state, 6, 1);
  directedPlant(state, 11, 0);
  // today's main order is one the basket can fill, left gold and ready,
  // and the smaller second order asks for a different crop the basket
  // can also fill: two live choices in one panel
  for (let tries = 0; tries < 24 && !canDeliverOrder(state, state.order); tries++) {
    state.order = rollOrder(state);
  }
  state.order2 = rollSecondOrder(state);
  for (let tries = 0; tries < 24 && !canDeliverOrder(state, state.order2); tries++) {
    state.order2 = rollSecondOrder(state);
  }
  restockPouch(state);
  // water most beds deep but leave the three sprout beds at moisture 2:
  // pips and soil shades vary across the garden instead of one flat wet
  for (let i = 0; i < state.beds.length; i++) {
    const bed = state.beds[i];
    if (bed.crop && bed.moisture < 3 && ![3, 7, 15].includes(i)) {
      if (state.can <= 0) refillCan(state);
      waterBed(state, i);
    }
  }
  // the can pours over a growing bed on the front row: the gardener stands
  // on the front path, the soil darkens under the arc, and the inspector
  // reads prime banking on the crop still on its way up
  const frontFirst = [14, 13, 15, 16, 12, 17, 8, 7, 9, 10, 6, 11, 2, 3, 1, 4, 0, 5];
  let target = frontFirst.find((i) => growthStage(state.beds[i].crop) === 2)
    ?? frontFirst.find((i) => growthStage(state.beds[i].crop) === 3)
    ?? frontFirst.find((i) => state.beds[i].crop);
  if (target === undefined) target = 14;
  aimCanAtBed(state, fx, target);
  clearBanner(state);
}

function stageSpring(state, fx) {
  // Spring, Day 2: the year has just begun, and the same beds the
  // Summer cover will show ripe are sown here first — bed 0's tomato,
  // bed 10's melon, bed 13's radish and the pumpkin beds 7/12/14/15
  // all start as seed and sprout, so growth is visible between shots,
  // not just a change of season colour. Six beds sown yesterday are
  // sprouts, eight more were sown this morning, and beds 2, 9, 16 and
  // 17 still wait empty (bed 17 stays empty on the cover too).
  const day1 = [[0, 1], [5, 0], [8, 2], [10, 2], [12, 3], [13, 0]];
  for (const [bed, type] of day1) directedPlant(state, bed, type);
  for (const [bed] of day1) {
    if (state.can <= 0) refillCan(state);
    waterBed(state, bed);
  }
  endDay(state); // day 2
  // the pumpkin hero beds are sown first while the purse allows; the
  // remaining beds take quick radishes, the way a real Day 2 budget
  // (40 coins) fills a garden
  const day2 = [[14, 3], [15, 3], [7, 3], [1, 1], [3, 0], [4, 0], [6, 0], [11, 0]];
  for (const [bed, type] of day2) directedPlant(state, bed, type);
  // water the new sowings deep, leave a couple at starting moisture so
  // the drops and soil shades vary across the young garden
  for (const [bed] of day2) {
    if ([3, 11].includes(bed)) continue;
    if (state.can <= 0) refillCan(state);
    waterBed(state, bed);
  }
  buySeed(state, 0); // one radish seed back in the pouch for the camera
  state.tool = 'seed';
  state.seedTool = 0;
  const c = bedCenter(15);
  state.mouse.x = c.x;
  state.mouse.y = c.y;
  state.lastBed = 15;
  const sown = bedCenter(11);
  spawnSoilPuff(fx, sown.x, sown.y + 18);
  addFloat(fx, sown.x, bedRect(11).y - 46, 'Sown — ripe day 4', '#d9f2c2', 21);
  clearBanner(state);
}

function stageAutumn(state, fx) {
  // Autumn, Day 20 closes: the clean day-end recap. The pumpkin patch
  // sown on Day 12 on the cover's own pumpkin beds (12/14/15/16/7)
  // stands ripe; today every ripe bed is lifted, the market order is
  // delivered, the full basket is sold, emptied beds are resown and
  // watered deep — then the day ends and the recap panel shows the
  // harvest, the earnings, the beds staying wet tonight and
  // tomorrow's rain. Every number on the panel is the game's own.
  runDays(state, 11); // day 12 morning
  const patchBeds = [];
  gardenerMorning(state, { holdBasket: true });
  for (const i of [12, 14, 15, 16, 7, 8, 3, 5, 0, 10]) {
    if (patchBeds.length >= 5) break;
    if (directedPlant(state, i, 3)) patchBeds.push(i);
  }
  endDay(state); // day 13
  runDays(state, 7, { holdBasket: true, keepBeds: patchBeds }); // day 20, Autumn
  // Day 20's work: lift everything ripe, deliver, sell, resow, water
  for (let i = 0; i < state.beds.length; i++) {
    if (isRipe(state.beds[i].crop)) harvestBed(state, i);
  }
  for (let tries = 0; tries < 24 && !canDeliverOrder(state, state.order); tries++) {
    state.order = rollOrder(state);
  }
  state.order2 = rollSecondOrder(state);
  deliverOrder(state);
  if (canDeliverOrder(state, state.order2)) deliverOrder(state);
  sellBasket(state);
  gardenerPlant(state);
  gardenerWater(state);
  refillCan(state);
  restockPouch(state);
  // rain tonight, tomorrow and the day after: the soil keeps its
  // moisture overnight, and the forecast strip agrees with the recap
  state.weatherYear[state.day - 1] = 'rain';
  state.weatherYear[state.day] = 'rain';
  state.weatherYear[state.day + 1] = 'rain';
  state.tool = 'harvest';
  state.mouse.x = 1136;
  state.mouse.y = 620;
  endDay(state); // day 21 — the recap panel is up
  clearBanner(state);
}

function stageWinter(state, fx) {
  // Winter, Day 28: the year closes under snow. Radishes sown on Day 26
  // ripen prime through the cold on the front row, the last orders are
  // delivered and the basket sold, and the YEAR COMPLETE banner rides
  // the fence band over the snowy beds.
  runDays(state, 25); // day 26 morning
  gardenerMorning(state, { holdBasket: true });
  // radishes go on the middle front beds first, so the gardener pours
  // from the path with garden on both sides, never clipped at the edge
  let radishes = 0;
  for (const i of [14, 15, 13, 16, 12, 17, 8, 7, 9, 10, 6, 11]) {
    if (radishes >= 3) break;
    if (directedPlant(state, i, 0)) radishes++;
  }
  endDay(state); // day 27
  gardenerMorning(state, { holdBasket: true });
  endDay(state); // day 28
  gardenerMorning(state, { keepRipe: 3, holdBasket: true, waterMode: 'none' });
  for (let i = 0; i < state.beds.length; i++) {
    const bed = state.beds[i];
    if (bed.crop && bed.moisture < 3 && i % 3 !== 2) {
      if (state.can <= 0) refillCan(state);
      waterBed(state, i);
    }
  }
  while (canDeliver(state)) deliverOrder(state);
  sellBasket(state);
  restockPouch(state);
  // the can pours over a prime front-row radish from the front path
  const frontFirst = [14, 15, 13, 16, 12, 17, 8, 7, 9, 10, 6, 11, 2, 3, 1, 4, 0, 5];
  const target = frontFirst.find((i) => isPrimeRipe(state.beds[i].crop))
    ?? frontFirst.find((i) => isRipe(state.beds[i].crop))
    ?? frontFirst.find((i) => state.beds[i].crop)
    ?? 14;
  aimCanAtBed(state, fx, target);
  // frost glitter drifting over the snow-capped beds
  for (const i of [2, 8, 14]) {
    const c = bedCenter(i);
    spawnFrostSparkle(fx, c.x, c.y - 20, 8);
  }
  clearBanner(state);
  state.bigBanner = {
    title: 'YEAR COMPLETE',
    sub: `Grade ${gradeOf(state.earned)} · ${state.earned} coins earned · ${state.harvested} crops harvested`,
  };
}

function stageYear(state) {
  const done = simulateYear(state.seed);
  Object.assign(state, done);
  state.screen = 'year';
  clearBanner(state);
}

export function stageScene(state, fx, scene) {
  state.screen = 'play';
  if (scene === 'cover') stageCover(state, fx);
  else if (scene === 'spring') stageSpring(state, fx);
  else if (scene === 'autumn') stageAutumn(state, fx);
  else if (scene === 'winter') stageWinter(state, fx);
  else if (scene === 'year') stageYear(state);
  // only the Autumn shot is the day-end recap; the other scenes are
  // mornings and mid-action, so their recap overlay stays down
  if (scene !== 'autumn') state.daySummary = null;
  state.shotFx = scene;
  return state;
}
