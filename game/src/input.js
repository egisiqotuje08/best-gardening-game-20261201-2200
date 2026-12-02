// input.js — mouse and keyboard become garden actions. A click answers in
// the same frame: the bed pops, droplets or sparkles fly, a label floats
// up, and the sound lands with the picture. Planting announces the soil it
// found, harvesting a prime crop bursts gold. Hit-tests use the rectangles
// render.js exports, so a button is clickable exactly where it is drawn.

import { BED_COLS, CROPS, MAX_MOISTURE, SHOP_ITEMS, WEATHER, bedRect, isGlasshouseBed } from './config.js';
import { clearBed, endDay, harvestBed, isRipe, plantBed, refillCan, seasonOfDay, waterBed, weatherToday } from './garden.js';
import { buySeed, buyShopItem, deliverOrder, sellBasket } from './economy.js';
import { growthStepFor } from './soil.js';
import { addFloat, spawnDroplets, spawnPetalBurst, spawnPrimeSparkles, spawnSoilPuff, spawnSparkles, spawnSplashRing } from './fx.js';
import { deliverRect, playAgainRect, pouchBuyRect, pouchRowRect, sellRect, shopBuyRect, sleepRect, startButtonRect, toolbarButtons } from './render.js';
import { ensureAudio, sfxClick, sfxCoin, sfxDay, sfxError, sfxHarvest, sfxOrder, sfxPlant, sfxPrime, sfxRefill, sfxSeason, sfxWater } from './audio.js';

function inside(r, x, y) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export function bedIndexAt(x, y) {
  for (let i = 0; i < BED_COLS * 3; i++) {
    if (inside(bedRect(i), x, y)) return i;
  }
  return -1;
}

function bedCenter(index) {
  const r = bedRect(index);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

export function applyToolToBed(state, fx, index) {
  const c = bedCenter(index);
  // every label floats just above the bed's top edge, clear of the bed's
  // own tags and of the gardener standing on the path below it
  const fy = bedRect(index).y - 20;
  if (state.tool === 'seed') {
    const res = plantBed(state, index, state.seedTool);
    if (res.ok) {
      spawnSoilPuff(fx, c.x, c.y + 18);
      const soilNote = res.soil === 'rich' ? ' · RICH soil +50%' : res.soil === 'tired' ? ' · TIRED soil — rotate!' : '';
      addFloat(fx, c.x, fy, `Planted ${CROPS[state.seedTool].name}${soilNote}`, res.soil === 'tired' ? '#ffd9a8' : '#d9f2c2', soilNote ? 17 : 19);
      sfxPlant();
    } else if (res.why === 'no-seeds') {
      addFloat(fx, c.x, fy, 'No seeds — buy in the pouch', '#ffd9a8');
      sfxError();
    } else {
      addFloat(fx, c.x, fy, 'Bed occupied', '#ffd9a8');
      sfxError();
    }
    return res;
  }
  if (state.tool === 'water') {
    const res = waterBed(state, index);
    if (res.ok) {
      spawnDroplets(fx, c.x + 11, c.y + 6, 14);
      spawnSplashRing(fx, c.x + 11, c.y + 24);
      const primePace = state.beds[index].moisture >= 3;
      // the float rides above the can in the path gap, clear of
      // every bed sign: beds carry no text to collide with
      addFloat(fx, bedRect(index).x + 150, Math.max(112, bedRect(index).y - 36), primePace ? 'Watered +2 · prime pace' : 'Watered +2', '#bde8ff', primePace ? 19 : 22);
      sfxWater();
    } else if (res.why === 'can-empty') {
      addFloat(fx, c.x, fy, 'Can empty — refill (F)', '#ffd9a8');
      sfxError();
    } else {
      addFloat(fx, c.x, fy, 'Soil soaked', '#bde8ff');
      sfxClick();
    }
    return res;
  }
  if (state.tool === 'harvest') {
    const res = harvestBed(state, index);
    if (res.ok) {
      if (res.prime) {
        spawnPrimeSparkles(fx, c.x, c.y - 12, 20);
        spawnPetalBurst(fx, c.x, c.y - 4, 9);
        addFloat(fx, c.x, fy, `+1 ★ PRIME ${CROPS[res.type].name} x1.5`, '#ffec9e', 20);
        sfxPrime();
      } else {
        spawnSparkles(fx, c.x, c.y - 10, 14);
        spawnPetalBurst(fx, c.x, c.y - 4, 9);
        addFloat(fx, c.x, fy, `+1 ${CROPS[res.type].name}`, '#ffec9e');
        sfxHarvest();
      }
    } else {
      addFloat(fx, c.x, fy, 'Not ripe yet', '#ffd9a8');
      sfxError();
    }
    return res;
  }
  if (state.tool === 'clear') {
    const res = clearBed(state, index);
    if (res.ok) {
      spawnSoilPuff(fx, c.x, c.y + 14);
      addFloat(fx, c.x, fy, 'Cleared', '#e8ddc8');
      sfxClick();
    }
    return res;
  }
  return { ok: false };
}

export function doSell(state, fx) {
  const res = sellBasket(state);
  if (res.ok) {
    // the sale celebrates over the market cart, clear of sidebar text
    addFloat(fx, 800, 528, res.primes > 0 ? `Sold +${res.value} (★${res.primes} prime)` : `Sold +${res.value}`, '#ffec9e');
    spawnSparkles(fx, 800, 560, 12);
    sfxCoin();
  } else {
    sfxError();
  }
  return res;
}

export function doDeliver(state, fx) {
  const res = deliverOrder(state);
  if (res.ok) {
    addFloat(fx, 800, 528, `ORDER +${res.value}`, '#ffec9e');
    spawnSparkles(fx, 800, 560, 16);
    sfxOrder();
  } else {
    sfxError();
  }
  return res;
}

export function doEndDay(state) {
  // the night in three numbers, counted before the soil changes:
  // who will drink and grow, who ripens by morning, who stands ready
  const weather = WEATHER[weatherToday(state)];
  const season = seasonOfDay(state.day);
  let grew = 0;
  let ripeTomorrow = 0;
  state.beds.forEach((bed, index) => {
    if (!bed.crop) return;
    const after = Math.max(0, Math.min(MAX_MOISTURE, bed.moisture + weather.moisture));
    const stalled = weather.stallsSprouts && bed.crop.growth < 1;
    if (after > 0 && !stalled) {
      grew++;
      if (!isRipe(bed.crop) && bed.crop.growth + growthStepFor(bed, season, isGlasshouseBed(index)) >= CROPS[bed.crop.type].growDays) ripeTomorrow++;
    }
  });
  const endedDay = state.day;
  endDay(state);
  if (!state.yearOver) {
    state.nightSummary = {
      day: endedDay,
      grew,
      ripeTomorrow,
      ripeReady: state.beds.filter((b) => isRipe(b.crop)).length,
    };
  }
  // a season turning gets the brighter jingle; an ordinary night the soft one
  if (state.bannerGold) sfxSeason();
  else sfxDay();
}

export function handleClick(state, fx, x, y, hooks) {
  ensureAudio();
  if (state.screen === 'title') {
    if (inside(startButtonRect(), x, y)) {
      state.screen = 'play';
      sfxClick();
    }
    return;
  }
  if (state.screen === 'year') {
    if (inside(playAgainRect(), x, y)) hooks.restart();
    return;
  }
  // the night card holds the garden until Sleep opens the morning
  if (state.nightSummary) {
    if (inside(sleepRect(), x, y)) {
      state.nightSummary = null;
      sfxClick();
    }
    return;
  }
  // pouch: buy buttons first, then the row selects the seed tool
  for (let i = 0; i < CROPS.length; i++) {
    if (inside(pouchBuyRect(i), x, y)) {
      const res = buySeed(state, i);
      if (res.ok) {
        addFloat(fx, pouchBuyRect(i).x + 33, pouchBuyRect(i).y - 8, `+1 ${CROPS[i].name} seed`, '#d9f2c2');
        sfxCoin();
      } else sfxError();
      return;
    }
    if (inside(pouchRowRect(i), x, y)) {
      state.tool = 'seed';
      state.seedTool = i;
      sfxClick();
      return;
    }
  }
  // garden shop: each BUY button buys its item on the spot
  for (let i = 0; i < SHOP_ITEMS.length; i++) {
    if (!inside(shopBuyRect(i), x, y)) continue;
    const item = SHOP_ITEMS[i];
    const res = buyShopItem(state, item.id);
    const bx = shopBuyRect(i).x + 29;
    const by = shopBuyRect(i).y - 10;
    if (res.ok) {
      if (item.id === 'compost') {
        const c = bedCenter(res.bedIndex);
        spawnSoilPuff(fx, c.x, c.y + 14);
        addFloat(fx, c.x, bedRect(res.bedIndex).y - 20, `Compost ×${res.compost} — soil ${res.soil.toUpperCase()}`, '#ffe9a8', 17);
      } else if (item.id === 'bigCan') {
        addFloat(fx, bx, by, `Big Can — holds ${res.capacity}`, '#bde8ff');
      } else {
        addFloat(fx, bx, by, 'Beehive OWNED — bees at work', '#ffec9e', 17);
        spawnSparkles(fx, 648, 120, 12);
      }
      sfxCoin();
    } else if (res.why === 'owned') {
      addFloat(fx, bx, by, 'Already owned', '#d9f2c2');
      sfxClick();
    } else {
      addFloat(fx, bx, by, 'Not enough coins', '#ffd9a8');
      sfxError();
    }
    return;
  }
  if (inside(sellRect(), x, y)) {
    doSell(state, fx);
    return;
  }
  if (inside(deliverRect(), x, y)) {
    doDeliver(state, fx);
    return;
  }
  for (const b of toolbarButtons()) {
    if (!inside(b, x, y)) continue;
    if (b.id === 'refill') {
      refillCan(state);
      addFloat(fx, b.x + b.w / 2, b.y - 10, 'Can refilled', '#bde8ff');
      sfxRefill();
    } else if (b.id === 'endday') {
      doEndDay(state);
    } else if (b.id.startsWith('seed')) {
      state.tool = 'seed';
      state.seedTool = Number(b.id.slice(4));
      sfxClick();
    } else {
      state.tool = b.id;
      sfxClick();
    }
    return;
  }
  const bed = bedIndexAt(x, y);
  if (bed >= 0) applyToolToBed(state, fx, bed);
}

export function handleKey(state, fx, key, hooks) {
  if (state.screen === 'title') {
    if (key === 'Enter' || key === ' ') {
      state.screen = 'play';
      sfxClick();
    }
    return;
  }
  if (state.screen === 'year') {
    if (key === 'r' || key === 'R' || key === 'Enter') hooks.restart();
    return;
  }
  if (state.nightSummary) {
    if (key === 'Enter' || key === ' ' || key.toLowerCase() === 'e') {
      state.nightSummary = null;
      sfxClick();
    } else if (key.toLowerCase() === 'r') hooks.restart();
    return;
  }
  const k = key.toLowerCase();
  if (k >= '1' && k <= '4') {
    state.tool = 'seed';
    state.seedTool = Number(k) - 1;
  } else if (k === '5') state.tool = 'water';
  else if (k === '6') state.tool = 'harvest';
  else if (k === '7') state.tool = 'clear';
  else if (k === 'e') doEndDay(state);
  else if (k === 's') doSell(state, fx);
  else if (k === 'd') doDeliver(state, fx);
  else if (k === 'f') {
    refillCan(state);
    sfxWater();
  } else if (k === 'r') hooks.restart();
}
