// garden.js — the soil itself: bed state, planting, watering, harvesting,
// and what one night does to every bed. Moisture is the memory of the
// garden: water poured today (or rain that fell) is still in the soil
// tomorrow, and a bed that dries out stalls the crop standing in it. The
// soil also remembers families (soil.js): rotate them and beds grow rich,
// repeat them and beds tire; crops kept properly wet ripen prime. This
// module never touches the DOM, so the full-year simulation runs headlessly.

import { BED_COLS, BED_ROWS, BIG_CAN_CAPACITY, CAN_CAPACITY, CROPS, DAYS_PER_SEASON, MAX_MOISTURE, START_COINS, START_SEEDS, WATER_AMOUNT, WEATHER, YEAR_DAYS, bedRect, isGlasshouseBed, isPollinationBed } from './config.js';
import { makeRng, pickIndex, pickWeighted, randInt } from './random.js';
import { familyOf, growthStepFor, isPrime, noteWetNight, soilStateFor } from './soil.js';

export function seasonOfDay(day) {
  return Math.min(3, Math.floor((day - 1) / DAYS_PER_SEASON));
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
    beds.push({ moisture: 1, crop: null, pop: 0, lastFamily: -1, soil: 'fresh', composted: false });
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
    // garden shop ownership: compost bought so far, and the two one-time
    // upgrades. The shop strip in the dock reads this state directly.
    shop: { compost: 0, bigCan: false, beehive: false },
    beds,
    weatherYear: rollWeatherYear(rng),
    order: null,
    order2: null,
    tool: 'water',
    seedTool: 0,
    mouse: { x: 640, y: 300, down: false },
    banner: '',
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
    // the overnight day-end summary: totals snapshot at each day's start,
    // so End Day can report exactly what today earned, harvested and
    // delivered. daySummary is null while the player is gardening.
    ordersDelivered: 0,
    dayStartEarned: 0,
    dayStartHarvested: 0,
    dayStartOrders: 0,
    daySummary: null,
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

// The forecast two days out, for the header's mini forecast. The year
// table holds one extra day, so day+2 clamps to it on the year's last day.
export function weatherDayAfter(state) {
  return state.weatherYear[Math.min(state.day + 1, state.weatherYear.length - 1)];
}

// How much the watering can holds: six pours, nine with the Big Can.
export function canCapacity(state) {
  return state.shop && state.shop.bigCan ? BIG_CAN_CAPACITY : CAN_CAPACITY;
}

// The bed the player is working on: the bed under the cursor when there
// is one, otherwise the last bed acted on. Compost lands here.
export function selectedBedIndex(state) {
  for (let i = 0; i < BED_COLS * BED_ROWS; i++) {
    const r = bedRect(i);
    if (state.mouse.x >= r.x && state.mouse.x <= r.x + r.w && state.mouse.y >= r.y && state.mouse.y <= r.y + r.h) return i;
  }
  return state.lastBed ?? 8;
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
  bed.composted = false; // the planting spends the banked compost
  bed.crop = { type, growth: 0, wetNights: 0, pollinated: false };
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
  state.can = canCapacity(state);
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
  const endedDay = state.day;
  const weather = WEATHER[weatherToday(state)];
  const season = seasonOfDay(state.day);
  state.beds.forEach((bed, index) => {
    bed.moisture = Math.max(0, Math.min(MAX_MOISTURE, bed.moisture + weather.moisture));
    if (!bed.crop) return;
    const crop = bed.crop;
    if (bed.moisture > 0) {
      const stalled = weather.stallsSprouts && crop.growth < 1;
      if (!stalled) {
        crop.growth = Math.min(CROPS[crop.type].growDays, crop.growth + growthStepFor(bed, season, isGlasshouseBed(index)));
        noteWetNight(crop, bed.moisture);
      }
    } else {
      crop.growth = Math.max(0, crop.growth - 0.5);
    }
    // bees work the flowers: a flowering crop within range of an owned
    // hive is pollinated tonight and needs one wet night fewer for prime
    if (state.shop.beehive && isPollinationBed(index) && growthStage(crop) >= 3) {
      crop.pollinated = true;
    }
  });
  const seasonBefore = season;
  state.day++;
  if (state.day > YEAR_DAYS) {
    state.yearOver = true;
    state.screen = 'year';
    state.banner = 'YEAR COMPLETE';
    state.bannerGold = true;
  } else {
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
  if (!state.yearOver) {
    // the clean overnight summary: what today brought in, and what
    // tomorrow asks for — weather and the season's star crops
    const s2 = seasonOfDay(state.day);
    state.daySummary = {
      day: endedDay,
      nextDay: state.day,
      earned: state.earned - state.dayStartEarned,
      harvested: state.harvested - state.dayStartHarvested,
      orders: state.ordersDelivered - state.dayStartOrders,
      weather: WEATHER[weatherToday(state)].label,
      season: ['Spring', 'Summer', 'Autumn', 'Winter'][s2],
      stars: CROPS.filter((c) => c.bonus === s2).map((c) => c.name.split(' ').pop()).join(' + '),
    };
  } else {
    state.daySummary = null;
  }
  state.dayStartEarned = state.earned;
  state.dayStartHarvested = state.harvested;
  state.dayStartOrders = state.ordersDelivered;
  return state;
}
