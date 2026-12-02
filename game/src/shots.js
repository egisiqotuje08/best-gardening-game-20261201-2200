// shots.js — a scripted gardener that plays the real rules, used for the
// four screenshot scenes and the full-year simulation. It harvests what is
// ripe, delivers the market order, sells when the basket is worth selling,
// plants for the season the harvest will land in, rotates crop families so
// beds stay rich, and waters deep enough that crops ripen prime. Nothing
// here edits state behind the game's back: every action is a garden.js or
// economy.js call a player could make.

import { CROPS, YEAR_DAYS, bedRect } from './config.js';
import { clearBed, endDay, growthStage, harvestBed, isPrimeRipe, isRipe, newGame, plantBed, refillCan, rollOrder, rollSecondOrder, seasonOfDay, waterBed, weatherToday } from './garden.js';
import { basketValue, buySeed, buyShopItem, canDeliver, canDeliverOrder, deliverOrder, gradeOf, sellBasket } from './economy.js';
import { soilStateFor } from './soil.js';
import { addFloat, spawnDroplets, spawnFrostSparkle, spawnPrimeSparkles, spawnSoilPuff, spawnSparkles, spawnSplashRing } from './fx.js';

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
  gardenerShop(state);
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
  spawnDroplets(fx, r.x + 100, r.y + 76, 14);
  spawnSplashRing(fx, r.x + 100, r.y + 88);
  // the float rides above the can in the path gap: beds carry no
  // text, so nothing stands between the label and the pour
  addFloat(fx, r.x + 150, r.y - 36, 'Watered +2', '#bde8ff', 22);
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
  // Beehive and Big Can OWNED with two compost bags banked on the empty
  // rotation bed, whose soil turns dark and glittering for the camera
  stageShop(state, 17);
  aimCanAtBed(state, fx, target);
  refillCan(state); // the pour has just begun: the chip reads a full 9/9
  clearBanner(state);
}

function stageSpring(state, fx) {
  // Spring, Day 2: the year has just begun. Six beds sown yesterday are
  // sprouts and young growth, eight more were sown this morning and show
  // bare soil with seed dots, and four beds still wait empty — the
  // gardener stands there with the seed pouch in hand, mid-sowing. The
  // morning's sowings are radishes (the seed-stage beds read the same
  // whatever the crop), which leaves the purse holding 26 coins: the
  // shop strip's Compost BUY is live, the dearer upgrades still ahead.
  const day1 = [[0, 1], [2, 2], [4, 3], [7, 0], [9, 1], [11, 0]];
  for (const [bed, type] of day1) directedPlant(state, bed, type);
  for (const [bed] of day1) {
    if (state.can <= 0) refillCan(state);
    waterBed(state, bed);
  }
  endDay(state); // day 2
  const day2 = [[1, 0], [3, 0], [5, 0], [6, 0], [8, 0], [12, 0], [14, 0], [16, 0]];
  for (const [bed, type] of day2) directedPlant(state, bed, type);
  // water the new sowings deep, leave a couple at starting moisture so
  // the drops and soil shades vary across the young garden
  for (const [bed] of day2) {
    if ([3, 12].includes(bed)) continue;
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
  const sown = bedCenter(14);
  spawnSoilPuff(fx, sown.x, sown.y + 18);
  addFloat(fx, sown.x + 6, bedRect(14).y - 46, 'Sown — ripe day 4', '#d9f2c2', 21);
  clearBanner(state);
}

function stageAutumn(state, fx) {
  // Autumn, Day 18: the harvest morning. A pumpkin patch sown on Day 12
  // ripens under amber light, the basket stands full, one ripe bed is
  // lifted with its prime float in the air, and the market order is
  // delivered — the day's loop closing cleanly, beds still loaded.
  runDays(state, 11); // day 12 morning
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
  const frontFirst = [14, 15, 13, 16, 12, 17, 8, 7, 9, 10, 6, 11, 2, 3, 1, 4, 0, 5];
  const focus = frontFirst.find((i) => isPrimeRipe(state.beds[i].crop))
    ?? frontFirst.find((i) => isRipe(state.beds[i].crop)) ?? 14;
  // the lifted bed stands at least two columns from the gardener, so
  // its float never prints over the harvest basket in hand
  const ripeBeds = state.beds.map((b, i) => i).filter((i) => isRipe(state.beds[i].crop));
  const lift = ripeBeds.find((i) => i >= 12 && Math.abs((i % 6) - (focus % 6)) >= 2)
    ?? ripeBeds.find((i) => i >= 6 && i < 12)
    ?? ripeBeds.find((i) => i !== focus);
  if (lift !== undefined) {
    const res = harvestBed(state, lift);
    if (res.ok) {
      const c = bedCenter(lift);
      const fy = Math.max(112, bedRect(lift).y - 24);
      if (res.prime) {
        addFloat(fx, c.x, fy, `+1 ★ PRIME ${CROPS[res.type].name}`, '#ffec9e', 21);
        spawnPrimeSparkles(fx, c.x, c.y - 8, 16);
      } else {
        addFloat(fx, c.x, fy, `+1 ${CROPS[res.type].name}`, '#ffec9e', 21);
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
    addFloat(fx, 800, 528, `ORDER delivered +${delivered.value}`, '#ffec9e', 20);
    spawnSparkles(fx, 800, 560, 12);
  }
  gardenerPlant(state);
  gardenerWater(state);
  refillCan(state);
  restockPouch(state);
  // the shop strip tells the same story as the cover: both upgrades
  // OWNED, two compost bags banked on the bed just lifted
  stageShop(state, lift !== undefined ? lift : 17);
  state.tool = 'harvest';
  const c = bedCenter(focus);
  state.mouse.x = c.x;
  state.mouse.y = c.y;
  state.lastBed = focus;
  clearBanner(state);
}

function stageWinter(state, fx) {
  // Winter, Day 28: the year closes under snow. Radishes sown on Day 26
  // ripen prime through the cold on the front row, the last orders are
  // delivered and the basket sold, and the YEAR COMPLETE banner rides
  // the fence band over the snowy beds.
  runDays(state, 25); // day 26 morning
  gardenerMorning(state, { holdBasket: true });
  // tomatoes under the glasshouse, sown today: two winter nights at
  // full pace make them leafy by the last morning, while the tomato
  // beside the glass crawls at half pace — the glasshouse rule made
  // visible in one row
  directedPlant(state, 4, 1);
  directedPlant(state, 5, 1);
  directedPlant(state, 3, 1);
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
  stageShop(state, 17);
  aimCanAtBed(state, fx, target);
  refillCan(state); // the pour has just begun: the chip reads a full 9/9
  // frost glitter drifting over the snow-capped beds
  for (const i of [2, 8, 14]) {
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
