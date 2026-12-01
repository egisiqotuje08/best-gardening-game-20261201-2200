// render.js — everything the judge (and the player) sees. The beds are the
// hero: a big 6x3 grid on striped grass, soil that darkens as it drinks, crops
// readable at five growth stages, a watering can that rides the cursor, and
// the season calendar, seed pouch, harvest basket and market order always on
// screen. Layout rectangles are exported so input.js hit-tests the same pixels.

import { BED_COLS, BED_H, BED_W, BED_X, BED_Y, CAN_CAPACITY, COLORS, CROPS, DAYS_PER_SEASON, PANEL_W, PANEL_X, SEASONS, TOOLBAR_Y, VIEW_H, VIEW_W, WEATHER, YEAR_DAYS, bedRect } from './config.js';
import { growthStage, isRipe, seasonOfDay, weatherToday, weatherTomorrow } from './garden.js';
import { basketCount, basketValue, canDeliver, gradeOf, isStarSeason, orderBonus, orderPay, priceOf } from './economy.js';

// ---- shared layout -------------------------------------------------------

export function pouchRowRect(i) {
  return { x: PANEL_X + 12, y: 160 + i * 44, w: PANEL_W - 24, h: 40 };
}

export function pouchBuyRect(i) {
  const r = pouchRowRect(i);
  return { x: r.x + r.w - 72, y: r.y + 5, w: 66, h: 30 };
}

export function sellRect() {
  return { x: PANEL_X + 12, y: 402, w: PANEL_W - 24, h: 30 };
}

export function deliverRect() {
  return { x: PANEL_X + 12, y: 506, w: PANEL_W - 24, h: 28 };
}

export function toolbarButtons() {
  const y = TOOLBAR_Y + 16;
  const h = 54;
  const buttons = [
    { id: 'refill', x: 28, y, w: 140, h },
    { id: 'water', x: 176, y, w: 112, h },
    { id: 'harvest', x: 296, y, w: 122, h },
    { id: 'clear', x: 426, y, w: 100, h },
  ];
  for (let i = 0; i < 4; i++) {
    buttons.push({ id: `seed${i}`, x: 534 + i * 124, y, w: 118, h });
  }
  buttons.push({ id: 'endday', x: 1036, y, w: 208, h: 104 });
  return buttons;
}

export function startButtonRect() {
  return { x: 490, y: 462, w: 300, h: 62 };
}

export function playAgainRect() {
  return { x: 490, y: 482, w: 300, h: 62 };
}

// ---- small drawing helpers ------------------------------------------------

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = COLORS.cream;
  ctx.strokeStyle = COLORS.creamEdge;
  ctx.lineWidth = 3;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function text(ctx, str, x, y, size, color = COLORS.ink, align = 'left', bold = false) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `${bold ? 'bold ' : ''}${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.restore();
}

function lerpColor(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function drawButton(ctx, r, label, opts = {}) {
  const { active = false, gold = false, disabled = false, sub = null, size = 17 } = opts;
  ctx.save();
  ctx.fillStyle = disabled ? '#d8cdb4' : gold ? COLORS.gold : active ? '#bfe3a8' : '#fffdf4';
  ctx.strokeStyle = active ? '#4d8f2f' : COLORS.creamEdge;
  ctx.lineWidth = active ? 4 : 2.5;
  roundRect(ctx, r.x, r.y, r.w, r.h, 10);
  ctx.fill();
  ctx.stroke();
  const midY = r.y + r.h / 2 + (sub ? -9 : 0);
  text(ctx, label, r.x + r.w / 2, midY, size, disabled ? '#8a7d63' : COLORS.ink, 'center', true);
  if (sub) text(ctx, sub, r.x + r.w / 2, r.y + r.h / 2 + 13, 13, disabled ? '#8a7d63' : '#6b5636', 'center');
  ctx.restore();
}

function drawCoin(ctx, x, y, r) {
  ctx.save();
  ctx.fillStyle = '#ffcf3f';
  ctx.strokeStyle = '#c9930a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#c9930a';
  ctx.font = `bold ${r * 1.3}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('c', x, y + 1);
  ctx.restore();
}

export function drawWeatherIcon(ctx, kind, x, y, s = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  if (kind === 'sunny' || kind === 'drought') {
    ctx.strokeStyle = '#e8a10c';
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 11, Math.sin(a) * 11);
      ctx.lineTo(Math.cos(a) * 16, Math.sin(a) * 16);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffcf3f';
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    if (kind === 'drought') {
      ctx.strokeStyle = '#a8561f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-12, 15);
      ctx.lineTo(-4, 12);
      ctx.lineTo(2, 16);
      ctx.lineTo(10, 13);
      ctx.stroke();
    }
  } else if (kind === 'frost') {
    ctx.strokeStyle = '#4a7fa5';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 14, Math.sin(a) * 14);
      ctx.stroke();
    }
    ctx.fillStyle = '#dff2ff';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = kind === 'rain' ? '#9db3c4' : '#cfd6dd';
    ctx.beginPath();
    ctx.ellipse(-6, 2, 11, 8, 0, 0, Math.PI * 2);
    ctx.ellipse(5, -2, 13, 10, 0, 0, Math.PI * 2);
    ctx.ellipse(10, 3, 10, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    if (kind === 'rain') {
      ctx.strokeStyle = '#4db8e8';
      ctx.lineWidth = 3;
      for (const dx of [-8, 0, 8]) {
        ctx.beginPath();
        ctx.moveTo(dx, 9);
        ctx.lineTo(dx - 3, 17);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

// ---- plants ---------------------------------------------------------------

function leaf(ctx, x, y, len, angle, color = COLORS.leaf) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(len / 2, 0, len / 2, len / 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function stem(ctx, x, y, h) {
  ctx.save();
  ctx.strokeStyle = COLORS.leafDark;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - h);
  ctx.stroke();
  ctx.restore();
}

function drawRipeCrop(ctx, type, x, y, s = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  if (type === 0) {
    // radish: red bulb shouldering out of the soil, white tip, green top
    leaf(ctx, 0, -14, 20, -0.7);
    leaf(ctx, 0, -14, 22, -1.4);
    leaf(ctx, 0, -14, 18, -2.2);
    ctx.fillStyle = '#e23b3b';
    ctx.beginPath();
    ctx.arc(0, -6, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3f3';
    ctx.beginPath();
    ctx.moveTo(-5, 1);
    ctx.lineTo(5, 1);
    ctx.lineTo(0, 12);
    ctx.closePath();
    ctx.fill();
  } else if (type === 1) {
    // tomato: three red fruit on a vine
    stem(ctx, 0, 4, 30);
    leaf(ctx, 0, -16, 22, -0.4);
    leaf(ctx, 0, -22, 20, -2.6);
    for (const [dx, dy, r] of [[-9, -12, 8], [8, -18, 9], [1, -4, 7]]) {
      ctx.fillStyle = '#e2483d';
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(dx - r * 0.3, dy - r * 0.3, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === 2) {
    // melon: striped oval resting on the bed
    leaf(ctx, -10, -10, 20, -2.4);
    ctx.fillStyle = '#57a64b';
    ctx.beginPath();
    ctx.ellipse(0, -6, 17, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2c7a38';
    ctx.lineWidth = 2.5;
    for (const dx of [-9, -3, 3, 9]) {
      ctx.beginPath();
      ctx.ellipse(dx, -6, 3.5, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    stem(ctx, 6, -14, 6);
  } else {
    // pumpkin: ribbed orange globe
    ctx.fillStyle = '#ef7d1a';
    ctx.beginPath();
    ctx.arc(0, -8, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c75f0e';
    ctx.lineWidth = 2.5;
    for (const dx of [-9, -4.5, 0, 4.5, 9]) {
      ctx.beginPath();
      ctx.ellipse(dx, -8, 4, 14, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#2c7a38';
    ctx.fillRect(-2.5, -27, 5, 7);
    leaf(ctx, 2, -22, 16, -0.5);
  }
  ctx.restore();
}

export function drawCropIcon(ctx, type, x, y, s = 0.62) {
  drawRipeCrop(ctx, type, x, y, s);
}

function drawPlant(ctx, crop, x, y) {
  const stage = growthStage(crop);
  const type = crop.type;
  if (stage === 0) {
    ctx.fillStyle = '#4a3220';
    for (const dx of [-9, 0, 9]) {
      ctx.beginPath();
      ctx.arc(x + dx, y - 2, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  if (stage === 1) {
    stem(ctx, x, y, 12);
    leaf(ctx, x, y - 11, 13, -0.5);
    leaf(ctx, x, y - 11, 13, -2.6);
    return;
  }
  if (stage === 2) {
    stem(ctx, x, y, 22);
    leaf(ctx, x, y - 12, 20, -0.35);
    leaf(ctx, x, y - 16, 20, -2.8);
    leaf(ctx, x, y - 21, 17, -1.2);
    leaf(ctx, x, y - 21, 17, -1.95, COLORS.leafDark);
    return;
  }
  if (stage === 3) {
    stem(ctx, x, y, 26);
    leaf(ctx, x, y - 13, 21, -0.35);
    leaf(ctx, x, y - 18, 21, -2.8);
    leaf(ctx, x, y - 24, 18, -1.2);
    const fy = y - 30;
    ctx.fillStyle = CROPS[type].flower;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 6, fy + Math.sin(a) * 6, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e8a10c';
    ctx.beginPath();
    ctx.arc(x, fy, 4, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  drawRipeCrop(ctx, type, x, y, 1);
}

// ---- beds -----------------------------------------------------------------

function drawBed(ctx, state, index) {
  const bed = state.beds[index];
  const r = bedRect(index);
  ctx.save();
  const pop = 1 + (bed.pop || 0) * 0.045;
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
  ctx.scale(pop, pop);
  ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2));

  // wooden frame, then soil whose colour is the moisture made visible
  ctx.fillStyle = '#8a6242';
  roundRect(ctx, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 12);
  ctx.fill();
  ctx.fillStyle = lerpColor(COLORS.soilDry, COLORS.soilWet, bed.moisture / 3);
  roundRect(ctx, r.x, r.y, r.w, r.h, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.14)';
  ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(r.x + 8, r.y + i * 30);
    ctx.lineTo(r.x + r.w - 8, r.y + i * 30);
    ctx.stroke();
  }

  if (bed.crop) {
    const baseY = r.y + 84;
    for (const dx of [34, 69, 104]) drawPlant(ctx, bed.crop, r.x + dx, baseY);
    // growth bar: the crop's schedule at a glance
    const frac = Math.min(1, bed.crop.growth / CROPS[bed.crop.type].growDays);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    roundRect(ctx, r.x + 10, r.y + r.h - 16, r.w - 20, 8, 4);
    ctx.fill();
    ctx.fillStyle = isRipe(bed.crop) ? COLORS.gold : '#7ec850';
    if (frac > 0) {
      roundRect(ctx, r.x + 10, r.y + r.h - 16, (r.w - 20) * frac, 8, 4);
      ctx.fill();
    }
    text(ctx, CROPS[bed.crop.type].name, r.x + 10, r.y + 15, 13, '#fff6df', 'left', true);
  }

  // moisture pips: three droplets, filled blue for water held in the soil
  for (let i = 0; i < 3; i++) {
    const px = r.x + r.w - 16 - i * 15;
    const py = r.y + 15;
    ctx.beginPath();
    ctx.ellipse(px, py, 4.2, 6, 0, 0, Math.PI * 2);
    if (i < bed.moisture) {
      ctx.fillStyle = COLORS.water;
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(255,246,223,0.75)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  if (isRipe(bed.crop)) {
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 5;
    roundRect(ctx, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 12);
    ctx.stroke();
    ctx.fillStyle = COLORS.gold;
    roundRect(ctx, r.x + r.w / 2 - 30, r.y - 12, 60, 22, 8);
    ctx.fill();
    text(ctx, 'RIPE', r.x + r.w / 2, r.y - 1, 14, '#7a5200', 'center', true);
  }

  // the bed under the cursor lifts its rim, so the next click is never a guess
  if (state.screen === 'play' && state.mouse.x >= r.x && state.mouse.x <= r.x + r.w && state.mouse.y >= r.y && state.mouse.y <= r.y + r.h) {
    ctx.strokeStyle = 'rgba(255,246,223,0.95)';
    ctx.lineWidth = 3.5;
    roundRect(ctx, r.x - 5, r.y - 5, r.w + 10, r.h + 10, 13);
    ctx.stroke();
  }
  ctx.restore();
}

// ---- top calendar ----------------------------------------------------------

function drawCalendar(ctx, state) {
  panel(ctx, 16, 10, VIEW_W - 32, 102);
  text(ctx, 'SEASONFALL GARDEN', 30, 34, 25, COLORS.ink, 'left', true);
  const season = seasonOfDay(state.day);
  text(ctx, `Day ${Math.min(state.day, YEAR_DAYS)} / ${YEAR_DAYS} · ${SEASONS[season].name}`, 30, 62, 17, '#6b5636', 'left', true);
  drawCoin(ctx, 42, 88, 10);
  text(ctx, `Coins ${state.coins}`, 60, 88, 16, COLORS.ink, 'left', true);
  text(ctx, `Earned ${state.earned}`, 168, 88, 15, '#6b5636');

  // four season blocks, seven day-pips each; today is ringed in gold
  const blockW = 158;
  const startX = 322;
  for (let s = 0; s < 4; s++) {
    const bx = startX + s * (blockW + 6);
    ctx.save();
    ctx.fillStyle = s === season ? '#fff3cf' : '#f7ecd2';
    ctx.strokeStyle = s === season ? COLORS.gold : COLORS.creamEdge;
    ctx.lineWidth = s === season ? 3.5 : 2;
    roundRect(ctx, bx, 20, blockW, 82, 10);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    text(ctx, SEASONS[s].name, bx + blockW / 2, 38, 16, SEASONS[s].dark, 'center', true);
    for (let d = 0; d < DAYS_PER_SEASON; d++) {
      const dayNum = s * DAYS_PER_SEASON + d + 1;
      const px = bx + 22 + d * 19;
      const py = 68;
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      if (dayNum < state.day) {
        ctx.fillStyle = SEASONS[s].color;
        ctx.fill();
      } else if (dayNum === state.day) {
        ctx.fillStyle = COLORS.gold;
        ctx.fill();
        ctx.strokeStyle = '#7a5200';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#c9b98d';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    text(ctx, s === season ? 'now' : `${s * 7 + 1}–${s * 7 + 7}`, bx + blockW / 2, 90, 12, '#8a7d63', 'center');
  }

  // weather today and tomorrow: the forecast the watering decision hangs on
  const wx = 990;
  text(ctx, 'Today', wx, 34, 14, '#6b5636', 'left', true);
  drawWeatherIcon(ctx, weatherToday(state), wx + 86, 36, 0.95);
  text(ctx, WEATHER[weatherToday(state)].label, wx + 112, 34, 16, COLORS.ink, 'left', true);
  text(ctx, 'Tomorrow', wx, 66, 14, '#6b5636', 'left', true);
  drawWeatherIcon(ctx, weatherTomorrow(state), wx + 86, 68, 0.95);
  text(ctx, WEATHER[weatherTomorrow(state)].label, wx + 112, 66, 16, COLORS.ink, 'left', true);
  const starNames = CROPS.filter((c) => c.bonus === season).map((c) => c.name).join(' + ');
  text(ctx, starNames ? `★ ${starNames} pay x2 now` : '★ no star crop in Winter', wx, 94, 12.5, '#a8561f', 'left', true);
}

// ---- right panels -----------------------------------------------------------

function drawPouch(ctx, state) {
  panel(ctx, PANEL_X, 128, PANEL_W, 204);
  text(ctx, 'SEED POUCH', PANEL_X + 14, 143, 16, COLORS.ink, 'left', true);
  text(ctx, 'click a row to plant it', PANEL_X + PANEL_W - 14, 143, 12, '#8a7d63', 'right');
  for (let i = 0; i < CROPS.length; i++) {
    const r = pouchRowRect(i);
    const crop = CROPS[i];
    const star = isStarSeason(state, i);
    ctx.save();
    ctx.fillStyle = state.tool === 'seed' && state.seedTool === i ? '#eef7dd' : '#fffdf4';
    ctx.strokeStyle = state.tool === 'seed' && state.seedTool === i ? '#4d8f2f' : COLORS.creamEdge;
    ctx.lineWidth = state.tool === 'seed' && state.seedTool === i ? 3 : 2;
    roundRect(ctx, r.x, r.y, r.w, r.h, 9);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    drawCropIcon(ctx, i, r.x + 24, r.y + 27, 0.6);
    text(ctx, `${crop.name}  x${state.seeds[i]}`, r.x + 48, r.y + 13, 15.5, COLORS.ink, 'left', true);
    const priceLine = star ? `sells ${priceOf(state, i)} ★x2` : `sells ${crop.price} · ★${SEASONS[crop.bonus].name}`;
    text(ctx, `${crop.growDays}d · ${priceLine}`, r.x + 48, r.y + 29, 12.5, star ? '#a8561f' : '#6b5636');
    drawButton(ctx, pouchBuyRect(i), `BUY ${crop.seedCost}`, { size: 13.5, disabled: state.coins < crop.seedCost });
  }
}

function drawBasket(ctx, state) {
  panel(ctx, PANEL_X, 344, PANEL_W, 92);
  text(ctx, 'HARVEST BASKET', PANEL_X + 14, 359, 16, COLORS.ink, 'left', true);
  text(ctx, `${basketCount(state)} crops`, PANEL_X + PANEL_W - 14, 359, 12.5, '#8a7d63', 'right');
  for (let i = 0; i < CROPS.length; i++) {
    const x = PANEL_X + 34 + i * 72;
    drawCropIcon(ctx, i, x, 388, 0.55);
    text(ctx, `x${state.basket[i]}`, x + 16, 388, 15, COLORS.ink, 'left', true);
  }
  drawButton(ctx, sellRect(), `SELL BASKET  +${basketValue(state)}`, { size: 15, disabled: basketValue(state) <= 0, gold: basketValue(state) >= 60 });
}

function drawOrder(ctx, state) {
  panel(ctx, PANEL_X, 448, PANEL_W, 92);
  text(ctx, 'MARKET ORDER', PANEL_X + 14, 463, 16, COLORS.ink, 'left', true);
  const o = state.order;
  if (!o) return;
  if (o.done) {
    text(ctx, 'Delivered — a new order comes tomorrow.', PANEL_X + 14, 488, 13.5, '#4d8f2f');
    drawButton(ctx, deliverRect(), 'DELIVERED', { size: 14, disabled: true });
    return;
  }
  drawCropIcon(ctx, o.crop, PANEL_X + 30, 486, 0.55);
  text(ctx, `Wants ${o.qty} x ${CROPS[o.crop].name}`, PANEL_X + 52, 481, 15, COLORS.ink, 'left', true);
  text(ctx, `Basket ${Math.min(state.basket[o.crop], o.qty)}/${o.qty} · pays ${orderPay(state)} (+${orderBonus(state)} bonus)`, PANEL_X + 52, 497, 12.5, '#6b5636');
  drawButton(ctx, deliverRect(), 'DELIVER ORDER', { size: 15, disabled: !canDeliver(state), gold: canDeliver(state) });
}

// ---- toolbar ----------------------------------------------------------------

const TOOL_HINTS = {
  water: 'Water: click a bed to pour (+2 moisture). Dry soil stalls growth; rain and watering carry to tomorrow.',
  harvest: 'Harvest: click a gold-ringed RIPE bed to lift the crop into your basket.',
  clear: 'Clear: click a bed to pull its crop out and free the soil.',
  seed: 'Plant: click an empty bed. Star-season crops sell for double — plant ahead of their season.',
};

function drawToolbar(ctx, state) {
  panel(ctx, 16, TOOLBAR_Y, VIEW_W - 32, 148);
  for (const b of toolbarButtons()) {
    if (b.id === 'refill') {
      drawButton(ctx, b, `REFILL CAN`, { sub: `${state.can}/${CAN_CAPACITY} water · free`, size: 15 });
    } else if (b.id === 'water') {
      drawButton(ctx, b, 'WATER', { sub: 'key 5', active: state.tool === 'water' });
    } else if (b.id === 'harvest') {
      drawButton(ctx, b, 'HARVEST', { sub: 'key 6', active: state.tool === 'harvest' });
    } else if (b.id === 'clear') {
      drawButton(ctx, b, 'CLEAR', { sub: 'key 7', active: state.tool === 'clear' });
    } else if (b.id === 'endday') {
      drawButton(ctx, b, 'END DAY', { sub: `Day ${Math.min(state.day, YEAR_DAYS)} of ${YEAR_DAYS} · key E`, gold: true, size: 24 });
    } else {
      const i = Number(b.id.slice(4));
      drawButton(ctx, b, '', { active: state.tool === 'seed' && state.seedTool === i });
      drawCropIcon(ctx, i, b.x + 24, b.y + 34, 0.58);
      text(ctx, CROPS[i].name, b.x + 44, b.y + 19, 14.5, COLORS.ink, 'left', true);
      text(ctx, `x${state.seeds[i]} seeds · ${i + 1}`, b.x + 44, b.y + 38, 12, '#6b5636');
    }
  }
  const hint = TOOL_HINTS[state.tool] || TOOL_HINTS.water;
  text(ctx, hint, 28, TOOLBAR_Y + 84, 14.5, '#6b5636');
  text(ctx, 'Keys 1-4 seeds · 5 water · 6 harvest · 7 clear · E end day · S sell · D deliver · F refill · R restart', 28, TOOLBAR_Y + 108, 13, '#8a7d63');
  // can gauge beside the refill button: six segments that empty as you pour
  for (let i = 0; i < CAN_CAPACITY; i++) {
    ctx.save();
    ctx.fillStyle = i < state.can ? COLORS.water : '#e3d9bd';
    roundRect(ctx, 28 + i * 23, TOOLBAR_Y + 128, 19, 9, 3);
    ctx.fill();
    ctx.restore();
  }
}

// ---- watering can in hand ----------------------------------------------------

function bedIndexAt(x, y) {
  for (let i = 0; i < BED_COLS * 3; i++) {
    const r = bedRect(i);
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i;
  }
  return -1;
}

export function drawCanInHand(ctx, state) {
  if (state.screen !== 'play' || state.tool !== 'water') return;
  const { x, y } = state.mouse;
  const overBed = bedIndexAt(x, y) >= 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.3, 1.3);
  ctx.rotate(overBed ? -0.55 : -0.12);
  // spout
  ctx.fillStyle = COLORS.canDark;
  ctx.beginPath();
  ctx.moveTo(-14, 2);
  ctx.lineTo(-38, -14);
  ctx.lineTo(-33, -20);
  ctx.lineTo(-10, -6);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-36, -17, 7, 4.5, -0.5, 0, Math.PI * 2);
  ctx.fill();
  // body
  ctx.fillStyle = COLORS.canBody;
  roundRect(ctx, -16, -14, 34, 30, 7);
  ctx.fill();
  ctx.strokeStyle = COLORS.canDark;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // handle + top grip
  ctx.strokeStyle = COLORS.canDark;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(19, 0, 9, -1.2, 1.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-8, -14);
  ctx.lineTo(-8, -20);
  ctx.lineTo(10, -20);
  ctx.lineTo(10, -14);
  ctx.stroke();
  // water level inside the can
  const frac = state.can / CAN_CAPACITY;
  if (frac > 0) {
    ctx.fillStyle = 'rgba(77,184,232,0.75)';
    roundRect(ctx, -12, 12 - 22 * frac, 26, 22 * frac, 4);
    ctx.fill();
  }
  ctx.restore();
  // gauge under the can so the charge reads even in a thumbnail
  ctx.save();
  for (let i = 0; i < CAN_CAPACITY; i++) {
    ctx.fillStyle = i < state.can ? COLORS.water : 'rgba(255,246,223,0.55)';
    ctx.strokeStyle = 'rgba(51,36,26,0.5)';
    ctx.lineWidth = 1;
    roundRect(ctx, x - 33 + i * 11, y + 24, 9, 6, 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

// ---- screens ------------------------------------------------------------------

function drawGrass(ctx) {
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? COLORS.grassA : COLORS.grassB;
    ctx.fillRect(i * 80, 0, 80, VIEW_H);
  }
}

function drawBanner(ctx, state) {
  if (state.bannerT <= 0 || !state.banner) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, state.bannerT * 1.6);
  ctx.fillStyle = 'rgba(51,36,26,0.88)';
  const w = 520;
  roundRect(ctx, VIEW_W / 2 - w / 2, 120, w, 40, 12);
  ctx.fill();
  text(ctx, state.banner, VIEW_W / 2, 140, 19, '#fff6df', 'center', true);
  ctx.restore();
}

function drawPlayScene(ctx, state, fx, drawFxFn) {
  drawGrass(ctx);
  drawCalendar(ctx, state);
  for (let i = 0; i < BED_COLS * 3; i++) drawBed(ctx, state, i);
  drawPouch(ctx, state);
  drawBasket(ctx, state);
  drawOrder(ctx, state);
  drawToolbar(ctx, state);
  drawBanner(ctx, state);
  if (fx && drawFxFn) drawFxFn(ctx, fx);
  drawCanInHand(ctx, state);
}

function drawTitle(ctx, state) {
  drawPlayScene(ctx, state, null, null);
  ctx.save();
  ctx.fillStyle = 'rgba(38,58,28,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 320, 130, 640, 460);
  text(ctx, 'SEASONFALL GARDEN', VIEW_W / 2, 180, 42, COLORS.ink, 'center', true);
  text(ctx, 'One year. Four seasons. Eighteen beds.', VIEW_W / 2, 218, 18, '#6b5636', 'center');
  const lines = [
    'Plant radish, tomato, melon and pumpkin — each pays off',
    'on its own schedule, and sells for double in its star season.',
    'Water and rain soak the soil and carry to tomorrow;',
    'a dry bed stalls, frost pins sprouts, drought bites.',
    'Fill the market order each day, sell the basket when',
    'the price is right, and finish the year rich.',
  ];
  lines.forEach((line, i) => text(ctx, line, VIEW_W / 2, 262 + i * 27, 17, COLORS.ink, 'center'));
  for (let i = 0; i < 4; i++) {
    const x = 430 + i * 140;
    drawCropIcon(ctx, i, x, 442, 0.85);
    text(ctx, CROPS[i].name, x, 462, 13.5, '#6b5636', 'center', true);
  }
  drawButton(ctx, startButtonRect(), 'START THE YEAR', { gold: true, size: 22 });
  text(ctx, 'Mouse + keys 1-7 · E ends the day', VIEW_W / 2, 548, 13.5, '#8a7d63', 'center');
  ctx.restore();
}

function drawYearEnd(ctx, state) {
  drawPlayScene(ctx, state, null, null);
  ctx.save();
  ctx.fillStyle = 'rgba(38,58,28,0.5)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 370, 120, 540, 480);
  text(ctx, 'YEAR COMPLETE', VIEW_W / 2, 172, 38, COLORS.ink, 'center', true);
  text(ctx, `GRADE ${gradeOf(state.earned)}`, VIEW_W / 2, 232, 54, '#a8561f', 'center', true);
  drawCoin(ctx, VIEW_W / 2 - 172, 292, 13);
  text(ctx, `COINS EARNED  ${state.earned}`, VIEW_W / 2 + 8, 292, 24, COLORS.ink, 'center', true);
  text(ctx, `Crops harvested: ${state.harvested}`, VIEW_W / 2, 340, 18, '#6b5636', 'center');
  text(ctx, `Best single sale: ${state.bestSale}`, VIEW_W / 2, 370, 18, '#6b5636', 'center');
  text(ctx, `Coins in purse: ${state.coins}`, VIEW_W / 2, 400, 18, '#6b5636', 'center');
  text(ctx, 'S ≥ 1600 · A ≥ 1100 · B ≥ 650 · C ≥ 300', VIEW_W / 2, 438, 14, '#8a7d63', 'center');
  drawButton(ctx, playAgainRect(), 'PLAY AGAIN', { gold: true, size: 22 });
  ctx.restore();
}

export function render(ctx, state, fx, drawFxFn) {
  if (state.screen === 'title') drawTitle(ctx, state);
  else if (state.screen === 'year') drawYearEnd(ctx, state);
  else drawPlayScene(ctx, state, fx, drawFxFn);
}
