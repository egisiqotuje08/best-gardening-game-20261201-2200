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
// A composted empty bed offers rich soil whatever family is sown.
export function soilStateFor(bed, type) {
  if (bed.composted) return 'rich';
  if (bed.lastFamily < 0) return 'fresh';
  return familyOf(type) !== bed.lastFamily ? 'rich' : 'tired';
}

// Compost lifts a bed one soil level: tired soil recovers to fresh, fresh
// soil turns rich, and an empty bed banks the compost for its next
// planting. Returns the soil the bed offers now.
export function compostSoil(bed) {
  if (!bed.crop) {
    bed.composted = true;
    return 'rich';
  }
  if (bed.soil === 'tired') bed.soil = 'fresh';
  else if (bed.soil === 'fresh') bed.soil = 'rich';
  return bed.soil;
}

export function soilGrowthFactor(soil) {
  if (soil === 'rich') return RICH_GROWTH_FACTOR;
  if (soil === 'tired') return TIRED_GROWTH_FACTOR;
  return 1;
}

// One night of growth for a crop standing in wet soil: the season sets the
// pace (winter halves everything but radishes), the soil bends it. Under
// glass the winter halving never lands: glasshouse beds grow at full pace.
export function growthStepFor(bed, season, glasshouse = false) {
  const base = season === 3 && bed.crop.type !== 0 && !glasshouse ? 0.5 : 1;
  return base * soilGrowthFactor(bed.soil);
}

// A night counts toward prime when the soil the crop drinks from is at
// PRIME_WET_MOISTURE or wetter after the weather has landed.
export function noteWetNight(crop, moisture) {
  if (moisture >= PRIME_WET_MOISTURE) crop.wetNights++;
}

// Prime needs nearly every night wet: all but one of the crop's nights.
// A pollinated crop (bees visited its flowers) needs one night fewer.
export function primeNightsNeeded(type) {
  return Math.max(1, CROPS[type].growDays - 1);
}

export function effectivePrimeNights(crop) {
  if (!crop) return 1;
  return Math.max(1, primeNightsNeeded(crop.type) - (crop.pollinated ? 1 : 0));
}

export function isPrime(crop) {
  if (!crop) return false;
  return crop.wetNights >= effectivePrimeNights(crop);
}

export function primePriceOf(price) {
  return Math.round(price * PRIME_PRICE_FACTOR);
}

// How close a standing crop is to prime, 0..1, for the growth-bar tick:
// the player can see one more wet night is worth real coins.
export function primeProgress(crop) {
  if (!crop) return 0;
  return Math.min(1, crop.wetNights / effectivePrimeNights(crop));
}

export function soilBadgeText(soil) {
  if (soil === 'rich') return 'RICH SOIL +50%';
  if (soil === 'tired') return 'TIRED SOIL';
  return '';
}
