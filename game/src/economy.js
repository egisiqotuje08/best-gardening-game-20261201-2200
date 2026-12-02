// economy.js — coins and choices: what a crop is worth today (double in its
// star season, half again when it ripened prime), buying seed, selling the
// basket, and delivering the market order. The tension of the game lives
// here: sell now at today's price, or hold the basket for a star season
// that may never come before the year ends.

import { CROPS, GRADE_STEPS, ORDER_BONUS_RATE } from './config.js';
import { seasonOfDay } from './garden.js';
import { primePriceOf } from './soil.js';

export function priceOf(state, type) {
  const crop = CROPS[type];
  return seasonOfDay(state.day) === crop.bonus ? crop.price * 2 : crop.price;
}

export function primePriceToday(state, type) {
  return primePriceOf(priceOf(state, type));
}

export function isStarSeason(state, type) {
  return seasonOfDay(state.day) === CROPS[type].bonus;
}

export function basketValue(state) {
  let total = 0;
  for (let t = 0; t < CROPS.length; t++) {
    total += state.basket[t] * priceOf(state, t);
    total += state.primeBasket[t] * primePriceToday(state, t);
  }
  return total;
}

export function basketCount(state) {
  return state.basket.reduce((a, b) => a + b, 0) + state.primeBasket.reduce((a, b) => a + b, 0);
}

// What the prime half of the basket alone is worth today: the number that
// makes deep watering show up in coins, not just in sparkles.
export function primeValueInBasket(state) {
  let total = 0;
  for (let t = 0; t < CROPS.length; t++) total += state.primeBasket[t] * primePriceToday(state, t);
  return total;
}

export function basketOfType(state, type) {
  return state.basket[type] + state.primeBasket[type];
}

export function buySeed(state, type) {
  const cost = CROPS[type].seedCost;
  if (state.coins < cost) return { ok: false, why: 'no-coins' };
  state.coins -= cost;
  state.seeds[type]++;
  return { ok: true };
}

export function sellBasket(state) {
  const value = basketValue(state);
  if (value <= 0) return { ok: false, why: 'empty-basket', value: 0 };
  const primes = state.primeBasket.reduce((a, b) => a + b, 0);
  state.coins += value;
  state.earned += value;
  state.primesSold += primes;
  state.bestSale = Math.max(state.bestSale, value);
  state.basket = [0, 0, 0, 0];
  state.primeBasket = [0, 0, 0, 0];
  return { ok: true, value, primes };
}

export function orderBonus(state) {
  if (!state.order) return 0;
  return Math.round(ORDER_BONUS_RATE * state.order.qty * priceOf(state, state.order.crop));
}

export function orderPay(state) {
  if (!state.order) return 0;
  return state.order.qty * priceOf(state, state.order.crop) + orderBonus(state);
}

export function canDeliver(state) {
  return Boolean(state.order && !state.order.done && basketOfType(state, state.order.crop) >= state.order.qty);
}

export function deliverOrder(state) {
  if (!canDeliver(state)) return { ok: false, why: 'short' };
  const pay = orderPay(state);
  // the market takes ordinary crops first; primes stay for the better sale
  let need = state.order.qty;
  const fromBasket = Math.min(state.basket[state.order.crop], need);
  state.basket[state.order.crop] -= fromBasket;
  need -= fromBasket;
  if (need > 0) state.primeBasket[state.order.crop] -= need;
  state.order.done = true;
  state.coins += pay;
  state.earned += pay;
  state.bestSale = Math.max(state.bestSale, pay);
  return { ok: true, value: pay };
}

export function gradeOf(earned) {
  for (const [min, letter] of GRADE_STEPS) {
    if (earned >= min) return letter;
  }
  return 'D';
}
