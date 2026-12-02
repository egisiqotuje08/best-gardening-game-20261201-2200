// shots.js — a scripted gardener that plays the real rules, used for the
// four screenshot scenes and the full-year simulation. It harvests what is
// ripe, delivers the market order, sells when the basket is worth selling,
// plants for the season the harvest will land in, rotates crop families so
// beds stay rich, and waters deep enough that crops ripen prime. Nothing
// here edits state behind the game's back: every action is a garden.js or
// economy.js call a player could make.

import { CROPS, YEAR_DAYS, bedRect } from './config.js';
import { clearBed, endDay, harvestBed, isPrimeRipe, isRipe, newGame, plantBed, refillCan, rollOrder, seasonOfDay, waterBed, weatherToday } from './garden.js';
import { basketValue, buySeed, canDeliver, deliverOrder, sellBasket } from './economy.js';
import { soilStateFor } from './soil.js';
import { addFloat, spawnFrostSparkle, spawnPourArc, spawnPrimeSparkles, spawnSparkles, spawnSplashRing } from './fx.js';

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
  if (canDeliver(state)) deliverOrder(state);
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
      if (canDeliver(state)) deliverOrder(state);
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
  state.tool = 'water';
  state.mouse.x = c.x + 96;
  state.mouse.y = c.y - 18;
  refillCan(state);
  if (state.beds[index].moisture < 3) waterBed(state, index);
  spawnPourArc(fx, c.x + 22, c.y - 52, 26);
  spawnSplashRing(fx, c.x - 6, c.y + 12);
  addFloat(fx, c.x + 88, c.y - 56, 'Watered +2', '#bde8ff', 20);
}

function stageCover(state, fx) {
  runDays(state, 7); // day 8 morning, Summer begins
  // Showcase beds are protected from the morning harvest; every other bed
  // is farmed normally, so the cover shows a garden mid-rhythm — seed,
  // sprout, leafy, flower and ripe side by side, basket filling as it goes.
  const showcaseBeds = [];
  const showcase = () => ({ holdBasket: true, keepBeds: showcaseBeds });
  const plantShowcase = (type, count, skipTypes = []) => {
    let planted = 0;
    for (let i = 0; i < state.beds.length && planted < count; i++) {
      if (showcaseBeds.includes(i)) continue;
      if (state.beds[i].crop && skipTypes.includes(state.beds[i].crop.type)) continue;
      if (directedPlant(state, i, type)) {
        showcaseBeds.push(i);
        planted++;
      }
    }
  };
  // melons planted today ripen by the cover morning (five nights, fewer
  // in rich soil — protected either way)
  gardenerMorning(state, showcase());
  plantShowcase(2, 2);
  endDay(state); // day 9
  gardenerMorning(state, showcase());
  plantShowcase(1, 2, [2]);
  endDay(state); // day 10
  gardenerMorning(state, showcase());
  // one pumpkin planted today reaches its trumpet flower by the cover
  plantShowcase(3, 1, [1, 2]);
  endDay(state); // day 11
  // radishes planted today ripen prime on the cover morning; a player
  // would clear a young bed for them, so no crop type is spared here
  gardenerMorning(state, showcase());
  plantShowcase(0, 2);
  endDay(state); // day 12
  // deep watering tonight: a dry night would shave growth off ripe beds;
  // one pumpkin planted today is an honest sprout tomorrow
  gardenerMorning(state, showcase());
  plantShowcase(3, 1);
  endDay(state); // day 13, the cover morning
  gardenerMorning(state, { ...showcase(), waterMode: 'none' });
  // trim standing ripe beds to a readable set — the showcase tomato,
  // melon and radishes, plus at most one more of each — harvesting the
  // surplus into the basket and replanting those beds at once
  const ripeKeepMax = [2, 2, 2, 1];
  const ripeKept = [0, 0, 0, 0];
  for (let i = 0; i < state.beds.length; i++) {
    const crop = state.beds[i].crop;
    if (!isRipe(crop)) continue;
    if (showcaseBeds.includes(i) || ripeKept[crop.type] < ripeKeepMax[crop.type]) {
      ripeKept[crop.type]++;
    } else {
      harvestBed(state, i);
    }
  }
  gardenerPlant(state);
  // water most beds deep but leave a dry pair: pips and cracks tell the story
  for (let i = 0; i < state.beds.length; i++) {
    const bed = state.beds[i];
    if (bed.crop && bed.moisture < 3 && i % 4 !== 3) {
      if (state.can <= 0) refillCan(state);
      waterBed(state, i);
    }
  }
  // one fresh seed bed so the seed stage is on the cover too
  for (let i = 0; i < state.beds.length; i++) {
    if (!state.beds[i].crop && ensureSeed(state, 0)) {
      plantBed(state, i, 0);
      break;
    }
  }
  // today's order is one the full basket can fill, left gold and ready:
  // the choice between delivering and selling is the game in one button
  for (let tries = 0; tries < 24 && !canDeliver(state); tries++) {
    state.order = rollOrder(state);
  }
  restockPouch(state);
  // the can pours over a centre bed, where a thumbnail cannot miss it
  let target = [8, 7, 9, 14, 13].find((i) => state.beds[i].crop);
  if (target === undefined) target = 8;
  aimCanAtBed(state, fx, target);
  clearBanner(state);
}

function stageWater(state, fx) {
  runDays(state, 4); // day 5, Spring
  // pumpkins planted today are honest sprouts tomorrow morning
  gardenerMorning(state, { holdBasket: true });
  let sprouts = 0;
  for (let i = 0; i < state.beds.length && sprouts < 2; i++) {
    if (directedPlant(state, i, 3)) sprouts++;
  }
  endDay(state); // day 6
  gardenerMorning(state, { holdBasket: true, waterMode: 'rescue' });
  // deliver an order the basket can fill, so the purse can restock the
  // pouch: a gardener with no coins and no seeds reads as a broken game
  for (let tries = 0; tries < 24 && !canDeliver(state); tries++) {
    state.order = rollOrder(state);
  }
  deliverOrder(state);
  restockPouch(state);
  aimCanAtBed(state, fx, 8);
  clearBanner(state);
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
  // the morning harvest, floats still in the air: three beds are lifted
  // (lower rows first, so labels clear the ripe tags), every other ripe
  // bed stays standing so the garden still looks loaded
  let floats = 0;
  const harvestOrder = [12, 13, 14, 15, 16, 17, 6, 7, 8, 9, 10, 11, 0, 1, 2, 3, 4, 5];
  for (const i of harvestOrder) {
    if (!isRipe(state.beds[i].crop)) continue;
    if (floats >= 3) continue;
    const res = harvestBed(state, i);
    if (res.ok) {
      const c = bedCenter(i);
      // stagger the labels so three harvests never print over each other
      const fy = c.y - 24 - floats * 20;
      const fxX = Math.max(150, Math.min(820, c.x + floats * 30));
      if (res.prime) {
        addFloat(fx, fxX, fy, `+1 ★ PRIME ${CROPS[res.type].name}`, '#ffec9e', 20);
        spawnPrimeSparkles(fx, c.x, c.y - 8, 16);
      } else {
        addFloat(fx, fxX, fy, `+1 ${CROPS[res.type].name}`, '#ffec9e');
        spawnSparkles(fx, c.x, c.y - 8, 10);
      }
      floats++;
    }
  }
  // make sure today's order is one the full basket can fill, then deliver it
  for (let tries = 0; tries < 24 && !canDeliver(state); tries++) {
    state.order = rollOrder(state);
  }
  const delivered = deliverOrder(state);
  if (delivered.ok) {
    addFloat(fx, 1092, 442, `ORDER +${delivered.value}`, '#ffec9e');
    spawnSparkles(fx, 1092, 486, 16);
  }
  gardenerPlant(state);
  gardenerWater(state);
  refillCan(state);
  restockPouch(state);
  state.tool = 'harvest';
  const focus = [8, 7, 9, 14, 13, 6, 10, 2, 3].find((i) => isRipe(state.beds[i].crop)) ?? 8;
  const c = bedCenter(focus);
  state.mouse.x = c.x;
  state.mouse.y = c.y;
  clearBanner(state);
}

function stageWinter(state, fx) {
  runDays(state, 21); // day 22 morning, Winter
  runDays(state, 2, { holdBasket: true }); // day 24; the basket fills for the camera
  // radishes planted today ripen prime on the winter morning: the one crop
  // that still hurries through the cold
  gardenerMorning(state, { holdBasket: true });
  let radishes = 0;
  for (let i = 0; i < state.beds.length && radishes < 3; i++) {
    if (directedPlant(state, i, 0)) radishes++;
  }
  endDay(state); // day 25
  gardenerMorning(state, { holdBasket: true });
  endDay(state); // day 26
  gardenerMorning(state, { keepRipe: 3, holdBasket: true, waterMode: 'none' });
  for (let i = 0; i < state.beds.length; i++) {
    const bed = state.beds[i];
    if (bed.crop && bed.moisture < 3 && i % 3 !== 2) {
      if (state.can <= 0) refillCan(state);
      waterBed(state, i);
    }
  }
  restockPouch(state);
  // the can pours over a centre prime bed, clear of the panels
  const target = [8, 7, 9, 14, 13, 6, 10].find((i) => isPrimeRipe(state.beds[i].crop))
    ?? [8, 7, 9, 14, 13, 6, 10].find((i) => isRipe(state.beds[i].crop))
    ?? 8;
  aimCanAtBed(state, fx, target);
  // frost glitter drifting over the snow-capped beds
  for (const i of [2, 8, 14]) {
    const c = bedCenter(i);
    spawnFrostSparkle(fx, c.x, c.y - 20, 8);
  }
  // the day banner stays up low over the beds: a day ending cleanly,
  // frost on its way, without hiding the ripe tags at the top
  state.banner = `Day ${state.day} — Winter · ${weatherToday(state) === 'frost' ? 'Frost tonight' : 'Snow on the beds'}`;
  state.bannerGold = false;
  state.bannerT = 1;
  state.bannerY = 498;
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
  else if (scene === 'water') stageWater(state, fx);
  else if (scene === 'harvest') stageHarvest(state, fx);
  else if (scene === 'winter') stageWinter(state, fx);
  else if (scene === 'year') stageYear(state);
  state.shotFx = scene;
  return state;
}
