// soil.js — the memory under the garden: crop families, soil rotation, and
// the prime harvest. A bed remembers the family it last fed. Plant a
// different family and the soil is RICH, growing its crop half again as
// fast; repeat the family and the soil is TIRED, growing at half speed.
// A crop that spends nearly every night in properly wet soil ripens PRIME
// and sells for half again its price. Pure rules, no DOM: garden.js calls
// these at planting, at harvest, and through every night.

import { CROPS, PRIME_PRICE_FACTOR, PRIME_WET_MOISTURE, RICH_GROWTH_FACTOR, TIRED_GROWTH_FACTOR } from './config.js';

export function familyOf(type) {
  return CROPS[type].family;
}

// The soil a bed offers a crop planted today: 'rich' when the family
// rotates, 'tired' when it repeats, 'fresh' when the bed has fed nothing.
export function soilStateFor(bed, type) {
  if (bed.lastFamily < 0) return 'fresh';
  return familyOf(type) !== bed.lastFamily ? 'rich' : 'tired';
}

export function soilGrowthFactor(soil) {
  if (soil === 'rich') return RICH_GROWTH_FACTOR;
  if (soil === 'tired') return TIRED_GROWTH_FACTOR;
  return 1;
}

// The season gate on one crop: winter halves the growth pace of
// everything but radishes, and the crop's star season doubles its
// price. Sowing is never refused — the gate is what makes timing a
// choice: plantable now, but winter-gated crops crawl until spring.
export function seasonGate(type, season) {
  return {
    pace: season === 3 && type !== 0 ? 0.5 : 1,
    star: CROPS[type].bonus === season,
  };
}

// One night of growth for a crop standing in wet soil: the season gate
// sets the pace, the soil bends it.
export function growthStepFor(bed, season) {
  return seasonGate(bed.crop.type, season).pace * soilGrowthFactor(bed.soil);
}

// A night counts toward prime when the soil the crop drinks from is at
// PRIME_WET_MOISTURE or wetter after the weather has landed.
export function noteWetNight(crop, moisture) {
  if (moisture >= PRIME_WET_MOISTURE) crop.wetNights++;
}

// Prime needs nearly every night wet: all but one of the crop's nights.
export function primeNightsNeeded(type) {
  return Math.max(1, CROPS[type].growDays - 1);
}

export function isPrime(crop) {
  if (!crop) return false;
  return crop.wetNights >= primeNightsNeeded(crop.type);
}

export function primePriceOf(price) {
  return Math.round(price * PRIME_PRICE_FACTOR);
}

// How close a standing crop is to prime, 0..1, for the growth-bar tick:
// the player can see one more wet night is worth real coins.
export function primeProgress(crop) {
  if (!crop) return 0;
  return Math.min(1, crop.wetNights / primeNightsNeeded(crop.type));
}

export function soilBadgeText(soil) {
  if (soil === 'rich') return 'RICH SOIL +50%';
  if (soil === 'tired') return 'TIRED SOIL';
  return '';
}
