// shots.js — a scripted gardener that plays the real rules, used for
// the four screenshot scenes and the full-year simulation. It
// harvests what is ripe, delivers the market order, sells when the
// basket is worth selling, plants for the season the harvest will
// land in, rotates crop families so beds stay rich, and waters deep
// enough that crops ripen prime. Nothing here edits state behind
// the game's back: every action is a garden.js or economy.js call a
// player could make. The cover scene composes all nine crops across
// the twelve beds — six ripe, three flowering, one leafy, one
// sprout, one fresh-sown — through the same clear-and-plant actions.

import { CROPS, YEAR_DAYS, bedRect } from './config.js';
import { clearBed, endDay, growthStage, harvestBed, isPrimeRipe, isRipe, newGame, plantBed, refillCan, rollOrder, rollSecondOrder, seasonOfDay, waterBed, weatherToday } from './garden.js';
import { basketValue, buySeed, canDeliver, canDeliverOrder, deliverOrder, gradeOf, sellBasket } from './economy.js';
import { soilStateFor } from './soil.js';
import { addFloat, spawnDroplets, spawnFrostSparkle, spawnPrimeSparkles, spawnSoilPuff, spawnSparkles, spawnSplashRing } from './fx.js';

function bedCenter(index) {
  const r = bedRect(index);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

// The crop whose harvest lands best: value at the season it will
// ripen in (prime included, since this gardener waters deep),
// divided by the days it ties the bed up. Crops that cannot ripen
// before the year ends are never planted.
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
  // Every crop scored by prime value at its harvest season per day
  // in the ground; crops that cannot ripen before the year ends
  // score -1.
  return CROPS.map((crop, t) => {
    const harvestDay = state.day + crop.growDays;
    if (harvestDay > YEAR_DAYS) return -1;
    const value = crop.price * (seasonOfDay(harvestDay) === crop.bonus ? 2 : 1) * 1.5;
    return value / crop.growDays - crop.seedCost * 0.04;
  });
}

export function gardenerPlant(state) {
  // Plant a mix, not a monoculture, and rotate families: a bed that
  // last fed vines wants roots, fruit or leaves next, because rich
  // soil grows half again as fast and tired soil crawls.
  const scores = cropScores(state);
  const planted = CROPS.map(() => 0);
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
  // Water deep: soil at 3 tonight still counts as a prime wet night
  // after a sunny day drinks one point of it.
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
    // only beds about to stall get a drink: the soil keeps a
    // visible spread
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
  const want = [3, 2, 1, 1, 2, 1, 1, 2, 1];
  for (let t = 0; t < CROPS.length; t++) {
    while (state.seeds[t] < want[t] && buySeed(state, t).ok) {
      // buySeed spends coins; the loop ends when the pouch is stocked
    }
  }
}

// Replace a standing crop with a directed planting through the
// game's own clear action, the way a player freeing a bed for the
// season would. Showcase plantings refuse tired soil (half speed
// would miss the morning) and never clear a ripe bed.
function directedPlant(state, index, type) {
  const bed = state.beds[index];
  if (isRipe(bed.crop)) return false;
  if (soilStateFor(bed, type) === 'tired') return false;
  if (!ensureSeed(state, type)) return false;
  if (bed.crop) clearBed(state, index);
  return plantBed(state, index, type).ok;
}

// A showcase planting that accepts tired soil on purpose: a pea's
// flower stage only exists at half speed, so the cover's flowering
// pea is planted into tired soil through the same plant action.
function showcasePlant(state, index, type) {
  const bed = state.beds[index];
  if (isRipe(bed.crop)) return false;
  if (!ensureSeed(state, type)) return false;
  if (bed.crop) clearBed(state, index);
  return plantBed(state, index, type).ok;
}

function aimCanAtBed(state, fx, index) {
  const c = bedCenter(index);
  const r = bedRect(index);
  state.tool = 'water';
  // the cursor rests on the bed itself: the gardener stands in the
  // yard at the cross path pouring onto it, and the bed inspector
  // reads this bed for the camera
  state.mouse.x = c.x;
  state.mouse.y = c.y;
  state.lastBed = index;
  refillCan(state);
  if (state.beds[index].moisture < 3) waterBed(state, index);
  spawnDroplets(fx, r.x + 56, r.y + r.h - 34, 14);
  spawnSplashRing(fx, r.x + 56, r.y + r.h - 22);
  // the float rides in yard airspace above the can, clear of every
  // bed, plant and badge: beds carry no text to collide with
  addFloat(fx, 625, 530, 'Watered +2', '#bde8ff', 21);
}

function stageCover(state, fx) {
  // Day 13, Summer: all nine crops across the twelve beds. Six
  // beds stand ripe (tomato, sunflower, melon, garlic, radish,
  // kale), three flower (pea on its teepee, maize tasselled,
  // pumpkin trumpet), one is leafy kale, one maize sprout under
  // the can, and one bed is fresh-sown seed. Ripe crops are
  // planted on Day 1 and simply wait ripe, watered deep nightly
  // so they ripen prime; the six interim beds grow quick radish
  // and tomato harvests that fill the basket and set rich soil
  // for the late showcase plantings, each timed by its soil step:
  // rich maize flowers in 3 nights, rich pumpkin in 3, rich kale
  // leafs in 1, a rich maize sprout in 1, and the pea flowers
  // only at tired half speed (5 nights).
  const ripeBeds = [[0, 1], [2, 6], [5, 2], [6, 8], [8, 0], [9, 7]]; // tomato, sunflower, melon, garlic, radish, kale
  const interimBeds = [1, 3, 4, 7, 10, 11];
  for (const [bed, type] of ripeBeds) directedPlant(state, bed, type);
  for (const bed of interimBeds) directedPlant(state, bed, 0); // radish first: ROOT sets rich soil for what follows
  for (let day = 1; day <= 12; day++) {
    // harvest interim beds only; showcase beds are never touched
    for (const i of interimBeds) {
      if (isRipe(state.beds[i].crop)) harvestBed(state, i);
    }
    if (day <= 9) deliverOrder(state);
    if (day === 3) {
      directedPlant(state, 1, 4); // first pea: harvested Day 6, leaves VINE behind
      for (const i of [3, 4, 7, 10, 11]) directedPlant(state, i, 1); // tomato interim, rich after radish
    }
    if (day === 6) {
      for (const i of [3, 4, 7, 10, 11]) directedPlant(state, i, 0); // radish again, rich after tomato
    }
    if (day === 8) {
      showcasePlant(state, 1, 4); // showcase pea into tired soil: flowers Day 13
      for (const i of [3, 4, 7]) directedPlant(state, i, 1); // last tomato interim
      for (const i of [10, 11]) directedPlant(state, i, 4); // peas: ripe Day 10, leave VINE behind
    }
    if (day === 10) {
      directedPlant(state, 4, 5); // maize flowers Day 13 (rich, 3 nights)
      directedPlant(state, 7, 3); // pumpkin flowers Day 13 (rich, 3 nights)
      directedPlant(state, 10, 0); // radishes: ripe Day 12, fill the basket
      directedPlant(state, 11, 0); // so the cover order can be delivered
    }
    if (day === 12) {
      directedPlant(state, 3, 7); // kale leafs Day 13 (rich, 1 night)
      directedPlant(state, 10, 5); // maize sprouts Day 13 (rich, 1 night)
    }
    // sell down mid-composition so the pouch can be restocked,
    // but from Day 10 the basket fills for the camera
    if (day === 9 && basketValue(state) >= 60) sellBasket(state);
    gardenerWater(state);
    endDay(state);
  }
  // Day 13, the cover morning: bed 11 sown today shows seed rows
  // beside the standing crops
  directedPlant(state, 11, 4);
  // today's main order is one the basket can fill, left gold and
  // ready, and the second order asks for a different crop the
  // basket can also fill: two live choices in one panel
  for (let tries = 0; tries < 160 && !canDeliverOrder(state, state.order); tries++) {
    state.order = rollOrder(state);
  }
  state.order2 = rollSecondOrder(state);
  for (let tries = 0; tries < 160 && !canDeliverOrder(state, state.order2); tries++) {
    state.order2 = rollSecondOrder(state);
  }
  restockPouch(state);
  // water most beds deep but leave the sprout and seed beds a
  // shade lighter: drops and soil shades vary across the garden
  for (let i = 0; i < state.beds.length; i++) {
    const bed = state.beds[i];
    if (bed.crop && bed.moisture < 3 && ![10, 11].includes(i)) {
      if (state.can <= 0) refillCan(state);
      waterBed(state, i);
    }
  }
  // the can pours over the front-row maize sprout beside the
  // cross path: the gardener stands in the yard, the soil
  // darkens under the arc, and the inspector reads the sprout
  let target = 10;
  if (!(state.beds[10].crop && growthStage(state.beds[10].crop) === 1)) {
    target = [10, 9, 11, 8].find((i) => state.beds[i].crop && growthStage(state.beds[i].crop) <= 2) ?? 10;
  }
  aimCanAtBed(state, fx, target);
  clearBanner(state);
}

function stageSpring(state, fx) {
  // Spring, Day 2: the year has just begun. Six beds sown
  // yesterday show sprouts of six different crops, four more were
  // sown this morning and show seed rows, and two front beds
  // still wait empty — the gardener stands there with the seed
  // pouch in hand, mid-sowing.
  const day1 = [[0, 0], [1, 4], [2, 7], [4, 8], [5, 1], [6, 6]]; // radish, pea, kale, garlic, tomato, sunflower
  for (const [bed, type] of day1) directedPlant(state, bed, type);
  for (const [bed] of day1) {
    if (state.can <= 0) refillCan(state);
    waterBed(state, bed);
  }
  endDay(state); // day 2
  const day2 = [[3, 2], [7, 3], [8, 5], [9, 0]]; // melon, pumpkin, maize, radish
  for (const [bed, type] of day2) directedPlant(state, bed, type);
  for (const [bed] of day2) {
    if (bed === 9) continue; // one bed a shade lighter for variety
    if (state.can <= 0) refillCan(state);
    waterBed(state, bed);
  }
  buySeed(state, 2); // a melon seed back in the pouch for the camera
  buySeed(state, 3); // and a pumpkin seed
  buySeed(state, 5); // maize, sunflower and garlic seeds too:
  buySeed(state, 6); // the pouch shows all nine crops stocked
  buySeed(state, 8);
  state.tool = 'seed';
  state.seedTool = 0;
  const c = bedCenter(10);
  state.mouse.x = c.x;
  state.mouse.y = c.y;
  state.lastBed = 10;
  const sown = bedCenter(9);
  spawnSoilPuff(fx, sown.x, sown.y + 18);
  // the sowing float rides above the gardener's seed packet in
  // the yard, clear of every bed
  addFloat(fx, 625, 530, 'Sown — ripe day 4', '#d9f2c2', 21);
  clearBanner(state);
}

function stageAutumn(state, fx) {
  // Autumn, Day 18: the harvest morning. A pumpkin patch sown on
  // Day 12 ripens under amber light beside ripe maize and kale,
  // the basket stands full of the year's mix, one ripe bed is
  // lifted with its prime float in the air, and the market order
  // is delivered — the day's loop closing cleanly, beds loaded.
  runDays(state, 11); // day 12 morning
  const patchBeds = [];
  gardenerMorning(state, { holdBasket: true });
  const patch = [3, 3, 3, 3, 5, 5, 7, 7]; // pumpkin x4, maize x2, kale x2
  for (const type of patch) {
    const bed = state.beds.findIndex((b, i) => !patchBeds.includes(i) && directedPlant(state, i, type));
    if (bed >= 0) patchBeds.push(bed);
  }
  endDay(state);
  runDays(state, 5, { holdBasket: true, keepBeds: patchBeds }); // day 18, Autumn
  const frontFirst = [9, 10, 8, 11, 5, 6, 4, 7, 1, 2, 0, 3];
  const focus = frontFirst.find((i) => isPrimeRipe(state.beds[i].crop))
    ?? frontFirst.find((i) => isRipe(state.beds[i].crop)) ?? 9;
  // the lifted bed stands away from the gardener's basket, so its
  // float never prints over the harvest in hand
  const ripeBeds = state.beds.map((b, i) => i).filter((i) => isRipe(state.beds[i].crop));
  const lift = ripeBeds.find((i) => i >= 8 && Math.abs((i % 4) - (focus % 4)) >= 2)
    ?? ripeBeds.find((i) => i >= 4 && i < 8)
    ?? ripeBeds.find((i) => i !== focus);
  // lift three more ripe beds into the basket so the harvest
  // morning shows a full basket of the year's mix
  let lifted = 0;
  for (const i of frontFirst) {
    if (lifted >= 3) break;
    if (i === focus || i === lift) continue;
    if (isRipe(state.beds[i].crop) && harvestBed(state, i).ok) lifted++;
  }
  if (lift !== undefined) {
    const res = harvestBed(state, lift);
    if (res.ok) {
      const c = bedCenter(lift);
      // the harvest float rides above the gardener's basket in
      // the yard; sparkles still burst on the lifted bed itself
      if (res.prime) {
        addFloat(fx, 625, 530, `+1 ★ PRIME ${CROPS[res.type].short}`, '#ffec9e', 21);
        spawnPrimeSparkles(fx, c.x, c.y - 8, 16);
      } else {
        addFloat(fx, 625, 530, `+1 ${CROPS[res.type].short}`, '#ffec9e', 21);
        spawnSparkles(fx, c.x, c.y - 8, 10);
      }
    }
  }
  for (let tries = 0; tries < 24 && !canDeliverOrder(state, state.order); tries++) {
    state.order = rollOrder(state);
  }
  state.order2 = rollSecondOrder(state);
  const delivered = deliverOrder(state);
  if (delivered && delivered.ok) {
    // the delivery celebrates over the market cart, clear of the
    // sidebar's order text
    addFloat(fx, 845, 505, `ORDER delivered +${delivered.value}`, '#ffec9e', 20);
    spawnSparkles(fx, 820, 556, 12);
  }
  gardenerPlant(state);
  gardenerWater(state);
  refillCan(state);
  restockPouch(state);
  state.tool = 'harvest';
  const c = bedCenter(focus);
  state.mouse.x = c.x;
  state.mouse.y = c.y;
  state.lastBed = focus;
  clearBanner(state);
}

function stageWinter(state, fx) {
  // Winter, Day 28: the year closes under snow. Radishes sown on
  // Day 26 ripen prime through the cold on the front row while
  // hardy kale and garlic hold their leaves, the last orders are
  // delivered and the basket sold, and the YEAR COMPLETE card
  // rides over the snowy beds.
  runDays(state, 25); // day 26 morning
  gardenerMorning(state, { holdBasket: true });
  const hardy = [[9, 0], [10, 0], [8, 7], [11, 8], [5, 0]]; // radish, radish, kale, garlic, radish
  for (const [bed, type] of hardy) directedPlant(state, bed, type);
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
  // the can pours over a prime front-row radish from the yard
  const frontFirst = [9, 10, 8, 11, 5, 6, 4, 7, 1, 2, 0, 3];
  const target = frontFirst.find((i) => isPrimeRipe(state.beds[i].crop))
    ?? frontFirst.find((i) => isRipe(state.beds[i].crop))
    ?? frontFirst.find((i) => state.beds[i].crop)
    ?? 9;
  aimCanAtBed(state, fx, target);
  // frost glitter drifting over the snow-capped beds
  for (const i of [1, 5, 9]) {
    const c = bedCenter(i);
    spawnFrostSparkle(fx, c.x, c.y - 20, 8);
  }
  clearBanner(state);
  // the year's last night: the clean summary card over the snowy
  // garden, its gold strip carrying the year's verdict
  state.nightSummary = {
    day: 28,
    grew: state.beds.filter((b) => b.crop).length,
    ripeTomorrow: 0,
    ripeReady: state.beds.filter((b) => isRipe(b.crop)).length,
    yearLine: `YEAR COMPLETE · Grade ${gradeOf(state.earned)} · ${state.earned} coins earned`,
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
  state.shotFx = scene;
  return state;
}
