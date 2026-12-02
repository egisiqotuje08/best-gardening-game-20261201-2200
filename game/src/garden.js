// garden.js — the soil itself: bed state, planting, watering, harvesting,
// and what one night does to every bed. Moisture is the memory of the
// garden: water poured today (or rain that fell) is still in the soil
// tomorrow, and a bed that dries out stalls the crop standing in it. The
// soil also remembers families (soil.js): rotate them and beds grow rich,
// repeat them and beds tire; crops kept properly wet ripen prime. This
// module never touches the DOM, so the full-year simulation runs headlessly.

import { BED_COLS, BED_ROWS, CAN_CAPACITY, CROPS, DAYS_PER_SEASON, MAX_MOISTURE, START_COINS, START_SEEDS, WATER_AMOUNT, WEATHER, YEAR_DAYS } from './config.js';
import { makeRng, pickIndex, pickWeighted, randInt } from './random.js';
import { familyOf, growthStepFor, isPrime, noteWetNight, soilStateFor } from './soil.js';

export function seasonOfDay(day) {
  return Math.min(3, Math.floor((day - 1) / DAYS_PER_SEASON));
}

// The harvest schedule of one crop: the wet nights it needs in the
// ground and the star season that doubles its price. The pouch and
// the inspector read the schedule from here, never from raw fields.
export function harvestSchedule(type) {
  const crop = CROPS[type];
  return { growDays: crop.growDays, bonusSeason: crop.bonus };
}

// Plantable now: the crop's schedule still fits inside the year, so a
// sowing today can ripen before Day 28. The season gate (soil.js)
// still applies to its pace — winter-gated crops grow at half speed.
export function plantableNow(state, type) {
  return state.day + harvestSchedule(type).growDays <= YEAR_DAYS;
}

// Moisture carry-over: the water a bed holds tonight after the day's
// weather lands, clamped to the soil's range. What is carried over is
// what tomorrow's crop drinks first.
export function carryMoisture(bed, weatherMoisture) {
  return Math.max(0, Math.min(MAX_MOISTURE, bed.moisture + weatherMoisture));
}

export function rollWeatherYear(rng) {
  // One forecast per day plus one extra so "tomorrow" always exists. Winter
  // leans frosty, summer leans dry; the forecast is what makes watering a
  // choice instead of a chore.
  const year = [];
  for (let day = 1; day <= YEAR_DAYS + 1; day++) {
    const season = seasonOfDay(Math.min(day, YEAR_DAYS));
    const table = [
      { value: 'sunny', weight: season === 3 ? 2 : 5 },
      { value: 'cloudy', weight: 3 },
      { value: 'rain', weight: season === 1 ? 2 : 3 },
      { value: 'drought', weight: season === 1 ? 3 : 1 },
      { value: 'frost', weight: season === 3 ? 5 : season === 2 ? 1 : 0.4 },
    ];
    year.push(pickWeighted(rng, table));
  }
  return year;
}

export function newGame(seed = 1) {
  const rng = makeRng(seed * 7919 + 13);
  const beds = [];
  for (let i = 0; i < BED_COLS * BED_ROWS; i++) {
    beds.push({ moisture: 1, crop: null, pop: 0, lastFamily: -1, soil: 'fresh' });
  }
  const state = {
    seed,
    rng,
    screen: 'title',
    day: 1,
    coins: START_COINS,
    earned: 0,
    seeds: [...START_SEEDS],
    basket: [0, 0, 0, 0],
    primeBasket: [0, 0, 0, 0],
    harvested: 0,
    primesHarvested: 0,
    primesSold: 0,
    bestSale: 0,
    can: CAN_CAPACITY,
    beds,
    weatherYear: rollWeatherYear(rng),
    order: null,
    order2: null,
    tool: 'water',
    seedTool: 0,
    mouse: { x: 640, y: 300, down: false },
    banner: '',
    bigBanner: null,
    bannerT: 0,
    bannerGold: false,
    bannerY: 118,
    yearOver: false,
    shotFx: null,
    // where the gardener stands and which bed the inspector reads: the last
    // bed acted on, so the character and the panel follow the player's work
    lastBed: 8,
    // dusk sweep after End Day: 1 at nightfall, decaying to 0 by morning
    duskT: 0,
    // the clean day-end recap: set by endDay with the finished day's
    // harvest, earnings, wet beds and tomorrow's forecast, shown as an
    // overlay until the player starts the next day
    daySummary: null,
    // counters at this morning, so the recap can diff the finished day
    dayStart: { harvested: 0, earned: 0 },
  };
  state.order = rollOrder(state);
  state.order2 = rollSecondOrder(state);
  return state;
}

export function weatherToday(state) {
  return state.weatherYear[Math.min(state.day, YEAR_DAYS) - 1];
}

export function weatherTomorrow(state) {
  return state.weatherYear[Math.min(state.day, YEAR_DAYS)];
}

export function rollOrder(state, excludeCrop = -1, small = false) {
  // A daily market order: 2–4 of one crop. Two days in three the market
  // wants what the season rewards, which pulls against planting for
  // tomorrow's price. The day's second order is smaller (1–2) and never
  // asks for the same crop as the first, so the two orders pull the
  // basket in two directions at once.
  const season = seasonOfDay(state.day);
  const seasonal = CROPS.map((c, i) => (c.bonus === season ? i : -1)).filter((i) => i >= 0);
  let crop;
  if (seasonal.length > 0 && state.rng() < 0.65) {
    crop = seasonal[pickIndex(state.rng, seasonal.length)];
  } else if (season === 3 && state.rng() < 0.65) {
    crop = 0; // in winter the market still wants radishes
  } else {
    crop = pickIndex(state.rng, CROPS.length);
  }
  if (crop === excludeCrop) {
    const others = CROPS.map((c, i) => i).filter((i) => i !== excludeCrop);
    crop = others[pickIndex(state.rng, others.length)];
  }
  const qty = small ? randInt(state.rng, 1, 2) : randInt(state.rng, 2, 4);
  return { crop, qty, done: false };
}

export function rollSecondOrder(state) {
  return rollOrder(state, state.order ? state.order.crop : -1, true);
}

export function growthStage(crop) {
  if (!crop) return -1;
  const frac = crop.growth / CROPS[crop.type].growDays;
  if (frac >= 1) return 4; // ripe
  if (frac >= 0.67) return 3; // flower
  if (frac >= 0.34) return 2; // leafy
  if (frac > 0) return 1; // sprout
  return 0; // seed
}

export function isRipe(crop) {
  return crop !== null && crop.growth >= CROPS[crop.type].growDays;
}

export function isPrimeRipe(crop) {
  return isRipe(crop) && isPrime(crop);
}

// Nights left on a standing crop's schedule at full pace.
export function ripeInDays(bed) {
  if (!bed.crop) return 0;
  return Math.max(0, Math.ceil(harvestSchedule(bed.crop.type).growDays - bed.crop.growth));
}

// Beds that stay properly wet tonight (moisture 2 or more after the
// weather landed): the recap's promise about tomorrow's growth.
export function wetBedsTonight(state) {
  return state.beds.filter((b) => b.moisture >= 2).length;
}

// Beds standing ripe right now, prime ones first: the harvest tool's
// shortlist, and the screenshot staging's proof the garden is loaded.
export function ripeBedIndexes(state) {
  const ripe = [];
  const prime = [];
  state.beds.forEach((bed, i) => {
    if (isPrimeRipe(bed.crop)) prime.push(i);
    else if (isRipe(bed.crop)) ripe.push(i);
  });
  return [...prime, ...ripe];
}

export function plantBed(state, index, type) {
  const bed = state.beds[index];
  if (bed.crop) return { ok: false, why: 'occupied' };
  if (state.seeds[type] <= 0) return { ok: false, why: 'no-seeds' };
  state.seeds[type]--;
  bed.soil = soilStateFor(bed, type);
  bed.crop = { type, growth: 0, wetNights: 0 };
  bed.pop = 1;
  state.lastBed = index;
  return { ok: true, soil: bed.soil };
}

export function waterBed(state, index) {
  const bed = state.beds[index];
  if (state.can <= 0) return { ok: false, why: 'can-empty' };
  if (bed.moisture >= MAX_MOISTURE) return { ok: false, why: 'soaked' };
  state.can--;
  bed.moisture = Math.min(MAX_MOISTURE, bed.moisture + WATER_AMOUNT);
  bed.pop = 1;
  state.lastBed = index;
  return { ok: true };
}

export function refillCan(state) {
  state.can = CAN_CAPACITY;
  return { ok: true };
}

export function harvestBed(state, index) {
  const bed = state.beds[index];
  if (!isRipe(bed.crop)) return { ok: false, why: 'not-ripe' };
  const type = bed.crop.type;
  const prime = isPrime(bed.crop);
  bed.lastFamily = familyOf(type);
  bed.crop = null;
  bed.soil = 'fresh';
  bed.pop = 1;
  if (prime) {
    state.primeBasket[type]++;
    state.primesHarvested++;
  } else {
    state.basket[type]++;
  }
  state.harvested++;
  state.lastBed = index;
  return { ok: true, type, prime };
}

export function clearBed(state, index) {
  const bed = state.beds[index];
  if (!bed.crop) return { ok: false, why: 'empty' };
  bed.crop = null;
  bed.soil = 'fresh';
  bed.pop = 1;
  return { ok: true };
}

// One night in the garden: today's weather lands on the soil first, then
// every crop drinks what the soil holds. A wet bed grows (faster in rich
// soil, slower in tired, half pace in winter except radishes) and counts a
// wet night toward prime; a dry bed takes half a day back. Frost pins a
// sprout still.
export function endDay(state) {
  if (state.yearOver) return state;
  const weather = WEATHER[weatherToday(state)];
  const season = seasonOfDay(state.day);
  // the finishing day's orders, counted before tomorrow's are rolled
  const ordersDone = (state.order && state.order.done ? 1 : 0) + (state.order2 && state.order2.done ? 1 : 0);
  for (const bed of state.beds) {
    bed.moisture = carryMoisture(bed, weather.moisture);
    if (!bed.crop) continue;
    const crop = bed.crop;
    if (bed.moisture > 0) {
      const stalled = weather.stallsSprouts && crop.growth < 1;
      if (!stalled) {
        crop.growth = Math.min(CROPS[crop.type].growDays, crop.growth + growthStepFor(bed, season));
        noteWetNight(crop, bed.moisture);
      }
    } else {
      crop.growth = Math.max(0, crop.growth - 0.5);
    }
  }
  const seasonBefore = season;
  state.day++;
  if (state.day > YEAR_DAYS) {
    state.yearOver = true;
    state.screen = 'year';
    state.banner = 'YEAR COMPLETE';
    state.bannerGold = true;
    state.daySummary = null;
  } else {
    // the day closes with a clean recap: what was harvested and earned
    // today, how many beds stay wet tonight, and tomorrow's forecast —
    // the overnight state the player plans the next morning from
    state.daySummary = {
      day: state.day - 1,
      harvested: state.harvested - state.dayStart.harvested,
      earned: state.earned - state.dayStart.earned,
      orders: ordersDone,
      wetBeds: wetBedsTonight(state),
      tomorrow: weatherToday(state),
    };
    state.dayStart = { harvested: state.harvested, earned: state.earned };
    state.order = rollOrder(state);
    state.order2 = rollSecondOrder(state);
    const s = seasonOfDay(state.day);
    const names = ['Spring', 'Summer', 'Autumn', 'Winter'];
    if (s !== seasonBefore) {
      const stars = CROPS.filter((c) => c.bonus === s).map((c) => c.name).join(' + ');
      state.banner = `${names[s].toUpperCase()} BEGINS — ${stars ? `${stars} pay x2` : 'radishes still grow'}`;
      state.bannerGold = true;
    } else {
      state.banner = `Day ${state.day} — ${names[s]} · ${WEATHER[weatherToday(state)].label}`;
      state.bannerGold = false;
    }
  }
  state.bannerT = 1;
  state.duskT = 1; // night falls over the garden, then morning returns
  return state;
}
