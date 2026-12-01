// garden.js — the soil itself: bed state, planting, watering, harvesting, and
// what one night does to every bed. Moisture is the memory of the garden: water
// poured today (or rain that fell) is still in the soil tomorrow, and a bed that
// dries out stalls the crop standing in it. This module never touches the DOM,
// so the full-year simulation can run it headlessly.

import { BED_COLS, BED_ROWS, CAN_CAPACITY, CROPS, DAYS_PER_SEASON, MAX_MOISTURE, START_COINS, START_SEEDS, WATER_AMOUNT, WEATHER, YEAR_DAYS } from './config.js';
import { makeRng, pickIndex, pickWeighted, randInt } from './random.js';

export function seasonOfDay(day) {
  return Math.min(3, Math.floor((day - 1) / DAYS_PER_SEASON));
}

export function rollWeatherYear(rng) {
  // One forecast per day plus one extra so "tomorrow" always exists. Winter
  // leans frosty, summer leans dry; the forecast is what makes watering a choice.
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
    beds.push({ moisture: 1, crop: null, pop: 0 });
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
    harvested: 0,
    bestSale: 0,
    can: CAN_CAPACITY,
    beds,
    weatherYear: rollWeatherYear(rng),
    order: null,
    tool: 'water',
    seedTool: 0,
    mouse: { x: 640, y: 300, down: false },
    banner: '',
    bannerT: 0,
    yearOver: false,
    shotFx: null,
  };
  state.order = rollOrder(state);
  return state;
}

export function weatherToday(state) {
  return state.weatherYear[Math.min(state.day, YEAR_DAYS) - 1];
}

export function weatherTomorrow(state) {
  return state.weatherYear[Math.min(state.day, YEAR_DAYS)];
}

export function rollOrder(state) {
  // A daily market order: 2–4 of one crop. Two days in three the market wants
  // what the season rewards, which pulls against planting for tomorrow's price.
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
  const qty = randInt(state.rng, 2, 4);
  return { crop, qty, done: false };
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

export function plantBed(state, index, type) {
  const bed = state.beds[index];
  if (bed.crop) return { ok: false, why: 'occupied' };
  if (state.seeds[type] <= 0) return { ok: false, why: 'no-seeds' };
  state.seeds[type]--;
  bed.crop = { type, growth: 0 };
  bed.pop = 1;
  return { ok: true };
}

export function waterBed(state, index) {
  const bed = state.beds[index];
  if (state.can <= 0) return { ok: false, why: 'can-empty' };
  if (bed.moisture >= MAX_MOISTURE) return { ok: false, why: 'soaked' };
  state.can--;
  bed.moisture = Math.min(MAX_MOISTURE, bed.moisture + WATER_AMOUNT);
  bed.pop = 1;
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
  bed.crop = null;
  bed.pop = 1;
  state.basket[type]++;
  state.harvested++;
  return { ok: true, type };
}

export function clearBed(state, index) {
  const bed = state.beds[index];
  if (!bed.crop) return { ok: false, why: 'empty' };
  bed.crop = null;
  bed.pop = 1;
  return { ok: true };
}

// One night in the garden: today's weather lands on the soil first, then every
// crop drinks what the soil holds. A wet bed grows a full day (half in winter,
// except radishes); a dry bed takes half a day back. Frost pins a sprout still.
export function endDay(state) {
  if (state.yearOver) return state;
  const weather = WEATHER[weatherToday(state)];
  const season = seasonOfDay(state.day);
  for (const bed of state.beds) {
    bed.moisture = Math.max(0, Math.min(MAX_MOISTURE, bed.moisture + weather.moisture));
    if (!bed.crop) continue;
    const crop = bed.crop;
    if (bed.moisture > 0) {
      const stalled = weather.stallsSprouts && crop.growth < 1;
      if (!stalled) {
        const step = season === 3 && crop.type !== 0 ? 0.5 : 1;
        crop.growth = Math.min(CROPS[crop.type].growDays, crop.growth + step);
      }
    } else {
      crop.growth = Math.max(0, crop.growth - 0.5);
    }
  }
  state.day++;
  if (state.day > YEAR_DAYS) {
    state.yearOver = true;
    state.screen = 'year';
    state.banner = 'YEAR COMPLETE';
  } else {
    state.order = rollOrder(state);
    const s = seasonOfDay(state.day);
    state.banner = `Day ${state.day} — ${['Spring', 'Summer', 'Autumn', 'Winter'][s]} · ${WEATHER[weatherToday(state)].label}`;
  }
  state.bannerT = 1;
  return state;
}
