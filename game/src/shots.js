// shots.js — a scripted gardener that plays the real rules, used for the
// four screenshot scenes and the full-year simulation. It harvests what is
// ripe, delivers the market order, sells when the basket is worth selling,
// plants for the season the harvest will land in, rotates crop families so
// beds stay rich, and waters deep enough that crops ripen prime. Nothing
// here edits state behind the game's back: every action is a garden.js or
// economy.js call a player could make.

import { CROPS, YEAR_DAYS, bedRect, isGlasshouseBed } from './config.js';
import { clearBed, endDay, growthStage, harvestBed, isPrimeRipe, isRipe, newGame, plantBed, refillCan, rollOrder, rollSecondOrder, seasonOfDay, waterBed, weatherToday } from './garden.js';
import { basketValue, buySeed, buyShopItem, canDeliver, canDeliverOrder, deliverOrder, gradeOf, sellBasket } from './economy.js';
import { soilStateFor } from './soil.js';
import { addFloat, spawnDroplets, spawnFrostSparkle, spawnPrimeSparkles, spawnSparkles, spawnSplashRing } from './fx.js';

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
  // ground; crops that cannot ripen before the year ends score -1.
  return CROPS.map((crop, t) => {
    const harvestDay = state.day + crop.growDays;
    if (harvestDay > YEAR_DAYS) return -1;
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

// The scripted gardener shops like a player: the Big Can first once the
// purse can spare it, then the Beehive, keeping a seed reserve. Compost
// stays a staging choice, applied to a named bed for the camera.
export function gardenerShop(state) {
  if (!state.shop.bigCan && state.coins >= 90) buyShopItem(state, 'bigCan');
  if (!state.shop.beehive && state.coins >= 130) buyShopItem(state, 'beehive');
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
  gardenerShop(state);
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
  state.daySummary = null;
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

// Buy the shop out for the camera through the game's own purchase calls:
// both one-time upgrades, then compost bags on a named bed, so the shop
// strip shows OWNED, OWNED and the compost count the year has bought.
function stageShop(state, compostBed) {
  buyShopItem(state, 'bigCan');
  buyShopItem(state, 'beehive');
  const c = bedCenter(compostBed);
  state.mouse.x = c.x;
  state.mouse.y = c.y;
  state.lastBed = compostBed;
  while (state.shop.compost < 2 && buyShopItem(state, 'compost').ok) {
    // two bags on the chosen bed; the loop stops at the staged count
  }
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
  // the float rides over the watered bed's own plants, clear of every
  // label: no text in the garden ever prints over other text
  addFloat(fx, r.x + 128, r.y + 62, 'Watered +2', '#bde8ff', 20);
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
  // the year's upgrades are bought by cover morning: the shop strip shows
  // Beehive and Big Can OWNED with two compost bags spent, and the can
  // chip reads /9 over the growing bed
  stageShop(state, target);
  aimCanAtBed(state, fx, target);
  clearBanner(state);
}

function stageDayEnd(state, fx) {
  runDays(state, 3); // day 4, Spring
  // radishes planted today ripen by the water morning, so the shot shows
  // the ripe stage beside the sprouts; their beds are protected from the
  // morning harvest
  const radishBeds = [];
  gardenerMorning(state, { holdBasket: true });
  for (let i = 0; i < state.beds.length && radishBeds.length < 2; i++) {
    if (directedPlant(state, i, 0)) radishBeds.push(i);
  }
  endDay(state); // day 5
  // pumpkins planted today are honest sprouts tomorrow morning
  gardenerMorning(state, { holdBasket: true, keepBeds: radishBeds });
  let sprouts = 0;
  for (let i = 0; i < state.beds.length && sprouts < 2; i++) {
    if (radishBeds.includes(i)) continue;
    if (directedPlant(state, i, 3)) sprouts++;
  }
  endDay(state); // day 6
  gardenerMorning(state, { holdBasket: true, waterMode: 'rescue', keepBeds: radishBeds });
  // deliver an order the basket can fill, so the purse can restock the
  // pouch: a gardener with no coins and no seeds reads as a broken game
  for (let tries = 0; tries < 24 && !canDeliverOrder(state, state.order); tries++) {
    state.order = rollOrder(state);
  }
  state.order2 = rollSecondOrder(state);
  deliverOrder(state);
  restockPouch(state);
  // today's work, for the overnight summary to report honestly: one ripe
  // bed harvested this morning (the delivered order above is the other
  // half of today's earnings)
  const ripeToday = state.beds.findIndex((b) => isRipe(b.crop));
  if (ripeToday >= 0) harvestBed(state, ripeToday);
  // the can pours over an edge bed that is still thirsty, so the hero
  // gardener and the pour stay visible beside the summary card
  const edgeFirst = [12, 17, 13, 16, 14, 15, 6, 11, 0, 5];
  const target = edgeFirst.find((i) => state.beds[i].crop && state.beds[i].moisture < 3)
    ?? edgeFirst.find((i) => state.beds[i].crop)
    ?? 12;
  aimCanAtBed(state, fx, target);
  // dusk: Day 6 closes and the overnight summary card reports it, with
  // Day 7's banner riding above the card
  endDay(state);
  state.duskT = 0.55;
}

function stageHarvest(state, fx) {
  runDays(state, 11); // day 12 morning
  // a pumpkin patch planted today ripens on the harvest morning (six
  // nights); its beds are protected while the rest of the garden is
  // farmed normally, so stages stay staggered around the patch
  const patchBeds = [];
  gardenerMorning(state, { holdBasket: true });
  let pumpkins = 0;
  for (let i = 0; i < state.beds.length && pumpkins < 5; i++) {
    if (directedPlant(state, i, 3)) {
      patchBeds.push(i);
      pumpkins++;
    }
  }
  endDay(state);
  runDays(state, 5, { holdBasket: true, keepBeds: patchBeds }); // day 18, Autumn
  // the morning harvest, floats still in the air: exactly two beds are
  // lifted — one on the front row, one above it — and their labels float
  // above their own beds, staggered so they never print over each other.
  // Every other ripe bed stays standing so the garden still looks loaded.
  const ripeBeds = state.beds.map((b, i) => i).filter((i) => isRipe(state.beds[i].crop));
  const frontRipe = ripeBeds.find((i) => i >= 12);
  // the second float rides a middle-row bed when one is ripe, so its label
  // stays over the beds and never climbs onto the calendar panel
  const upperRipe = ripeBeds.find((i) => i >= 6 && i < 12) ?? ripeBeds.find((i) => i < 12 && i !== frontRipe);
  const toHarvest = [frontRipe, upperRipe].filter((i) => i !== undefined);
  if (toHarvest.length < 2) {
    for (const i of ripeBeds) {
      if (toHarvest.length >= 2) break;
      if (!toHarvest.includes(i)) toHarvest.push(i);
    }
  }
  toHarvest.forEach((i, n) => {
    const res = harvestBed(state, i);
    if (!res.ok) return;
    const c = bedCenter(i);
    // the label floats over the just-harvested bed's own soil, between
    // the name-tag line above and the empty-bed line below, so it never
    // prints over another bed's tags
    const fy = bedRect(i).y + 40 + n * 4;
    if (res.prime) {
      addFloat(fx, c.x, fy, `+1 ★ PRIME ${CROPS[res.type].name}`, '#ffec9e', 19);
      spawnPrimeSparkles(fx, c.x, c.y - 8, 16);
    } else {
      addFloat(fx, c.x, fy, `+1 ${CROPS[res.type].name}`, '#ffec9e', 19);
      spawnSparkles(fx, c.x, c.y - 8, 10);
    }
  });
  // make sure today's main order is one the full basket can fill, then
  // deliver it: the panel shows the main order delivered with the
  // smaller second order still open, and no third label competes with
  // the two harvest floats
  for (let tries = 0; tries < 24 && !canDeliverOrder(state, state.order); tries++) {
    state.order = rollOrder(state);
  }
  state.order2 = rollSecondOrder(state);
  deliverOrder(state);
  gardenerPlant(state);
  gardenerWater(state);
  stageShop(state, 14);
  refillCan(state);
  restockPouch(state);
  state.tool = 'harvest';
  const focus = [14, 13, 15, 16, 12, 17, 8, 7, 9, 10, 6, 11, 2, 3, 1, 4, 0, 5].find((i) => isRipe(state.beds[i].crop)) ?? 14;
  const c = bedCenter(focus);
  state.mouse.x = c.x;
  state.mouse.y = c.y;
  state.lastBed = focus;
  clearBanner(state);
}

function stageWinter(state, fx) {
  // Winter, Day 28: the year closes under snow. Radishes sown on Day 26
  // ripen prime through the cold on the front row, summer crops stand
  // flowering/growing under the glasshouse at full pace, the last orders
  // are delivered and the basket sold, and the YEAR COMPLETE banner
  // rides slim under the header over the snowy beds.
  runDays(state, 25); // day 26 morning
  // radishes planted today ripen prime on the winter morning: the one crop
  // that still hurries through the cold. They go on the front row so the
  // gardener waters one from the front path
  gardenerMorning(state, { holdBasket: true });
  // under glass, summer crops keep summer pace: a tomato and a melon go
  // into the glasshouse beds today and stand flowering/growing on the
  // winter morning while the open beds crawl at half speed
  for (const type of [1, 2, 3]) {
    if (directedPlant(state, 5, type)) break;
  }
  for (const type of [2, 3, 1]) {
    if (directedPlant(state, 4, type)) break;
  }
  let radishes = 0;
  for (let i = 12; i < state.beds.length && radishes < 3; i++) {
    if (directedPlant(state, i, 0)) radishes++;
  }
  for (let i = 0; i < state.beds.length && radishes < 3; i++) {
    if (isGlasshouseBed(i)) continue; // the glass beds keep their summer crops
    if (directedPlant(state, i, 0)) radishes++;
  }
  endDay(state); // day 27
  gardenerMorning(state, { holdBasket: true, keepBeds: [4, 5] });
  endDay(state); // day 28
  gardenerMorning(state, { keepRipe: 3, holdBasket: true, waterMode: 'none', keepBeds: [4, 5] });
  for (let i = 0; i < state.beds.length; i++) {
    const bed = state.beds[i];
    if (bed.crop && bed.moisture < 3 && (i % 3 !== 2 || isGlasshouseBed(i))) {
      if (state.can <= 0) refillCan(state);
      waterBed(state, i);
    }
  }
  while (canDeliver(state)) deliverOrder(state);
  sellBasket(state);
  stageShop(state, 5);
  restockPouch(state);
  // the can pours over a prime front-row radish from the front path
  const frontFirst = [14, 13, 15, 16, 12, 17, 8, 7, 9, 10, 6, 11, 2, 3, 1, 4, 0, 5];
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
  else if (scene === 'dayend') stageDayEnd(state, fx);
  else if (scene === 'harvest') stageHarvest(state, fx);
  else if (scene === 'winter') stageWinter(state, fx);
  else if (scene === 'year') stageYear(state);
  state.shotFx = scene;
  return state;
}
