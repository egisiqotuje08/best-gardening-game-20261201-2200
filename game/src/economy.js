// economy.js — coins and choices: what a crop is worth today (double in its
// star season, half again when it ripened prime), buying seed, selling the
// basket, and delivering the market order. The tension of the game lives
// here: sell now at today's price, or hold the basket for a star season
// that may never come before the year ends.

import { CROPS, GRADE_STEPS, ORDER_BONUS_RATE, SHOP_ITEMS } from './config.js';
import { canCapacity, seasonOfDay, selectedBedIndex } from './garden.js';
import { compostSoil, primePriceOf } from './soil.js';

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

// The garden shop: one purchase per click, paid in coins. Compost is
// repeatable and lands on the selected bed at once; the Big Can and the
// Beehive are bought once and stay owned for the year.
export function buyShopItem(state, id) {
  const item = SHOP_ITEMS.find((s) => s.id === id);
  if (!item) return { ok: false, why: 'no-item' };
  if (id === 'bigCan' && state.shop.bigCan) return { ok: false, why: 'owned' };
  if (id === 'beehive' && state.shop.beehive) return { ok: false, why: 'owned' };
  if (state.coins < item.cost) return { ok: false, why: 'no-coins' };
  state.coins -= item.cost;
  if (id === 'compost') {
    const bedIndex = selectedBedIndex(state);
    const soil = compostSoil(state.beds[bedIndex]);
    state.shop.compost++;
    state.lastBed = bedIndex;
    return { ok: true, id, bedIndex, soil, compost: state.shop.compost };
  }
  if (id === 'bigCan') {
    state.shop.bigCan = true;
    state.can = canCapacity(state); // the new can arrives full
    return { ok: true, id, capacity: state.can };
  }
  state.shop.beehive = true;
  return { ok: true, id };
}

export function shopOwned(state, id) {
  if (id === 'bigCan') return state.shop.bigCan;
  if (id === 'beehive') return state.shop.beehive;
  return false;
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

export function orderBonusFor(state, order) {
  if (!order) return 0;
  return Math.round(ORDER_BONUS_RATE * order.qty * priceOf(state, order.crop));
}

export function orderPayFor(state, order) {
  if (!order) return 0;
  return order.qty * priceOf(state, order.crop) + orderBonusFor(state, order);
}

export function orderBonus(state) {
  return orderBonusFor(state, state.order);
}

export function orderPay(state) {
  return orderPayFor(state, state.order);
}

export function canDeliverOrder(state, order) {
  return Boolean(order && !order.done && basketOfType(state, order.crop) >= order.qty);
}

// Either of the day's two orders can be delivered; the deliver button
// serves the main order first, then the smaller second order.
export function canDeliver(state) {
  return canDeliverOrder(state, state.order) || canDeliverOrder(state, state.order2);
}

export function deliverOrderFor(state, order) {
  if (!canDeliverOrder(state, order)) return { ok: false, why: 'short' };
  const pay = orderPayFor(state, order);
  // the market takes ordinary crops first; primes stay for the better sale
  let need = order.qty;
  const fromBasket = Math.min(state.basket[order.crop], need);
  state.basket[order.crop] -= fromBasket;
  need -= fromBasket;
  if (need > 0) state.primeBasket[order.crop] -= need;
  order.done = true;
  state.ordersDelivered = (state.ordersDelivered || 0) + 1;
  state.coins += pay;
  state.earned += pay;
  state.bestSale = Math.max(state.bestSale, pay);
  return { ok: true, value: pay, crop: order.crop };
}

export function deliverOrder(state) {
  if (canDeliverOrder(state, state.order)) return deliverOrderFor(state, state.order);
  return deliverOrderFor(state, state.order2);
}

export function gradeOf(earned) {
  for (const [min, letter] of GRADE_STEPS) {
    if (earned >= min) return letter;
  }
  return 'D';
}
