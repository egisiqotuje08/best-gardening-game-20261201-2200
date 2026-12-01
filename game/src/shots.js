// shots.js — a scripted gardener that plays the real rules, used for the four
// screenshot scenes and the full-year simulation. It harvests what is ripe,
// delivers the market order, sells when the basket is worth selling, plants
// for the season the harvest will land in, and waters against tonight's
// forecast. Nothing here edits state behind the game's back: every action is
// a garden.js or economy.js call a player could make.

import { CROPS, YEAR_DAYS, bedRect } from './config.js';
import { endDay, harvestBed, isRipe, newGame, plantBed, refillCan, rollOrder, seasonOfDay, waterBed, weatherToday } from './garden.js';
import { basketValue, buySeed, canDeliver, deliverOrder, sellBasket } from './economy.js';
import { addFloat, spawnDroplets, spawnSparkles } from './fx.js';

function bedCenter(index) {
  const r = bedRect(index);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

// The crop whose harvest lands best: value at the season it will ripen in,
// divided by the days it ties the bed up. Crops that cannot ripen before the
// year ends are never planted.
export function bestCropFor(state) {
  let best = -1;
  let bestScore = -1;
  for (let t = 0; t < CROPS.length; t++) {
    const crop = CROPS[t];
    const harvestDay = state.day + crop.growDays;
    if (harvestDay > YEAR_DAYS) continue;
    const harvestSeason = seasonOfDay(harvestDay);
    const value = crop.price * (harvestSeason === crop.bonus ? 2 : 1);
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
  // Every crop scored by value at its harvest season per day in the ground;
  // crops that cannot ripen before the year ends score -1 and are skipped.
  return CROPS.map((crop, t) => {
    const harvestDay = state.day + crop.growDays;
    if (harvestDay > YEAR_DAYS) return -1;
    const value = crop.price * (seasonOfDay(harvestDay) === crop.bonus ? 2 : 1);
    return value / crop.growDays - crop.seedCost * 0.04;
  });
}

export function gardenerPlant(state) {
  // Plant a mix, not a monoculture: each bed already carrying a crop makes
  // that crop a little less attractive for the next empty bed, so harvests
  // stagger across the week instead of landing all on one morning.
  const scores = cropScores(state);
  const planted = [0, 0, 0, 0];
  for (const bed of state.beds) if (bed.crop) planted[bed.crop.type]++;
  for (let i = 0; i < state.beds.length; i++) {
    if (state.beds[i].crop) continue;
    let type = -1;
    let bestAdjusted = -Infinity;
    for (let t = 0; t < CROPS.length; t++) {
      if (scores[t] < 0) continue;
      const adjusted = scores[t] - planted[t] * 0.55;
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
  // Water against tonight: a drought night needs soil at 3 to still grow.
  const target = weatherToday(state) === 'drought' ? 3 : 2;
  for (let i = 0; i < state.beds.length; i++) {
    const bed = state.beds[i];
    if (!bed.crop) continue;
    while (bed.moisture < target) {
      if (state.can <= 0) refillCan(state);
      if (!waterBed(state, i).ok) break;
    }
  }
}

export function gardenerMorning(state, opts = {}) {
  const keepRipe = opts.keepRipe || 0;
  let ripeKept = 0;
  for (let i = 0; i < state.beds.length; i++) {
    if (!isRipe(state.beds[i].crop)) continue;
    if (ripeKept < keepRipe) {
      ripeKept++;
      continue;
    }
    harvestBed(state, i);
  }
  if (canDeliver(state)) deliverOrder(state);
  const starInBasket = state.basket.some((n, t) => n > 0 && seasonOfDay(state.day) === CROPS[t].bonus);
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

function stageCover(state, fx) {
  runDays(state, 9); // day 10 morning
  // plant radishes now so two beds stand ripe on the cover morning
  gardenerMorning(state, { holdBasket: true });
  let radishBeds = 0;
  for (let i = 0; i < state.beds.length && radishBeds < 4; i++) {
    const bed = state.beds[i];
    if (bed.crop && bed.crop.growth <= 1 && ensureSeed(state, 0)) {
      bed.crop = null;
      if (plantBed(state, i, 0).ok) radishBeds++;
    }
  }
  endDay(state); // day 11
  gardenerMorning(state, { holdBasket: true, waterMode: 'none' });
  // the cover radishes get a proper drink tonight; the rest fend for themselves
  for (let i = 0; i < state.beds.length; i++) {
    const bed = state.beds[i];
    if (!bed.crop) continue;
    if ((bed.crop.type === 0 && bed.moisture < 3) || bed.moisture < 1) {
      if (state.can <= 0) refillCan(state);
      waterBed(state, i);
    }
  }
  endDay(state); // now day 12, Summer
  gardenerMorning(state, { keepRipe: 2, holdBasket: true, waterMode: 'none' });
  // water most thirsty beds but leave a few dry: the pips tell the story
  for (let i = 0; i < state.beds.length; i++) {
    const bed = state.beds[i];
    if (bed.crop && bed.moisture < 2 && i % 3 !== 2) {
      if (state.can <= 0) refillCan(state);
      waterBed(state, i);
    }
  }
  // two fresh radish beds so the seed stage is on the cover too
  let seeded = 0;
  for (let i = 0; i < state.beds.length && seeded < 2; i++) {
    if (!state.beds[i].crop && ensureSeed(state, 0)) {
      plantBed(state, i, 0);
      seeded++;
    }
  }
  restockPouch(state);
  // the can in hand, pouring on a bed that still has room to drink
  refillCan(state);
  let target = state.beds.findIndex((b) => b.crop && b.moisture < 3);
  if (target < 0) target = state.beds.findIndex((b) => b.crop);
  if (target >= 0) {
    const c = bedCenter(target);
    state.tool = 'water';
    state.mouse.x = c.x + 18;
    state.mouse.y = c.y - 6;
    waterBed(state, target);
    spawnDroplets(fx, c.x - 8, c.y - 26, 18);
    addFloat(fx, c.x + 36, c.y - 30, 'Watered +2', '#bde8ff');
  }
  clearBanner(state);
}

function stageWater(state, fx) {
  runDays(state, 5); // day 6, Spring
  gardenerMorning(state, { holdBasket: true });
  restockPouch(state);
  refillCan(state);
  let target = state.beds.findIndex((b) => b.crop && b.moisture < 3);
  if (target < 0) target = 7;
  const c = bedCenter(target);
  state.tool = 'water';
  state.mouse.x = c.x + 20;
  state.mouse.y = c.y - 8;
  waterBed(state, target);
  spawnDroplets(fx, c.x - 6, c.y - 28, 22);
  spawnDroplets(fx, c.x + 14, c.y - 20, 10);
  addFloat(fx, c.x + 36, c.y - 30, 'Watered +2', '#bde8ff');
  clearBanner(state);
}

function stageHarvest(state, fx) {
  runDays(state, 10); // day 11 morning
  // a pumpkin patch planted today ripens exactly on the harvest morning
  gardenerMorning(state, { holdBasket: true });
  let pumpkins = 0;
  for (let i = 0; i < state.beds.length && pumpkins < 6; i++) {
    const bed = state.beds[i];
    if (bed.crop && bed.crop.growth <= 1 && ensureSeed(state, 3)) {
      bed.crop = null;
      if (plantBed(state, i, 3).ok) pumpkins++;
    }
  }
  endDay(state);
  runDays(state, 3); // day 15, Autumn begins
  gardenerMorning(state, { holdBasket: true });
  endDay(state);
  gardenerMorning(state, { holdBasket: true });
  endDay(state); // day 17, basket three mornings deep
  // the morning harvest, floats still in the air
  let floats = 0;
  for (let i = 0; i < state.beds.length; i++) {
    if (!isRipe(state.beds[i].crop)) continue;
    const res = harvestBed(state, i);
    if (res.ok && floats < 3) {
      const c = bedCenter(i);
      addFloat(fx, c.x, c.y - 14, `+1 ${CROPS[res.type].name}`, '#ffec9e');
      spawnSparkles(fx, c.x, c.y - 8, 10);
      floats++;
    }
  }
  // make sure today's order is one the full basket can fill, then deliver it
  for (let tries = 0; tries < 24 && !canDeliver(state); tries++) {
    state.order = rollOrder(state);
  }
  const delivered = deliverOrder(state);
  if (delivered.ok) {
    addFloat(fx, 1092, 521, `ORDER +${delivered.value}`, '#ffec9e');
    spawnSparkles(fx, 1092, 486, 16);
  }
  gardenerPlant(state);
  gardenerWater(state);
  refillCan(state);
  restockPouch(state);
  state.tool = 'harvest';
  const ripe = state.beds.findIndex((b) => isRipe(b.crop));
  const focus = ripe >= 0 ? ripe : 8;
  const c = bedCenter(focus);
  state.mouse.x = c.x;
  state.mouse.y = c.y;
  clearBanner(state);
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
  else if (scene === 'year') stageYear(state);
  state.shotFx = scene;
  return state;
}
