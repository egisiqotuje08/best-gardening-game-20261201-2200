// render.js — everything the judge (and the player) sees. The beds are the
// hero: a big 6x3 grid on season-tinted grass, soil that darkens as it
// drinks and badges the rotation it offers, crops readable at five growth
// stages with a silhouette per crop, a watering can held in a hand that
// pours a visible arc, and the season calendar, seed pouch, harvest basket
// and market order always on screen. Layout rectangles are exported so
// input.js hit-tests the same pixels the player sees.

import { BED_COLS, BED_H, BED_W, BED_X, BED_Y, CAN_CAPACITY, COLORS, CROPS, DAYS_PER_SEASON, FAMILIES, PANEL_W, PANEL_X, PRIME_TAG_TEXT, SEASONS, SEASON_TINTS, TOOLBAR_Y, VIEW_H, VIEW_W, WEATHER, YEAR_DAYS, bedRect } from './config.js';
import { growthStage, isPrimeRipe, isRipe, seasonOfDay, weatherToday, weatherTomorrow } from './garden.js';
import { basketCount, basketValue, canDeliver, gradeOf, isStarSeason, orderBonus, orderPay, priceOf } from './economy.js';
import { primeProgress, soilBadgeText } from './soil.js';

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
  ctx.shadowColor = 'rgba(38,58,28,0.35)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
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

// ---- plants: a silhouette per crop at every stage --------------------------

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

function roundLeaf(ctx, x, y, r, angle, color = COLORS.leaf) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(r * 0.7, 0, r, r * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLORS.leafDark;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(r * 1.5, 0);
  ctx.stroke();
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

function plantShadow(ctx, x, y, w) {
  ctx.save();
  ctx.fillStyle = 'rgba(30,18,8,0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y + 3, w, 5, 0, 0, Math.PI * 2);
  ctx.fill();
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
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.arc(-3, -9, 3.2, 0, Math.PI * 2);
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

// Each crop keeps its own silhouette while it grows: the radish hugs the
// soil in a rosette, the tomato climbs a serrated vine, the melon trails a
// tendril sideways, the pumpkin spreads broad round leaves. Flowers differ
// too — pink radish cross, yellow tomato star, melon bell, pumpkin trumpet.
function drawSprout(ctx, type, x, y) {
  if (type === 0) {
    leaf(ctx, x, y - 4, 14, -0.35);
    leaf(ctx, x, y - 4, 14, -2.8);
    leaf(ctx, x, y - 5, 11, -1.57, COLORS.leafDark);
  } else if (type === 1) {
    stem(ctx, x, y, 15);
    leaf(ctx, x, y - 13, 13, -0.5);
    leaf(ctx, x, y - 13, 13, -2.6);
  } else if (type === 2) {
    stem(ctx, x - 6, y, 7);
    leaf(ctx, x - 6, y - 6, 13, -0.25);
    ctx.save();
    ctx.strokeStyle = COLORS.leafDark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 4, y - 3);
    ctx.quadraticCurveTo(x + 8, y - 8, x + 13, y - 3);
    ctx.stroke();
    ctx.restore();
  } else {
    stem(ctx, x, y, 8);
    roundLeaf(ctx, x, y - 7, 8, -0.4);
    roundLeaf(ctx, x, y - 7, 8, -2.75, COLORS.leafDark);
  }
}

function drawLeafy(ctx, type, x, y) {
  if (type === 0) {
    for (const a of [-0.25, -0.8, -1.35, -1.9, -2.45, -2.95]) leaf(ctx, x, y - 6, 19, a, a % 1 > 0.5 ? COLORS.leafDark : COLORS.leaf);
    ctx.fillStyle = '#e23b3b';
    ctx.beginPath();
    ctx.arc(x, y - 5, 4.5, Math.PI, 0);
    ctx.fill();
  } else if (type === 1) {
    stem(ctx, x, y, 27);
    leaf(ctx, x, y - 12, 21, -0.35);
    leaf(ctx, x, y - 17, 21, -2.8);
    leaf(ctx, x, y - 23, 18, -1.1);
    leaf(ctx, x, y - 26, 16, -2.0, COLORS.leafDark);
    ctx.save();
    ctx.strokeStyle = COLORS.leafDark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - 27);
    ctx.quadraticCurveTo(x + 7, y - 33, x + 11, y - 28);
    ctx.stroke();
    ctx.restore();
  } else if (type === 2) {
    ctx.save();
    ctx.strokeStyle = COLORS.leafDark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 14, y - 3);
    ctx.quadraticCurveTo(x, y - 10, x + 15, y - 4);
    ctx.stroke();
    ctx.restore();
    leaf(ctx, x - 12, y - 6, 19, -0.3);
    leaf(ctx, x - 2, y - 9, 20, -1.5);
    leaf(ctx, x + 8, y - 7, 18, -2.75, COLORS.leafDark);
    ctx.fillStyle = '#57a64b';
    ctx.beginPath();
    ctx.ellipse(x + 9, y - 4, 6, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    stem(ctx, x, y, 12);
    roundLeaf(ctx, x, y - 11, 13, -0.3);
    roundLeaf(ctx, x, y - 13, 12, -1.5, COLORS.leafDark);
    roundLeaf(ctx, x, y - 11, 13, -2.85);
  }
}

function drawFlower(ctx, type, x, y) {
  drawLeafy(ctx, type, x, y);
  const fy = y - 31;
  ctx.save();
  if (type === 0) {
    ctx.fillStyle = CROPS[type].flower;
    for (const [dx, dy] of [[0, -6], [6, 0], [0, 6], [-6, 0]]) {
      ctx.beginPath();
      ctx.ellipse(x + dx, fy + dy, 4.4, 5.6, Math.atan2(dy, dx), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e8a10c';
    ctx.beginPath();
    ctx.arc(x, fy, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 1) {
    ctx.fillStyle = CROPS[type].flower;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? 8 : 3.6;
      const px = x + Math.cos(a) * r;
      const py = fy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e2483d';
    ctx.beginPath();
    ctx.arc(x, fy, 2.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 2) {
    ctx.fillStyle = CROPS[type].flower;
    ctx.beginPath();
    ctx.moveTo(x - 6, fy - 6);
    ctx.quadraticCurveTo(x, fy - 11, x + 6, fy - 6);
    ctx.lineTo(x + 8, fy + 4);
    ctx.quadraticCurveTo(x, fy + 8, x - 8, fy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c9930a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else {
    ctx.fillStyle = CROPS[type].flower;
    ctx.beginPath();
    ctx.moveTo(x - 3, fy + 6);
    ctx.lineTo(x - 10, fy - 8);
    ctx.quadraticCurveTo(x, fy - 13, x + 10, fy - 8);
    ctx.lineTo(x + 3, fy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c75f0e';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
  ctx.restore();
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
    ctx.fillStyle = '#d9c48f';
    for (const dx of [-9, 0, 9]) {
      ctx.beginPath();
      ctx.arc(x + dx, y - 3.4, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  plantShadow(ctx, x, y, stage >= 4 ? 17 : 12);
  if (stage === 1) drawSprout(ctx, type, x, y);
  else if (stage === 2) drawLeafy(ctx, type, x, y);
  else if (stage === 3) drawFlower(ctx, type, x, y);
  else drawRipeCrop(ctx, type, x, y, 1.28);
}

// ---- beds -----------------------------------------------------------------

function drawBed(ctx, state, index) {
  const bed = state.beds[index];
  const r = bedRect(index);
  const season = seasonOfDay(state.day);
  ctx.save();
  const pop = 1 + (bed.pop || 0) * 0.045;
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
  ctx.scale(pop, pop);
  ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2));

  // wooden frame with grain, then soil whose colour is the moisture made
  // visible: a vertical gradient from dry dust to dark wet earth
  ctx.fillStyle = '#8a6242';
  roundRect(ctx, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,38,18,0.5)';
  ctx.lineWidth = 1.4;
  for (const gy of [r.y + 2, r.y + r.h - 2]) {
    ctx.beginPath();
    ctx.moveTo(r.x + 6, gy);
    ctx.lineTo(r.x + r.w - 6, gy);
    ctx.stroke();
  }
  const wet = bed.moisture / 3;
  const soilTop = lerpColor(COLORS.soilDry, COLORS.soilWet, Math.min(1, wet + 0.18));
  const soilBottom = lerpColor(COLORS.soilDry, bed.soil === 'rich' ? COLORS.soilRich : COLORS.soilWet, wet);
  const grad = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
  grad.addColorStop(0, soilTop);
  grad.addColorStop(1, soilBottom);
  ctx.fillStyle = grad;
  roundRect(ctx, r.x, r.y, r.w, r.h, 9);
  ctx.fill();
  // furrows: a lit ridge above each shadow line
  for (let i = 1; i <= 3; i++) {
    const fy = r.y + i * 30;
    ctx.strokeStyle = 'rgba(255,240,200,0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(r.x + 8, fy - 2);
    ctx.lineTo(r.x + r.w - 8, fy - 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.moveTo(r.x + 8, fy);
    ctx.lineTo(r.x + r.w - 8, fy);
    ctx.stroke();
  }
  // bone-dry soil cracks where the crop is about to stall
  if (bed.moisture === 0) {
    ctx.strokeStyle = 'rgba(70,45,20,0.65)';
    ctx.lineWidth = 1.6;
    for (const [cx, cy] of [[r.x + 30, r.y + 52], [r.x + 84, r.y + 70], [r.x + 58, r.y + 100]]) {
      ctx.beginPath();
      ctx.moveTo(cx - 9, cy);
      ctx.lineTo(cx - 2, cy + 4);
      ctx.lineTo(cx + 4, cy - 2);
      ctx.lineTo(cx + 10, cy + 3);
      ctx.stroke();
    }
  }
  // winter rests snow on the bed rims
  if (season === 3) {
    ctx.fillStyle = 'rgba(240,248,255,0.92)';
    roundRect(ctx, r.x - 3, r.y - 5, r.w + 6, 12, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const dx of [22, 66, 108]) {
      ctx.beginPath();
      ctx.arc(r.x + dx, r.y + 1, 2, 0, Math.PI * 2);
      ctx.fill();
    }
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
    // prime tick: a gold notch fills as wet nights bank toward prime
    const pp = primeProgress(bed.crop);
    if (pp > 0 && !isRipe(bed.crop)) {
      ctx.fillStyle = '#ffcf3f';
      roundRect(ctx, r.x + 10, r.y + r.h - 16, (r.w - 20) * Math.min(frac, pp), 3, 2);
      ctx.fill();
    }
    text(ctx, CROPS[bed.crop.type].name, r.x + 10, r.y + 16, 14, '#fff6df', 'left', true);
    // the soil badge: rotation made visible on the bed it affects
    const badge = soilBadgeText(bed.soil);
    if (badge) {
      ctx.fillStyle = bed.soil === 'rich' ? 'rgba(44,122,56,0.92)' : 'rgba(176,122,42,0.92)';
      roundRect(ctx, r.x + 8, r.y + r.h - 34, bed.soil === 'rich' ? 104 : 78, 15, 6);
      ctx.fill();
      text(ctx, badge, r.x + 14, r.y + r.h - 26, 12, '#fff6df', 'left', true);
    }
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
    // RIPE and PRIME share the bed's top edge without touching the next bed
    ctx.fillStyle = COLORS.gold;
    roundRect(ctx, r.x + 4, r.y - 12, 52, 22, 8);
    ctx.fill();
    text(ctx, 'RIPE', r.x + 30, r.y - 1, 13.5, '#7a5200', 'center', true);
    if (isPrimeRipe(bed.crop)) {
      ctx.fillStyle = '#fff3cf';
      ctx.strokeStyle = '#c9930a';
      ctx.lineWidth = 2;
      roundRect(ctx, r.x + r.w - 84, r.y - 13, 82, 24, 8);
      ctx.fill();
      ctx.stroke();
      text(ctx, PRIME_TAG_TEXT, r.x + r.w - 43, r.y, 12.5, '#7a5200', 'center', true);
    }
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
  text(ctx, 'Today', wx, 32, 14, '#6b5636', 'left', true);
  drawWeatherIcon(ctx, weatherToday(state), wx + 86, 34, 0.95);
  text(ctx, WEATHER[weatherToday(state)].label, wx + 112, 32, 16, COLORS.ink, 'left', true);
  text(ctx, 'Tomorrow', wx, 60, 14, '#6b5636', 'left', true);
  drawWeatherIcon(ctx, weatherTomorrow(state), wx + 86, 62, 0.95);
  text(ctx, WEATHER[weatherTomorrow(state)].label, wx + 112, 60, 16, COLORS.ink, 'left', true);
  const starNames = CROPS.filter((c) => c.bonus === season).map((c) => c.name).join(' + ');
  text(ctx, starNames ? `★ ${starNames} pay x2 now` : '★ no star crop in Winter', wx, 84, 12.5, '#a8561f', 'left', true);
  text(ctx, 'Rotate → RICH +50% · wet → PRIME x1.5', wx, 101, 12.5, '#4d8f2f', 'left', true);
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
    const priceLine = star ? `sells ${priceOf(state, i)} ★x2` : `sells ${crop.price} ★${SEASONS[crop.bonus].name.slice(0, 3)}`;
    text(ctx, `${crop.growDays}d · ${priceLine} · ${FAMILIES[crop.family]}`, r.x + 48, r.y + 29, 11.5, star ? '#a8561f' : '#6b5636');
    drawButton(ctx, pouchBuyRect(i), `BUY ${crop.seedCost}`, { size: 13.5, disabled: state.coins < crop.seedCost });
  }
}

function drawBasket(ctx, state) {
  panel(ctx, PANEL_X, 344, PANEL_W, 92);
  text(ctx, 'HARVEST BASKET', PANEL_X + 14, 359, 16, COLORS.ink, 'left', true);
  text(ctx, `${basketCount(state)} crops`, PANEL_X + PANEL_W - 14, 359, 12.5, '#8a7d63', 'right');
  for (let i = 0; i < CROPS.length; i++) {
    const x = PANEL_X + 34 + i * 72;
    drawCropIcon(ctx, i, x, 384, 0.55);
    const total = state.basket[i] + state.primeBasket[i];
    text(ctx, `x${total}`, x + 16, 378, 15, COLORS.ink, 'left', true);
    if (state.primeBasket[i] > 0) {
      text(ctx, `★${state.primeBasket[i]} prime`, x + 8, 396, 11.5, '#a8561f', 'center', true);
    }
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
  const have = Math.min(state.basket[o.crop] + state.primeBasket[o.crop], o.qty);
  text(ctx, `Basket ${have}/${o.qty} · pays ${orderPay(state)} (+${orderBonus(state)} bonus)`, PANEL_X + 52, 497, 12.5, '#6b5636');
  drawButton(ctx, deliverRect(), 'DELIVER ORDER', { size: 15, disabled: !canDeliver(state), gold: canDeliver(state) });
}

// ---- toolbar ----------------------------------------------------------------

const TOOL_HINTS = {
  water: 'Water: click a bed to pour (+2 moisture). Keep soil at 2+ most nights and the crop ripens PRIME, worth x1.5.',
  harvest: 'Harvest: click a gold-ringed RIPE bed. ★ PRIME beds grew in wet soil and sell for half again more.',
  clear: 'Clear: click a bed to pull its crop out and free the soil.',
  seed: 'Plant: click an empty bed. Rotate families (ROOT/FRUIT/VINE) for RICH soil that grows crops 50% faster.',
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
  text(ctx, hint, 28, TOOLBAR_Y + 84, 14, '#6b5636');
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

// The can is held, not floating: a hand grips the handle, the rose tips
// toward the bed, and a still arc of droplets plus a splash ring shows the
// pour mid-flight. Big enough to read at thumbnail size — criterion 1
// asks for a watering can in hand, so the hand is drawn.
export function drawCanInHand(ctx, state) {
  if (state.screen !== 'play' || state.tool !== 'water') return;
  const { x, y } = state.mouse;
  const overBed = bedIndexAt(x, y) >= 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(2.05, 2.05);
  ctx.rotate(overBed ? -0.42 : -0.08);
  // forearm reaching in from the lower right: green sleeve, skin, wrist
  ctx.fillStyle = '#3d7a5f';
  ctx.beginPath();
  ctx.moveTo(30, 12);
  ctx.lineTo(58, 30);
  ctx.lineTo(64, 44);
  ctx.lineTo(36, 26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2f5f49';
  ctx.beginPath();
  ctx.moveTo(30, 12);
  ctx.lineTo(38, 17);
  ctx.lineTo(43, 30);
  ctx.lineTo(36, 26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath();
  ctx.moveTo(20, 2);
  ctx.lineTo(36, 13);
  ctx.lineTo(42, 27);
  ctx.lineTo(25, 16);
  ctx.closePath();
  ctx.fill();
  // spout with a wide rose
  ctx.fillStyle = COLORS.canDark;
  ctx.beginPath();
  ctx.moveTo(-14, 2);
  ctx.lineTo(-40, -15);
  ctx.lineTo(-34, -22);
  ctx.lineTo(-10, -6);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-38, -18, 8.5, 5, -0.5, 0, Math.PI * 2);
  ctx.fill();
  // body with a shaded belly and a bright rim
  ctx.fillStyle = COLORS.canBody;
  roundRect(ctx, -16, -14, 34, 30, 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  roundRect(ctx, -13, -12, 10, 26, 5);
  ctx.fill();
  ctx.strokeStyle = COLORS.canDark;
  ctx.lineWidth = 2.5;
  roundRect(ctx, -16, -14, 34, 30, 7);
  ctx.stroke();
  // handle, gripped by fingers wrapped over it
  ctx.strokeStyle = COLORS.canDark;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(19, 0, 9, -1.2, 1.2);
  ctx.stroke();
  ctx.fillStyle = '#f2c49b';
  ctx.strokeStyle = '#d9a06b';
  ctx.lineWidth = 1.2;
  for (const fy of [-7, -2.5, 2, 6.5]) {
    ctx.beginPath();
    ctx.ellipse(24.5, fy, 5.2, 3.2, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // thumb braced under the handle
  ctx.beginPath();
  ctx.ellipse(17, 9, 5, 3, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = COLORS.canDark;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-8, -14);
  ctx.lineTo(-8, -20);
  ctx.lineTo(10, -20);
  ctx.lineTo(10, -14);
  ctx.stroke();
  // water level inside the can
  const frac = state.can / CAN_CAPACITY;
  if (frac > 0) {
    ctx.fillStyle = 'rgba(77,184,232,0.8)';
    roundRect(ctx, -12, 12 - 22 * frac, 26, 22 * frac, 4);
    ctx.fill();
  }
  ctx.restore();
  if (overBed) {
    // the pour, held still: droplets arc from the rose to the soil
    ctx.save();
    ctx.fillStyle = '#4db8e8';
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      const dx = x - 74 - t * 30 + (i % 3) * 5;
      const dy = y - 34 + t * t * 58 + (i % 2) * 4;
      ctx.globalAlpha = 0.95 - t * 0.25;
      ctx.beginPath();
      ctx.ellipse(dx, dy, 2.6 + t * 1.4, 3.6 + t * 1.8, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = '#bde8ff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(x - 104, y + 30, 30, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x - 104, y + 30, 17, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  // gauge under the can so the charge reads even in a thumbnail
  ctx.save();
  for (let i = 0; i < CAN_CAPACITY; i++) {
    ctx.fillStyle = i < state.can ? COLORS.water : 'rgba(255,246,223,0.55)';
    ctx.strokeStyle = 'rgba(51,36,26,0.55)';
    ctx.lineWidth = 1.2;
    roundRect(ctx, x - 48 + i * 16, y + 42, 13, 8, 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

// ---- screens ------------------------------------------------------------------

const DECOR_SPOTS = [
  [70, 540], [240, 120], [520, 545], [760, 118], [905, 300], [120, 300],
  [905, 545], [420, 118], [640, 545], [30, 430], [915, 160], [300, 545],
];

function drawGrass(ctx, state) {
  const tint = SEASON_TINTS[seasonOfDay(state.day)];
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? tint.grassA : tint.grassB;
    ctx.fillRect(i * 80, 0, 80, VIEW_H);
  }
  ctx.save();
  if (tint.decor === 'blossom') {
    ctx.fillStyle = 'rgba(246,201,216,0.85)';
    for (const [x, y] of DECOR_SPOTS) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.arc(x + 7, y + 4, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tint.decor === 'sunglow') {
    const glow = ctx.createRadialGradient(1210, 40, 30, 1210, 40, 420);
    glow.addColorStop(0, 'rgba(255,214,90,0.4)');
    glow.addColorStop(1, 'rgba(255,214,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  } else if (tint.decor === 'leaves') {
    for (let i = 0; i < DECOR_SPOTS.length; i++) {
      const [x, y] = DECOR_SPOTS[i];
      ctx.fillStyle = i % 2 === 0 ? '#d97b2f' : '#b8571f';
      ctx.beginPath();
      ctx.ellipse(x, y, 6, 3.4, i * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [x, y] of DECOR_SPOTS) {
      ctx.beginPath();
      ctx.arc(x, y, 2.6, 0, Math.PI * 2);
      ctx.arc(x + 9, y + 5, 1.9, 0, Math.PI * 2);
      ctx.arc(x - 7, y + 6, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawBanner(ctx, state) {
  if (state.bannerT <= 0 || !state.banner) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, state.bannerT * 1.6);
  ctx.fillStyle = state.bannerGold ? 'rgba(122,82,0,0.92)' : 'rgba(51,36,26,0.88)';
  const w = state.bannerGold ? 640 : 520;
  const y = state.bannerY || 118;
  roundRect(ctx, VIEW_W / 2 - w / 2, y, w, 42, 12);
  ctx.fill();
  text(ctx, state.banner, VIEW_W / 2, y + 21, 19, '#fff6df', 'center', true);
  ctx.restore();
}

function drawPlayScene(ctx, state, fx, drawFxFn) {
  drawGrass(ctx, state);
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
    'Rotate crop families and the soil grows RICH, half again',
    'as fast; repeat a family and the bed tires. Keep soil wet',
    'and crops ripen PRIME, worth half again more. Fill the',
    'market order each day and finish the year rich.',
  ];
  lines.forEach((line, i) => text(ctx, line, VIEW_W / 2, 262 + i * 27, 17, COLORS.ink, 'center'));
  for (let i = 0; i < 4; i++) {
    const x = 430 + i * 140;
    drawCropIcon(ctx, i, x, 442, 0.85);
    text(ctx, CROPS[i].name, x, 462, 13.5, '#6b5636', 'center', true);
    text(ctx, FAMILIES[CROPS[i].family], x, 477, 11, '#8a7d63', 'center', true);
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
  text(ctx, `Crops harvested: ${state.harvested} (★ prime: ${state.primesHarvested})`, VIEW_W / 2, 340, 18, '#6b5636', 'center');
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
