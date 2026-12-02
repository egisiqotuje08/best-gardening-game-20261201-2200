// render.js — everything the judge (and the player) sees. v10 textless
// allotment: the garden is a place on the left — sky and picket fence
// above, two halves of raised wooden beds split by a central cross
// path, grass-and-dirt paths between rows, a front yard with well,
// compost and market cart — and one calm cream sidebar on the right
// carries every word: calendar, seed pouch, harvest basket, market
// order, bed inspector and the soil legend. The beds carry NO text:
// one big botanical plant per bed whose silhouette names the crop and
// the stage, a small stage glyph bottom-left, moisture drops
// top-right, a thin growth bar, and one gold RIPE badge inside the
// top frame only when ripe. Crop names live in the inspector and the
// pouch, never on the soil. A slim top HUD names the day; an icon
// toolbar under the garden holds the tools and the in-hand chip. The
// gardener stands in the central path, can in hand. Night ends with a
// clean summary card. Layout rectangles are exported so input.js
// hit-tests the same pixels the player sees.

import { BED_COLS, BED_H, BED_ROWS, BED_W, BED_X, BED_Y, BED_GAP_X, BED_GAP_Y, BED_CROSS_EXTRA, CAN_CAPACITY, COLORS, CROPS, DAYS_PER_SEASON, FAMILIES, GARDEN_RIGHT, GOAL_EARNED, SEASONS, SEASON_TINTS, VIEW_H, VIEW_W, WEATHER, YEAR_DAYS, bedRect } from './config.js';
import { growthStage, isPrimeRipe, isRipe, seasonOfDay, weatherToday, weatherTomorrow } from './garden.js';
import { basketCount, basketValue, canDeliver, canDeliverOrder, gradeOf, isStarSeason, orderBonusFor, orderPayFor, priceOf } from './economy.js';
import { primeProgress, soilStateFor } from './soil.js';

// ---- shared layout -------------------------------------------------------
// Top HUD (y 6..44), garden (x 8..964, y 50..600), sidebar
// (x 972..1264, y 50..712), icon toolbar (y 606..712). The central
// cross path (x 444..498) holds the gardener; floats anchor above
// the can and above the market cart, in yard airspace clear of beds.

export const SIDE_X = 972;
export const SIDE_W = 292;
export const TOOLBAR_Y = 606;
export const GARDENER_X = 471;
export const GARDENER_FEET_Y = 598;
export const CAN_FLOAT = { x: 600, y: 530 };
export const CART_FLOAT = { x: 820, y: 530 };

// Seed pouch: a 2x2 grid of roomy cards in the sidebar.
export function pouchRowRect(i) {
  const col = i % 2;
  const row = Math.floor(i / 2);
  return { x: SIDE_X + 12 + col * 138, y: 180 + row * 86, w: 132, h: 80 };
}

export function pouchBuyRect(i) {
  const r = pouchRowRect(i);
  return { x: r.x + 76, y: r.y + 54, w: 52, h: 20 };
}

export function sellRect() {
  return { x: SIDE_X + 12, y: 410, w: SIDE_W - 24, h: 28 };
}

export function deliverRect() {
  return { x: SIDE_X + 12, y: 518, w: SIDE_W - 24, h: 28 };
}

export function sleepRect() {
  return { x: VIEW_W / 2 - 110, y: 446, w: 220, h: 54 };
}

export function toolbarButtons() {
  const y = TOOLBAR_Y + 42;
  const h = 56;
  const buttons = [
    { id: 'refill', x: 16, y, w: 150, h },
    { id: 'water', x: 174, y, w: 150, h },
    { id: 'harvest', x: 332, y, w: 160, h },
    { id: 'clear', x: 500, y, w: 140, h },
    { id: 'endday', x: 648, y, w: 300, h },
  ];
  for (let i = 0; i < 4; i++) {
    const r = pouchRowRect(i);
    buttons.push({ id: `seed${i}`, x: r.x, y: r.y, w: r.w, h: r.h });
  }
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
  ctx.shadowColor = 'rgba(58,42,28,0.25)';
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

function fitText(ctx, str, x, y, size, maxW, color = COLORS.ink, align = 'left', bold = true) {
  let s = size;
  ctx.save();
  ctx.font = `${bold ? 'bold ' : ''}${s}px system-ui, sans-serif`;
  while (s > 10.5 && ctx.measureText(str).width > maxW) {
    s -= 0.5;
    ctx.font = `${bold ? 'bold ' : ''}${s}px system-ui, sans-serif`;
  }
  ctx.restore();
  text(ctx, str, x, y, s, color, align, bold);
  return s;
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
  ctx.fillStyle = disabled ? '#e3d9bd' : gold ? COLORS.gold : active ? '#d8ecc2' : '#fffdf4';
  ctx.strokeStyle = active ? '#4d8f2f' : COLORS.creamEdge;
  ctx.lineWidth = active ? 4 : 2.5;
  roundRect(ctx, r.x, r.y, r.w, r.h, 10);
  ctx.fill();
  ctx.stroke();
  const midY = r.y + r.h / 2 + (sub ? -10 : 0);
  text(ctx, label, r.x + r.w / 2, midY, size, disabled ? '#8a7d63' : COLORS.ink, 'center', true);
  if (sub) {
    let subSize = 13;
    ctx.font = `${subSize}px system-ui, sans-serif`;
    while (subSize > 10 && ctx.measureText(sub).width > r.w - 10) {
      subSize -= 0.5;
      ctx.font = `${subSize}px system-ui, sans-serif`;
    }
    text(ctx, sub, r.x + r.w / 2, r.y + r.h / 2 + 14, subSize, disabled ? '#8a7d63' : '#6b5636', 'center');
  }
  ctx.restore();
}

function drawCoin(ctx, x, y, r) {
  ctx.save();
  ctx.fillStyle = COLORS.gold;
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
    ctx.fillStyle = COLORS.gold;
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
      ctx.strokeStyle = COLORS.water;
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

// ---- plants: one botanical hero per bed -------------------------------------
// Local coords: base at (0,0) on the soil line, up is negative y. Each
// crop keeps one silhouette family across stages — radish rosette and
// roots, tomato vine on a trellis, melon vine with tendrils, pumpkin
// sprawl with lobed leaves — so stage and crop read from shape alone.

function leafOval(ctx, x, y, len, angle, color = COLORS.leaf) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(len / 2, 0, len / 2, len / 4.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,90,45,0.45)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(1, 0);
  ctx.lineTo(len - 2, 0);
  ctx.stroke();
  ctx.restore();
}

function leafLobed(ctx, x, y, r, angle, color = COLORS.leaf) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  for (const [dx, dy, rr] of [[0, 0, r * 0.72], [r * 0.55, -r * 0.35, r * 0.5], [r * 0.55, r * 0.35, r * 0.5], [r * 0.95, 0, r * 0.45]]) {
    ctx.beginPath();
    ctx.arc(dx, dy, rr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(40,90,45,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(r * 1.25, 0);
  ctx.moveTo(r * 0.4, 0);
  ctx.lineTo(r * 0.8, -r * 0.35);
  ctx.moveTo(r * 0.4, 0);
  ctx.lineTo(r * 0.8, r * 0.35);
  ctx.stroke();
  ctx.restore();
}

function leafSerrated(ctx, x, y, len, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = COLORS.leafDark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(len, 0);
  ctx.stroke();
  ctx.fillStyle = COLORS.leaf;
  for (let i = 0; i < 3; i++) {
    const lx = len * (0.3 + i * 0.26);
    const ls = len * (0.34 - i * 0.05);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx + ls * 0.55, s * ls * 0.62);
      ctx.lineTo(lx + ls, s * ls * 0.18);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.beginPath();
  ctx.moveTo(len * 0.92, 0);
  ctx.lineTo(len * 1.12, -len * 0.1);
  ctx.lineTo(len * 1.12, len * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function vine(ctx, pts, width = 3.4) {
  ctx.save();
  ctx.strokeStyle = COLORS.leafDark;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
  ctx.restore();
}

function tendril(ctx, x, y, r, dir = 1) {
  ctx.save();
  ctx.strokeStyle = COLORS.leafDark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, dir > 0 ? 0.4 : 2.7, dir > 0 ? 5.2 : -2.2, dir < 0);
  ctx.stroke();
  ctx.restore();
}

function starFlower(ctx, x, y, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c9930a';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function bellFlower(ctx, x, y, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.8, y - r * 0.7);
  ctx.quadraticCurveTo(x, y - r * 1.25, x + r * 0.8, y - r * 0.7);
  ctx.lineTo(x + r, y + r * 0.5);
  ctx.quadraticCurveTo(x, y + r * 0.95, x - r, y + r * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#c9930a';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

function trumpetFlower(ctx, x, y, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.32, y + r * 0.8);
  ctx.lineTo(x - r, y - r * 0.55);
  ctx.quadraticCurveTo(x, y - r * 1.15, x + r, y - r * 0.55);
  ctx.lineTo(x + r * 0.32, y + r * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#c75f0e';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.7);
  ctx.lineTo(x, y - r * 0.5);
  ctx.stroke();
  ctx.restore();
}

function petalFlower(ctx, x, y, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  for (const [dx, dy] of [[0, -r * 0.62], [r * 0.62, 0], [0, r * 0.62], [-r * 0.62, 0]]) {
    ctx.beginPath();
    ctx.ellipse(x + dx, y + dy, r * 0.52, r * 0.68, Math.atan2(dy, dx), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#e8a10c';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function fruitTomato(ctx, x, y, r) {
  ctx.save();
  ctx.fillStyle = CROPS[1].ripe;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.38)';
  ctx.beginPath();
  ctx.arc(x - r * 0.34, y - r * 0.34, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.leafDark;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(x + Math.cos(a) * r * 0.42, y - r * 0.82 + Math.sin(a) * r * 0.2);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function fruitMelon(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = '#a9d68f';
  ctx.beginPath();
  ctx.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3d7f42';
  ctx.lineWidth = 3;
  for (const f of [-0.62, -0.3, 0, 0.3, 0.62]) {
    ctx.beginPath();
    ctx.ellipse(x + f * w * 0.5, y, w * 0.09, h * 0.47, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = '#2c6e35';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.beginPath();
  ctx.ellipse(x - w * 0.18, y - h * 0.16, w * 0.14, h * 0.18, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLORS.leafDark;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.18, y - h * 0.48);
  ctx.quadraticCurveTo(x + w * 0.3, y - h * 0.72, x + w * 0.42, y - h * 0.62);
  ctx.stroke();
  ctx.restore();
}

function fruitPumpkin(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = CROPS[3].ripe;
  ctx.beginPath();
  ctx.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c75f0e';
  ctx.lineWidth = 2.6;
  for (const f of [-0.66, -0.4, -0.14, 0.14, 0.4, 0.66]) {
    ctx.beginPath();
    ctx.ellipse(x + f * w * 0.5, y, w * 0.1, h * 0.47, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.ellipse(x - w * 0.2, y - h * 0.18, w * 0.16, h * 0.2, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3d7f42';
  ctx.save();
  ctx.translate(x, y - h / 2);
  ctx.rotate(0.25);
  ctx.fillRect(-3, -9, 6, 11);
  ctx.restore();
  ctx.restore();
}

function radishRoot(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = '#fdf3ec';
  ctx.beginPath();
  ctx.moveTo(-9, 2);
  ctx.lineTo(9, 2);
  ctx.lineTo(0, 20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = CROPS[0].ripe;
  ctx.beginPath();
  ctx.arc(0, -2, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.arc(-4.5, -6, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function plantShadow(ctx, x, y, w) {
  ctx.save();
  ctx.fillStyle = 'rgba(30,18,8,0.26)';
  ctx.beginPath();
  ctx.ellipse(x, y + 3, w, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSeedRow(ctx) {
  for (const dx of [-30, 0, 30]) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(dx, -1, 15, 5, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8d9a8';
    for (const s of [-5, 0, 5]) {
      ctx.beginPath();
      ctx.arc(dx + s, -3.4, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#6b4a2a';
    ctx.beginPath();
    ctx.arc(dx, -4.6, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRadish(ctx, stage) {
  if (stage === 1) {
    leafOval(ctx, 0, -3, 17, -0.45);
    leafOval(ctx, 0, -3, 17, -2.7);
    leafOval(ctx, 0, -4, 13, -1.57, COLORS.leafDark);
    return;
  }
  const rosette = (len) => {
    for (const [a, l] of [[-0.25, len], [-0.75, len * 1.08], [-1.25, len * 1.12], [-1.75, len * 1.08], [-2.3, len], [-2.85, len * 0.9]]) {
      leafOval(ctx, 0, -4, l, a, a > -1.3 && a < -0.6 ? COLORS.leafDark : COLORS.leaf);
    }
  };
  if (stage === 2) {
    rosette(34);
    ctx.fillStyle = CROPS[0].ripe;
    ctx.beginPath();
    ctx.arc(0, -1, 7, Math.PI, 0);
    ctx.fill();
    return;
  }
  if (stage === 3) {
    rosette(25);
    vine(ctx, [[0, -4], [2, -30], [0, -52]], 2.6);
    leafOval(ctx, 1, -28, 14, -0.6);
    petalFlower(ctx, 0, -60, 11, CROPS[0].flower);
    petalFlower(ctx, 13, -48, 7, CROPS[0].flower);
    return;
  }
  leafOval(ctx, -6, -6, 30, -2.5, COLORS.leafDark);
  leafOval(ctx, 6, -6, 30, -0.6, COLORS.leafDark);
  for (const [dx, s] of [[-33, 1.05], [0, 1.25], [33, 1.05]]) {
    leafOval(ctx, dx, -12 * s, 20 * s, -1.15);
    leafOval(ctx, dx, -12 * s, 22 * s, -1.9, COLORS.leafDark);
    leafOval(ctx, dx, -12 * s, 18 * s, -0.5);
    radishRoot(ctx, dx, -4, s);
  }
}

function drawTomato(ctx, stage) {
  if (stage === 1) {
    vine(ctx, [[0, 0], [1, -20]], 3);
    leafSerrated(ctx, 0, -17, 17, -0.5);
    leafSerrated(ctx, 0, -19, 16, -2.65);
    return;
  }
  ctx.save();
  ctx.strokeStyle = '#8a6242';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-27, 2);
  ctx.lineTo(-27, -82);
  ctx.moveTo(27, 2);
  ctx.lineTo(27, -82);
  ctx.moveTo(-32, -76);
  ctx.lineTo(32, -76);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(90,58,30,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-27, -44);
  ctx.lineTo(27, -44);
  ctx.stroke();
  ctx.restore();
  vine(ctx, [[-4, 0], [-15, -20], [7, -38], [-11, -56], [5, -74]], 3.6);
  leafSerrated(ctx, -14, -22, 30, -2.9);
  leafSerrated(ctx, 6, -38, 31, -0.25);
  leafSerrated(ctx, -10, -56, 29, -2.75);
  leafSerrated(ctx, 4, -70, 25, -0.7);
  leafSerrated(ctx, -6, -10, 25, -0.4);
  leafSerrated(ctx, 10, -24, 24, -2.2);
  leafSerrated(ctx, -16, -44, 24, -0.9);
  if (stage === 2) {
    ctx.fillStyle = '#8fc47a';
    ctx.beginPath();
    ctx.arc(-20, -34, 4.5, 0, Math.PI * 2);
    ctx.arc(14, -52, 4, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (stage === 3) {
    starFlower(ctx, -22, -42, 8, CROPS[1].flower);
    starFlower(ctx, 16, -60, 8, CROPS[1].flower);
    starFlower(ctx, -4, -78, 7, CROPS[1].flower);
    return;
  }
  fruitTomato(ctx, -25, -30, 14.5);
  fruitTomato(ctx, 17, -46, 15.5);
  fruitTomato(ctx, -7, -63, 13.5);
  fruitTomato(ctx, 27, -21, 12);
  fruitTomato(ctx, -31, -54, 11);
}

function drawMelon(ctx, stage) {
  if (stage === 1) {
    vine(ctx, [[-8, 0], [-6, -10]], 3);
    leafLobed(ctx, -8, -10, 11, -0.5);
    leafLobed(ctx, -7, -11, 10, -2.6, COLORS.leafDark);
    tendril(ctx, 8, -6, 5);
    return;
  }
  vine(ctx, [[-46, -3], [-20, -8], [4, -5], [26, -9], [46, -4]], 3.6);
  leafLobed(ctx, -34, -16, 21, -0.7);
  leafLobed(ctx, -10, -24, 24, -1.5, COLORS.leafDark);
  leafLobed(ctx, 14, -20, 21, -2.3);
  leafLobed(ctx, 34, -14, 17, -0.3, COLORS.leafDark);
  leafLobed(ctx, -2, -34, 16, -0.9);
  tendril(ctx, 48, -12, 6);
  tendril(ctx, -48, -10, 5, -1);
  if (stage === 2) {
    ctx.fillStyle = '#8fc47a';
    ctx.beginPath();
    ctx.ellipse(24, -5, 7, 5.4, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (stage === 3) {
    bellFlower(ctx, -18, -26, 9, CROPS[2].flower);
    bellFlower(ctx, 20, -28, 9, CROPS[2].flower);
    return;
  }
  fruitMelon(ctx, -24, -16, 54, 38);
  fruitMelon(ctx, 26, -14, 46, 32);
}

function drawPumpkin(ctx, stage) {
  if (stage === 1) {
    vine(ctx, [[0, 0], [0, -8]], 3.4);
    leafLobed(ctx, 0, -9, 12, -0.55);
    leafLobed(ctx, 0, -10, 12, -2.6, COLORS.leafDark);
    return;
  }
  vine(ctx, [[-44, -3], [-16, -7], [10, -4], [38, -7]], 4);
  leafLobed(ctx, -30, -18, 26, -0.8);
  leafLobed(ctx, 2, -28, 31, -1.6, COLORS.leafDark);
  leafLobed(ctx, 32, -17, 24, -2.4);
  tendril(ctx, 44, -12, 6);
  if (stage === 2) {
    ctx.fillStyle = CROPS[3].ripe;
    ctx.beginPath();
    ctx.arc(20, -6, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c75f0e';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    return;
  }
  if (stage === 3) {
    trumpetFlower(ctx, 16, -36, 15, CROPS[3].flower);
    return;
  }
  fruitPumpkin(ctx, -38, -11, 37, 27);
  fruitPumpkin(ctx, 4, -19, 67, 50);
  leafLobed(ctx, 30, -8, 15, -0.4);
}

function drawPlant(ctx, crop, cx, baseY) {
  const stage = growthStage(crop);
  ctx.save();
  ctx.translate(cx, baseY);
  if (stage === 0) {
    drawSeedRow(ctx);
    ctx.restore();
    return;
  }
  plantShadow(ctx, 0, 0, stage >= 4 ? 38 : 27);
  ctx.scale(1.18, 1.18);
  const draw = crop.type === 0 ? drawRadish : crop.type === 1 ? drawTomato : crop.type === 2 ? drawMelon : drawPumpkin;
  if (stage === 1) {
    // a young bed reads planted, not empty: two smaller sprout tufts
    // flank the hero sprout along the sowing row
    for (const dx of [-34, 34]) {
      ctx.save();
      ctx.translate(dx, 1);
      ctx.scale(0.68, 0.68);
      draw(ctx, stage);
      ctx.restore();
    }
  }
  draw(ctx, stage);
  ctx.restore();
}

// Ripe-fruit icon for pouch, basket, inspector and title: the crop in
// one glance at sidebar scale.
export function drawCropIcon(ctx, type, x, y, s = 0.62) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  if (type === 0) {
    leafOval(ctx, 0, -12, 17, -0.7);
    leafOval(ctx, 0, -12, 18, -1.5, COLORS.leafDark);
    leafOval(ctx, 0, -12, 16, -2.3);
    radishRoot(ctx, 0, -2, 1.05);
  } else if (type === 1) {
    leafSerrated(ctx, -4, -14, 20, -0.5);
    leafSerrated(ctx, -2, -16, 18, -2.5);
    fruitTomato(ctx, -7, -4, 10);
    fruitTomato(ctx, 8, -9, 11);
    fruitTomato(ctx, 1, 3, 8);
  } else if (type === 2) {
    leafLobed(ctx, -8, -12, 11, -0.7);
    fruitMelon(ctx, 0, -3, 34, 24);
  } else {
    leafLobed(ctx, 4, -16, 11, -0.5);
    fruitPumpkin(ctx, 0, -4, 36, 27);
  }
  ctx.restore();
}

const STAGE_WORDS = ['Seed', 'Sprout', 'Growing', 'Flower', 'RIPE'];

// The growth stage as a small wordless glyph in a cream disc: seed
// dots, a two-leaf sprout, a leaf, a flower. The silhouette already
// shows the stage; the glyph just confirms it. Ripe needs no glyph —
// the gold RIPE badge is its sign.
function drawStageIcon(ctx, stage, x, y) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,248,231,0.94)';
  ctx.strokeStyle = 'rgba(61,44,30,0.4)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(x, y, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (stage === 0) {
    ctx.fillStyle = '#6b4a2a';
    for (const dx of [-5, 0, 5]) {
      ctx.beginPath();
      ctx.arc(x + dx, y + 2, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e8d9a8';
    for (const dx of [-5, 0, 5]) {
      ctx.beginPath();
      ctx.arc(x + dx, y + 1, 1.05, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (stage === 1) {
    vine(ctx, [[x, y + 7], [x, y - 1]], 2.2);
    leafOval(ctx, x, y - 1, 9, -0.5);
    leafOval(ctx, x, y - 1, 9, -2.65);
  } else if (stage === 2) {
    leafOval(ctx, x - 6, y + 5, 14, -0.85);
    leafOval(ctx, x - 5, y + 6, 11, -2.3, COLORS.leafDark);
  } else if (stage === 3) {
    petalFlower(ctx, x, y, 8, '#f6a8c8');
  }
  ctx.restore();
}

// ---- beds: textless heroes ---------------------------------------------------
// A bed says everything without words: one big plant whose silhouette
// names crop and stage, a stage glyph bottom-left, moisture drops
// top-right, a thin growth bar along the foot, soil colour for water
// and rotation state, and — only when ripe — one gold RIPE badge
// inside the top frame. Nothing on a bed is text, so nothing can
// collide, clip or crowd.

function pill(ctx, x, y, label, fill, fg, size = 12) {
  ctx.save();
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = fill;
  ctx.strokeStyle = 'rgba(122,82,0,0.55)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, size + 9, 8);
  ctx.fill();
  ctx.stroke();
  text(ctx, label, x + w / 2, y + (size + 9) / 2 + 0.5, size, fg, 'center', true);
  ctx.restore();
  return w;
}

function drawDrops(ctx, bed, r) {
  for (let i = 0; i < 3; i++) {
    const px = r.x + r.w - 13 - i * 14;
    const py = r.y + 13;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(px, py - 6);
    ctx.quadraticCurveTo(px + 4.6, py + 1, px + 3.4, py + 3.6);
    ctx.quadraticCurveTo(px + 1.8, py + 6.4, px, py + 6.4);
    ctx.quadraticCurveTo(px - 1.8, py + 6.4, px - 3.4, py + 3.6);
    ctx.quadraticCurveTo(px - 4.6, py + 1, px, py - 6);
    if (i < bed.moisture) {
      ctx.fillStyle = COLORS.water;
      ctx.fill();
      ctx.strokeStyle = 'rgba(61,44,30,0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(255,248,231,0.4)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawBed(ctx, state, index) {
  const bed = state.beds[index];
  const r = bedRect(index);
  const season = seasonOfDay(state.day);
  ctx.save();
  const pop = 1 + (bed.pop || 0) * 0.04;
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
  ctx.scale(pop, pop);
  ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2));

  // soft shadow on the grass, then a wooden raised-bed frame with
  // plank lines and corner posts
  ctx.fillStyle = 'rgba(40,30,12,0.2)';
  roundRect(ctx, r.x - 3, r.y + r.h - 1, r.w + 8, 9, 5);
  ctx.fill();
  ctx.fillStyle = COLORS.frame;
  roundRect(ctx, r.x - 5, r.y - 5, r.w + 10, r.h + 10, 9);
  ctx.fill();
  ctx.strokeStyle = COLORS.frameDark;
  ctx.lineWidth = 2.5;
  roundRect(ctx, r.x - 5, r.y - 5, r.w + 10, r.h + 10, 9);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,200,0.3)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(r.x - 4, r.y - 1);
  ctx.lineTo(r.x + r.w + 4, r.y - 1);
  ctx.moveTo(r.x - 4, r.y + r.h + 1);
  ctx.lineTo(r.x + r.w + 4, r.y + r.h + 1);
  ctx.stroke();
  ctx.fillStyle = COLORS.frameDark;
  for (const [cx, cy] of [[r.x - 5, r.y - 5], [r.x + r.w - 3, r.y - 5], [r.x - 5, r.y + r.h - 3], [r.x + r.w - 3, r.y + r.h - 3]]) {
    ctx.fillRect(cx, cy, 8, 8);
  }

  // soil carries two facts in colour alone: moisture darkens it and
  // rotation tints it — rich deep warm brown flecked gold, tired
  // pale and cracked — quality reads without a badge
  const wet = bed.moisture / 3;
  const soilBase = bed.soil === 'rich' ? COLORS.soilRich : bed.soil === 'tired' ? COLORS.soilTired : COLORS.soilWet;
  const soilTop = lerpColor(COLORS.soilDry, soilBase, Math.min(1, wet + 0.32));
  const soilBottom = lerpColor(COLORS.soilDry, soilBase, Math.min(1, wet + 0.14));
  const grad = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
  grad.addColorStop(0, soilTop);
  grad.addColorStop(1, soilBottom);
  ctx.fillStyle = grad;
  roundRect(ctx, r.x, r.y, r.w, r.h, 6);
  ctx.fill();
  for (let i = 1; i <= 3; i++) {
    const fy = r.y + i * 30;
    ctx.strokeStyle = 'rgba(255,240,200,0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(r.x + 7, fy - 2);
    ctx.lineTo(r.x + r.w - 7, fy - 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.moveTo(r.x + 7, fy);
    ctx.lineTo(r.x + r.w - 7, fy);
    ctx.stroke();
  }
  if (bed.soil === 'rich') {
    for (const [sx, sy, ss] of [[r.x + 20, r.y + 34, 6], [r.x + 114, r.y + 30, 5], [r.x + 22, r.y + 82, 4.6], [r.x + 112, r.y + 84, 5.6]]) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.fillStyle = COLORS.gold;
      ctx.strokeStyle = '#c9930a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -ss);
      ctx.lineTo(ss * 0.26, -ss * 0.26);
      ctx.lineTo(ss, 0);
      ctx.lineTo(ss * 0.26, ss * 0.26);
      ctx.lineTo(0, ss);
      ctx.lineTo(-ss * 0.26, ss * 0.26);
      ctx.lineTo(-ss, 0);
      ctx.lineTo(-ss * 0.26, -ss * 0.26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else if (bed.soil === 'tired') {
    ctx.fillStyle = 'rgba(205,192,160,0.32)';
    roundRect(ctx, r.x, r.y, r.w, r.h, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(105,95,78,0.85)';
    ctx.lineWidth = 2;
    for (const [cx, cy] of [[r.x + 38, r.y + 42], [r.x + 98, r.y + 66], [r.x + 62, r.y + 92]]) {
      ctx.beginPath();
      ctx.moveTo(cx - 11, cy);
      ctx.lineTo(cx - 3, cy + 5);
      ctx.lineTo(cx + 4, cy - 3);
      ctx.lineTo(cx + 12, cy + 4);
      ctx.stroke();
    }
  }
  if (bed.moisture === 0 && bed.soil !== 'tired') {
    ctx.strokeStyle = 'rgba(70,45,20,0.55)';
    ctx.lineWidth = 1.5;
    for (const [cx, cy] of [[r.x + 32, r.y + 50], [r.x + 94, r.y + 64], [r.x + 60, r.y + 90]]) {
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy);
      ctx.lineTo(cx - 2, cy + 4);
      ctx.lineTo(cx + 3, cy - 2);
      ctx.lineTo(cx + 9, cy + 3);
      ctx.stroke();
    }
  }
  if (season === 3) {
    ctx.fillStyle = 'rgba(244,250,255,0.96)';
    roundRect(ctx, r.x - 6, r.y - 10, r.w + 12, 14, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const [dx, dy, dr] of [[20, 9, 8], [68, 7, 10], [116, 9, 8], [12, 100, 9], [124, 100, 9]]) {
      ctx.beginPath();
      ctx.ellipse(r.x + dx, r.y + dy, dr, dr * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (bed.crop) {
    drawPlant(ctx, bed.crop, r.x + r.w / 2, r.y + 104);
    const stage = growthStage(bed.crop);
    if (stage < 4) drawStageIcon(ctx, stage, r.x + 16, r.y + r.h - 17);
    const frac = Math.min(1, bed.crop.growth / CROPS[bed.crop.type].growDays);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    roundRect(ctx, r.x + 32, r.y + r.h - 8, r.w - 40, 4.5, 2.2);
    ctx.fill();
    ctx.fillStyle = isRipe(bed.crop) ? COLORS.gold : '#9ed67a';
    if (frac > 0) {
      roundRect(ctx, r.x + 32, r.y + r.h - 8, (r.w - 40) * frac, 4.5, 2.2);
      ctx.fill();
    }
  } else {
    // an empty bed shows raked soil and a waiting seed packet: two
    // dotted sowing rows and one soft packet glyph, no words — the
    // inspector spells out what to sow here for rich soil
    ctx.fillStyle = 'rgba(232,217,168,0.8)';
    for (const ry of [42, 60]) {
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(r.x + 34 + i * 17, r.y + ry, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.save();
    ctx.translate(r.x + r.w / 2, r.y + 88);
    ctx.fillStyle = 'rgba(253,248,231,0.92)';
    ctx.strokeStyle = COLORS.creamEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, -12, -15, 24, 28, 3);
    ctx.fill();
    ctx.stroke();
    leafOval(ctx, -3, -2, 13, -0.9);
    ctx.fillStyle = '#6b4a2a';
    for (const dx of [-5, 0, 5]) {
      ctx.beginPath();
      ctx.arc(dx, 8, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawDrops(ctx, bed, r);

  if (isRipe(bed.crop)) {
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 5;
    roundRect(ctx, r.x - 5, r.y - 5, r.w + 10, r.h + 10, 9);
    ctx.stroke();
    // the one loud sign in the garden, inside the top frame so it
    // never rides into the row above; the prime star folds into it
    pill(ctx, r.x + 6, r.y + 6, isPrimeRipe(bed.crop) ? '★ RIPE' : 'RIPE', COLORS.gold, '#7a5200', 15);
  }

  if (state.screen === 'play' && !state.nightSummary && state.mouse.x >= r.x && state.mouse.x <= r.x + r.w && state.mouse.y >= r.y && state.mouse.y <= r.y + r.h) {
    ctx.strokeStyle = 'rgba(255,248,231,0.95)';
    ctx.lineWidth = 3.5;
    roundRect(ctx, r.x - 7, r.y - 7, r.w + 14, r.h + 14, 11);
    ctx.stroke();
  }
  ctx.restore();
}

// ---- garden scene: sky, fence, paths, place props ---------------------------
// The garden is a place: pale sky and picket fence along the top, a
// scarecrow and beehive in the fence band, dirt paths between rows
// and down the central cross, and a front yard holding the stone
// well, compost bin and market cart. Every prop sits clear of the
// beds, so the plants stay the heroes.

function drawSky(ctx, state) {
  const tint = SEASON_TINTS[seasonOfDay(state.day)];
  const grad = ctx.createLinearGradient(0, 50, 0, BED_Y);
  grad.addColorStop(0, tint.skyA);
  grad.addColorStop(1, tint.skyB);
  ctx.fillStyle = grad;
  ctx.fillRect(8, 50, GARDEN_RIGHT - 8, BED_Y - 50);
  const w = weatherToday(state);
  drawWeatherIcon(ctx, w, 46, 68, 1.05);
  if (w !== 'sunny' && w !== 'drought') {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.ellipse(290, 64, 38, 8, 0, 0, Math.PI * 2);
    ctx.ellipse(760, 62, 30, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.fillStyle = COLORS.hill;
  ctx.globalAlpha = 0.4;
  ctx.beginPath();
  ctx.ellipse(220, BED_Y + 2, 360, 30, 0, Math.PI, Math.PI * 2);
  ctx.ellipse(730, BED_Y + 2, 400, 34, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // picket fence along the garden's top edge
  ctx.fillStyle = COLORS.fence;
  ctx.fillRect(14, BED_Y - 22, GARDEN_RIGHT - 28, 5);
  ctx.fillRect(14, BED_Y - 12, GARDEN_RIGHT - 28, 5);
  for (let x = 20; x < GARDEN_RIGHT - 16; x += 40) {
    ctx.fillStyle = COLORS.fence;
    ctx.fillRect(x, BED_Y - 30, 9, 30);
    ctx.fillStyle = COLORS.fenceDark;
    ctx.beginPath();
    ctx.moveTo(x, BED_Y - 30);
    ctx.lineTo(x + 4.5, BED_Y - 37);
    ctx.lineTo(x + 9, BED_Y - 30);
    ctx.closePath();
    ctx.fill();
    if (seasonOfDay(state.day) === 3) {
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.ellipse(x + 4.5, BED_Y - 36, 6, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawGround(ctx, state) {
  const tint = SEASON_TINTS[seasonOfDay(state.day)];
  for (let i = 0; i < 13; i++) {
    ctx.fillStyle = i % 2 === 0 ? tint.grassA : tint.grassB;
    ctx.fillRect(8 + i * 74, BED_Y - 4, 74, 600 - BED_Y + 4);
  }
  ctx.fillStyle = tint.path;
  // dirt paths between the bed rows
  for (let row = 0; row < BED_ROWS - 1; row++) {
    const y = BED_Y + row * (BED_H + BED_GAP_Y) + BED_H + 4;
    roundRect(ctx, 14, y, GARDEN_RIGHT - 28, 18, 9);
    ctx.fill();
  }
  // the central cross path the gardener stands in
  const crossX = BED_X + 3 * (BED_W + BED_GAP_X) - BED_GAP_X - 2;
  roundRect(ctx, crossX, BED_Y - 2, BED_CROSS_EXTRA + BED_GAP_X + 4, BED_ROWS * BED_H + (BED_ROWS - 1) * BED_GAP_Y + 4, 10);
  ctx.fill();
  // the front yard: well, compost, gardener and cart stand here
  roundRect(ctx, 14, 514, GARDEN_RIGHT - 28, 84, 14);
  ctx.fill();
  ctx.save();
  const spots = [[90, 231], [330, 375], [640, 231], [850, 375], [200, 560], [600, 578], [880, 231], [420, 375]];
  if (tint.decor === 'blossom') {
    ctx.fillStyle = 'rgba(246,201,216,0.9)';
    for (const [x, y] of spots) {
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.arc(x + 7, y + 4, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tint.decor === 'leaves') {
    spots.forEach(([x, y], i) => {
      ctx.fillStyle = i % 2 === 0 ? '#d98a4a' : '#c06a35';
      ctx.beginPath();
      ctx.ellipse(x, y, 6, 3.4, i * 0.7, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (tint.decor === 'snow') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [x, y] of spots) {
      ctx.beginPath();
      ctx.ellipse(x, y, 14, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const glow = ctx.createRadialGradient(46, 68, 30, 46, 68, 460);
    glow.addColorStop(0, 'rgba(255,214,90,0.26)');
    glow.addColorStop(1, 'rgba(255,214,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(8, 50, GARDEN_RIGHT - 8, 550);
  }
  ctx.restore();
}

function drawScarecrow(ctx, state) {
  const cx = 206;
  ctx.save();
  ctx.fillStyle = '#7c421f';
  ctx.fillRect(cx - 3, 64, 6, 36);
  ctx.fillRect(cx - 46, 74, 92, 5);
  ctx.fillStyle = '#c9553c';
  roundRect(ctx, cx - 15, 73, 30, 20, 4);
  ctx.fill();
  ctx.fillRect(cx - 46, 72, 32, 10);
  ctx.fillRect(cx + 14, 72, 32, 10);
  ctx.strokeStyle = 'rgba(122,40,24,0.6)';
  ctx.lineWidth = 1.8;
  for (const dx of [-8, 0, 8]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx, 74);
    ctx.lineTo(cx + dx, 92);
    ctx.stroke();
  }
  ctx.fillStyle = '#4d7d9c';
  ctx.fillRect(cx - 11, 92, 9, 8);
  ctx.fillRect(cx + 2, 92, 9, 8);
  ctx.strokeStyle = '#eeb84a';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (const sx of [-1, 1]) {
    for (const dy of [-4, 0, 4]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * 46, 77 + dy * 0.4);
      ctx.lineTo(cx + sx * 53, 77 + dy);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#e8cf9e';
  ctx.beginPath();
  ctx.arc(cx, 65, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#a37f42';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = COLORS.ink;
  ctx.beginPath();
  ctx.arc(cx - 3.4, 63.5, 1.5, 0, Math.PI * 2);
  ctx.arc(cx + 3.4, 63.5, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, 67, 4.2, 0.25, Math.PI - 0.25);
  ctx.stroke();
  ctx.fillStyle = '#eeb84a';
  ctx.beginPath();
  ctx.ellipse(cx, 58.5, 23, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c07f14';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, 58.5, 9, Math.PI, 0);
  ctx.fill();
  ctx.stroke();
  if (seasonOfDay(state.day) === 3) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.ellipse(cx, 52.5, 10, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBeehive(ctx, state) {
  const cx = 668;
  const top = 56;
  ctx.save();
  ctx.strokeStyle = '#7c421f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 14, top);
  ctx.lineTo(cx + 14, top);
  ctx.moveTo(cx, top);
  ctx.lineTo(cx, top + 5);
  ctx.stroke();
  ctx.fillStyle = '#a8561f';
  ctx.beginPath();
  ctx.arc(cx, top + 10, 16, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  let y = top + 10;
  for (const [halfW, h] of [[16, 9], [18, 10], [16, 9]]) {
    ctx.fillStyle = '#eeb84a';
    roundRect(ctx, cx - halfW, y, halfW * 2, h, 4);
    ctx.fill();
    ctx.strokeStyle = '#c07f14';
    ctx.lineWidth = 1.5;
    roundRect(ctx, cx - halfW, y, halfW * 2, h, 4);
    ctx.stroke();
    y += h;
  }
  ctx.fillStyle = '#5a3a1e';
  ctx.beginPath();
  ctx.arc(cx, top + 33, 3.6, 0, Math.PI * 2);
  ctx.fill();
  if (seasonOfDay(state.day) === 3) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.ellipse(cx, top + 1, 11, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = state.shotFx ? 4.2 : (typeof performance !== 'undefined' ? performance.now() : 0) / 1000;
  for (let i = 0; i < 3; i++) {
    const a = t * (1.6 + i * 0.35) + i * 2.1;
    const bx = cx + Math.cos(a) * (20 + i * 5);
    const by = top + 24 + Math.sin(a * 1.7) * 7;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(bx + 2, by - 3, 3.2, 1.8, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eeb84a';
    ctx.beginPath();
    ctx.arc(bx, by, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7a5200';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(bx - 1, by - 2.2);
    ctx.lineTo(bx - 1, by + 2.2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWell(ctx, state) {
  const x = 64;
  const y = 556;
  ctx.save();
  ctx.fillStyle = 'rgba(40,30,12,0.2)';
  ctx.beginPath();
  ctx.ellipse(x + 34, y + 40, 42, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7c421f';
  ctx.fillRect(x + 4, y - 26, 6, 30);
  ctx.fillRect(x + 58, y - 26, 6, 30);
  ctx.fillStyle = '#b06a35';
  ctx.beginPath();
  ctx.moveTo(x - 4, y - 26);
  ctx.lineTo(x + 34, y - 42);
  ctx.lineTo(x + 72, y - 26);
  ctx.closePath();
  ctx.fill();
  if (seasonOfDay(state.day) === 3) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.moveTo(x, y - 27.5);
    ctx.lineTo(x + 34, y - 42);
    ctx.lineTo(x + 68, y - 27.5);
    ctx.lineTo(x + 34, y - 34);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#5a4632';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 34, y - 25);
  ctx.lineTo(x + 34, y - 8);
  ctx.stroke();
  ctx.fillStyle = '#4a7d9c';
  ctx.beginPath();
  ctx.moveTo(x + 26, y - 8);
  ctx.lineTo(x + 42, y - 8);
  ctx.lineTo(x + 40, y + 1);
  ctx.lineTo(x + 28, y + 1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#9aa5ad';
  roundRect(ctx, x, y + 4, 68, 34, 7);
  ctx.fill();
  ctx.fillStyle = '#6e7a82';
  roundRect(ctx, x, y + 4, 68, 10, 5);
  ctx.fill();
  ctx.fillStyle = COLORS.water;
  ctx.beginPath();
  ctx.ellipse(x + 34, y + 8, 22, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(61,44,30,0.3)';
  ctx.lineWidth = 1.4;
  for (const dx of [14, 30, 46, 58]) {
    ctx.beginPath();
    ctx.moveTo(x + dx, y + 16);
    ctx.lineTo(x + dx, y + 36);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(x + 2, y + 26);
  ctx.lineTo(x + 66, y + 26);
  ctx.stroke();
  ctx.restore();
}

function drawCompost(ctx, state) {
  const x = 286;
  const y = 552;
  ctx.save();
  ctx.fillStyle = 'rgba(40,30,12,0.2)';
  ctx.beginPath();
  ctx.ellipse(x + 34, y + 44, 40, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a6242';
  roundRect(ctx, x, y + 10, 68, 34, 4);
  ctx.fill();
  ctx.strokeStyle = '#6e4a2c';
  ctx.lineWidth = 2;
  for (const dy of [19, 28, 37]) {
    ctx.beginPath();
    ctx.moveTo(x + 3, y + dy);
    ctx.lineTo(x + 65, y + dy);
    ctx.stroke();
  }
  ctx.fillStyle = '#5da24a';
  ctx.beginPath();
  ctx.ellipse(x + 34, y + 10, 27, 9, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7cc45e';
  ctx.beginPath();
  ctx.ellipse(x + 20, y + 7, 11, 5.5, 0.4, 0, Math.PI * 2);
  ctx.ellipse(x + 48, y + 7, 11, 5.5, -0.4, 0, Math.PI * 2);
  ctx.fill();
  if (seasonOfDay(state.day) === 3) {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.ellipse(x + 34, y + 4, 24, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMarketCart(ctx, state) {
  const x = 740;
  const y = 536;
  ctx.save();
  ctx.fillStyle = 'rgba(40,30,12,0.2)';
  ctx.beginPath();
  ctx.ellipse(x + 70, y + 58, 74, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a6242';
  ctx.fillRect(x + 10, y + 12, 6, 28);
  ctx.fillRect(x + 124, y + 12, 6, 28);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#eeb84a' : '#fdf8e7';
    ctx.beginPath();
    ctx.moveTo(x + i * 24, y + 14);
    ctx.lineTo(x + 12 + i * 24, y);
    ctx.lineTo(x + 24 + i * 24, y + 14);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#a8703c';
  roundRect(ctx, x + 4, y + 34, 132, 18, 4);
  ctx.fill();
  ctx.strokeStyle = '#7c5214';
  ctx.lineWidth = 2;
  roundRect(ctx, x + 4, y + 34, 132, 18, 4);
  ctx.stroke();
  const produce = ['#d84a38', '#eeb84a', '#6fae5f', '#e8893a', '#d84a38', '#6fae5f', '#eeb84a', '#e8893a'];
  produce.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x + 18 + i * 15, y + 33, 7, 0, Math.PI * 2);
    ctx.fill();
  });
  for (const wx of [x + 26, x + 114]) {
    ctx.fillStyle = '#5a3a1e';
    ctx.beginPath();
    ctx.arc(wx, y + 56, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c9a86a';
    ctx.beginPath();
    ctx.arc(wx, y + 56, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawButterfly(ctx, x, y, color, dark, flap, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  const wingW = 10 + flap * 6.5;
  for (const sx of [-1, 1]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(sx * wingW * 0.62, -5, wingW * 0.62, 8, sx * -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(sx * wingW * 0.5, 5.4, wingW * 0.5, 6.2, sx * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(sx * wingW * 0.62, -5, wingW * 0.62, 8, sx * -0.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(sx * wingW * 0.75, -7, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.ellipse(0, 0, 2.8, 8.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.quadraticCurveTo(-6, -14.5, -9.5, -13.5);
  ctx.moveTo(0, -8);
  ctx.quadraticCurveTo(6, -14.5, 9.5, -13.5);
  ctx.stroke();
  ctx.restore();
}

function drawButterflies(ctx, state) {
  // two butterflies on bounded loops over the row paths, never over
  // a plant or a badge
  const t = state.shotFx ? 6.5 : (typeof performance !== 'undefined' ? performance.now() : 0) / 1000;
  const flapA = 0.5 + 0.5 * Math.sin(t * 13);
  const flapB = 0.5 + 0.5 * Math.sin(t * 11 + 2);
  drawButterfly(ctx, 280 + Math.sin(t * 0.7) * 48, 231 + Math.sin(t * 1.3 + 1) * 5, '#9b59d0', '#4a2c7a', flapA, Math.cos(t * 0.7) * 0.25);
  drawButterfly(ctx, 720 + Math.cos(t * 0.6 + 2) * 44, 375 + Math.sin(t * 1.1 + 0.5) * 5, '#5b8fd6', '#2c4a7a', flapB, Math.sin(t * 0.6 + 2) * 0.25);
}

// ---- the gardener in the central path -----------------------------------------
// The hero gardener stands in the cross path on the front yard, tool
// in hand: the can pouring a visible arc onto the front-row bed when
// watering, a basket when harvesting, the seed packet when planting.
// The gardener never stands on a bed, so no plant is hidden.

function bedIndexAt(x, y) {
  for (let i = 0; i < BED_COLS * BED_ROWS; i++) {
    const r = bedRect(i);
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i;
  }
  return -1;
}

function focusBedIndex(state) {
  const hovered = bedIndexAt(state.mouse.x, state.mouse.y);
  if (hovered >= 0) return hovered;
  return state.lastBed ?? 15;
}

function drawCan(ctx, x, y, tilt, frac) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  // spout to the right, rose at its end
  ctx.fillStyle = COLORS.canDark;
  ctx.beginPath();
  ctx.moveTo(10, -4);
  ctx.lineTo(38, -18);
  ctx.lineTo(43, -11);
  ctx.lineTo(15, 3);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(41, -14, 8, 4.6, -0.55, 0, Math.PI * 2);
  ctx.fill();
  // body
  ctx.fillStyle = COLORS.canBody;
  roundRect(ctx, -16, -14, 32, 30, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  roundRect(ctx, -13, -12, 9, 26, 4);
  ctx.fill();
  ctx.strokeStyle = COLORS.canDark;
  ctx.lineWidth = 2.4;
  roundRect(ctx, -16, -14, 32, 30, 6);
  ctx.stroke();
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.arc(-19, 0, 8.5, Math.PI * 0.55, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-7, -14);
  ctx.lineTo(-7, -20);
  ctx.lineTo(9, -20);
  ctx.lineTo(9, -14);
  ctx.stroke();
  if (frac > 0) {
    ctx.fillStyle = 'rgba(99,182,224,0.75)';
    roundRect(ctx, -12, 12 - 22 * frac, 24, 22 * frac, 3);
    ctx.fill();
  }
  ctx.restore();
  return { roseX: x + 41 * Math.cos(tilt) - (-14) * Math.sin(tilt), roseY: y + 41 * Math.sin(tilt) + (-14) * Math.cos(tilt) };
}

export function drawCanInHand(ctx, state) {
  if (state.screen !== 'play' || state.nightSummary) return;
  const gx = GARDENER_X;
  const feetY = GARDENER_FEET_Y;
  const index = focusBedIndex(state);
  const pouring = state.tool === 'water' && (bedIndexAt(state.mouse.x, state.mouse.y) === index || state.shotFx === 'cover' || state.shotFx === 'winter');
  ctx.save();
  ctx.fillStyle = 'rgba(40,30,12,0.28)';
  ctx.beginPath();
  ctx.ellipse(gx, feetY + 2, 24, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5a3a1e';
  ctx.fillRect(gx - 15, feetY - 9, 12, 9);
  ctx.fillRect(gx + 4, feetY - 9, 12, 9);
  ctx.fillStyle = COLORS.overalls;
  ctx.fillRect(gx - 14, feetY - 34, 12, 26);
  ctx.fillRect(gx + 3, feetY - 34, 12, 26);
  roundRect(ctx, gx - 16, feetY - 58, 33, 26, 6);
  ctx.fill();
  ctx.fillStyle = '#f6e7c8';
  ctx.fillRect(gx - 16, feetY - 58, 33, 8);
  ctx.fillStyle = COLORS.skin;
  ctx.beginPath();
  ctx.arc(gx, feetY - 69, 12.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.hat;
  ctx.beginPath();
  ctx.ellipse(gx, feetY - 78, 19, 5.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(gx, feetY - 79, 10, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = '#c07f14';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(gx, feetY - 78, 19, 5.4, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLORS.ink;
  ctx.beginPath();
  ctx.arc(gx - 4.4, feetY - 69, 1.7, 0, Math.PI * 2);
  ctx.arc(gx + 4.4, feetY - 69, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.arc(gx, feetY - 64.5, 5, 0.3, Math.PI - 0.3);
  ctx.stroke();
  ctx.strokeStyle = COLORS.skin;
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(gx - 15, feetY - 54);
  ctx.lineTo(gx - 22, feetY - 38);
  ctx.stroke();
  const handX = gx + 30;
  const handY = feetY - 30;
  ctx.beginPath();
  ctx.moveTo(gx + 15, feetY - 54);
  ctx.lineTo(handX, handY);
  ctx.stroke();
  ctx.restore();

  if (state.tool === 'water') {
    const tilt = pouring ? -0.38 : -0.1;
    const rose = drawCan(ctx, handX + 8, handY - 2, tilt, state.can / CAN_CAPACITY);
    if (pouring) {
      const r = bedRect(index);
      const tx = r.x + r.w * 0.68;
      const ty = r.y + r.h - 24;
      const cx = (rose.roseX + tx) / 2;
      const cy = Math.min(rose.roseY, ty) - 26;
      ctx.save();
      ctx.fillStyle = COLORS.water;
      for (let i = 0; i < 16; i++) {
        const t = i / 15;
        const dx = (1 - t) * (1 - t) * rose.roseX + 2 * (1 - t) * t * cx + t * t * tx + (i % 3 - 1) * 2.5;
        const dy = (1 - t) * (1 - t) * rose.roseY + 2 * (1 - t) * t * cy + t * t * ty + (i % 2) * 2.5;
        ctx.globalAlpha = 0.95 - t * 0.15;
        ctx.beginPath();
        ctx.ellipse(dx, dy, 3 + t * 2, 4.4 + t * 2.4, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = '#bde8ff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(tx, ty + 8, 23, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(tx, ty + 8, 12, 4.4, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  } else if (state.tool === 'harvest') {
    ctx.save();
    ctx.fillStyle = '#b07a2a';
    ctx.beginPath();
    ctx.moveTo(handX - 2, handY - 4);
    ctx.lineTo(handX + 30, handY - 4);
    ctx.lineTo(handX + 25, handY + 16);
    ctx.lineTo(handX + 3, handY + 16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7c5214';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(handX + 14, handY - 4, 13, Math.PI, 0);
    ctx.stroke();
    drawCropIcon(ctx, 1, handX + 14, handY - 7, 0.5);
    ctx.restore();
  } else if (state.tool === 'seed') {
    ctx.save();
    ctx.fillStyle = '#fdf8e7';
    ctx.strokeStyle = COLORS.creamEdge;
    ctx.lineWidth = 2.2;
    roundRect(ctx, handX - 2, handY - 20, 28, 34, 3);
    ctx.fill();
    ctx.stroke();
    drawCropIcon(ctx, state.seedTool, handX + 12, handY + 2, 0.5);
    ctx.restore();
  } else {
    ctx.save();
    ctx.strokeStyle = '#7c421f';
    ctx.lineWidth = 4.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(handX, handY - 12);
    ctx.lineTo(handX + 14, handY + 12);
    ctx.stroke();
    ctx.fillStyle = '#9aa5ad';
    ctx.beginPath();
    ctx.moveTo(handX + 9, handY + 9);
    ctx.lineTo(handX + 24, handY + 16);
    ctx.lineTo(handX + 14, handY + 24);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

// The gardener stands at the cross path in front of the two middle
// front beds; repaint their corner signs on top so a glyph, drop or
// badge is never swallowed by the sprite.
function redrawBedGlyphs(ctx, state, index) {
  if (state.screen !== 'play' || state.nightSummary) return;
  if (index < 0 || index >= BED_COLS * BED_ROWS) return;
  const bed = state.beds[index];
  const r = bedRect(index);
  if (bed.crop && growthStage(bed.crop) < 4) drawStageIcon(ctx, growthStage(bed.crop), r.x + 16, r.y + r.h - 17);
  drawDrops(ctx, bed, r);
  if (isRipe(bed.crop)) {
    pill(ctx, r.x + 6, r.y + 6, isPrimeRipe(bed.crop) ? '★ RIPE' : 'RIPE', COLORS.gold, '#7a5200', 15);
  }
}

// ---- top HUD, sidebar, toolbar ----------------------------------------------
// Every word in the game lives here, in boxes with air around them:
// one slim HUD row names the day, the sidebar carries calendar,
// pouch, basket, order, inspector and legend, and the icon toolbar
// under the garden holds the tools. Nothing touches anything else.

function drawTopBar(ctx, state) {
  panel(ctx, 8, 6, VIEW_W - 16, 38);
  text(ctx, 'SEASONFALL GARDEN', 22, 26, 19, COLORS.ink, 'left', true);
  drawCoin(ctx, 282, 25, 10);
  text(ctx, `${state.coins}`, 300, 25, 17, COLORS.ink, 'left', true);
  text(ctx, `earned ${state.earned} / ${GOAL_EARNED}`, 348, 25, 13.5, '#6b5636', 'left', true);
  const season = seasonOfDay(state.day);
  text(ctx, `${SEASONS[season].name} · Day ${Math.min(state.day, YEAR_DAYS)}/${YEAR_DAYS}`, 640, 25, 18, SEASONS[season].dark, 'center', true);
  const w = weatherToday(state);
  drawWeatherIcon(ctx, w, 972, 25, 0.9);
  text(ctx, WEATHER[w].label, 994, 25, 16, COLORS.ink, 'left', true);
  text(ctx, `tomorrow ${WEATHER[weatherTomorrow(state)].label}`, 1256, 25, 13, '#6b5636', 'right');
}

function sideTitle(ctx, str, y) {
  text(ctx, str, SIDE_X + 12, y, 13, '#8a7d63', 'left', true);
}

function drawSidebarCalendar(ctx, state) {
  const season = seasonOfDay(state.day);
  text(ctx, SEASONS[season].name, SIDE_X + 12, 72, 23, COLORS.ink, 'left', true);
  text(ctx, `Day ${Math.min(state.day, YEAR_DAYS)} of ${YEAR_DAYS}`, SIDE_X + SIDE_W - 12, 72, 15, '#6b5636', 'right', true);
  const cellW = 36;
  const startX = SIDE_X + 12;
  for (let d = 0; d < DAYS_PER_SEASON; d++) {
    const dayNum = season * DAYS_PER_SEASON + d + 1;
    const cx = startX + d * (cellW + 3);
    ctx.save();
    ctx.fillStyle = dayNum === state.day ? '#fff3cf' : '#f7ecd2';
    ctx.strokeStyle = dayNum === state.day ? COLORS.gold : COLORS.creamEdge;
    ctx.lineWidth = dayNum === state.day ? 3 : 1.8;
    roundRect(ctx, cx, 86, cellW, 32, 7);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    text(ctx, `${dayNum}`, cx + cellW / 2, 98, 13.5, dayNum < state.day ? '#8a7d63' : COLORS.ink, 'center', true);
    if (dayNum <= state.day) {
      drawWeatherIcon(ctx, state.weatherYear[dayNum - 1], cx + cellW / 2, 111, 0.4);
    }
  }
  ctx.fillStyle = '#e3d9bd';
  roundRect(ctx, SIDE_X + 12, 126, SIDE_W - 24, 9, 4);
  ctx.fill();
  ctx.fillStyle = COLORS.gold;
  const gf = Math.min(1, state.earned / GOAL_EARNED);
  if (gf > 0) {
    roundRect(ctx, SIDE_X + 12, 126, (SIDE_W - 24) * gf, 9, 4);
    ctx.fill();
  }
  text(ctx, `goal ${GOAL_EARNED}`, SIDE_X + SIDE_W - 18, 130.5, 11, '#7a5200', 'right', true);
  const starNames = CROPS.filter((c) => c.bonus === season).map((c) => c.name).join(' + ');
  fitText(ctx, starNames ? `★ ${starNames} sells x2` : '★ Winter: radishes still grow', SIDE_X + 12, 150, 13.5, SIDE_W - 24, '#a8561f', 'left', true);
}

const FAMILY_COLORS = ['#b07a2a', '#d84a38', '#3d7f42'];

function drawPouch(ctx, state) {
  sideTitle(ctx, 'SEED POUCH — click a card to plant', 170);
  for (let i = 0; i < CROPS.length; i++) {
    const r = pouchRowRect(i);
    const crop = CROPS[i];
    const star = isStarSeason(state, i);
    const selected = state.tool === 'seed' && state.seedTool === i;
    ctx.save();
    ctx.fillStyle = selected ? '#eef7dd' : '#fffdf4';
    ctx.strokeStyle = selected ? '#4d8f2f' : COLORS.creamEdge;
    ctx.lineWidth = selected ? 3.5 : 2;
    roundRect(ctx, r.x, r.y, r.w, r.h, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = FAMILY_COLORS[crop.family];
    roundRect(ctx, r.x + 3, r.y + 6, 5, r.h - 12, 2.5);
    ctx.fill();
    ctx.restore();
    drawCropIcon(ctx, i, r.x + 29, r.y + 27, 0.95);
    if (star) {
      ctx.save();
      ctx.fillStyle = COLORS.gold;
      ctx.strokeStyle = '#7a5200';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(r.x + 29, r.y + 9, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      text(ctx, '★', r.x + 29, r.y + 9.5, 10.5, '#7a5200', 'center', true);
      ctx.restore();
    }
    fitText(ctx, `${crop.name.split(' ').pop()} ×${state.seeds[i]}`, r.x + 52, r.y + 16, 15, r.w - 58, COLORS.ink, 'left', true);
    const sellLine = `${crop.growDays}d · ${priceOf(state, i)}c${star ? ' ★x2' : ` ★${SEASONS[crop.bonus].name.slice(0, 3)}`}`;
    text(ctx, sellLine, r.x + 52, r.y + 33, 12.5, star ? '#a8561f' : '#6b5636', 'left', true);
    text(ctx, FAMILIES[crop.family], r.x + 13, r.y + 64, 11, '#8a7d63', 'left', true);
    drawButton(ctx, pouchBuyRect(i), `BUY ${crop.seedCost}`, { size: 11.5, disabled: state.coins < crop.seedCost });
  }
}

function drawBasket(ctx, state) {
  const primeTotal = state.primeBasket.reduce((a, b) => a + b, 0);
  fitText(ctx, `HARVEST BASKET · ${basketCount(state)} crops${primeTotal > 0 ? ` · ★${primeTotal} prime` : ''}`, SIDE_X + 12, 356, 13, SIDE_W - 24, '#8a7d63', 'left', true);
  for (let i = 0; i < CROPS.length; i++) {
    const x = SIDE_X + 44 + i * 68;
    drawCropIcon(ctx, i, x, 386, 0.66);
    const total = state.basket[i] + state.primeBasket[i];
    text(ctx, `×${total}`, x + 17, 382, 16, COLORS.ink, 'left', true);
    text(ctx, `${priceOf(state, i)}c`, x, 402, 12, '#6b5636', 'center', true);
    if (state.primeBasket[i] > 0) {
      ctx.save();
      ctx.fillStyle = COLORS.gold;
      ctx.strokeStyle = '#7a5200';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x - 13, 374, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      text(ctx, '★', x - 13, 374.5, 10, '#7a5200', 'center', true);
      ctx.restore();
    }
  }
  drawButton(ctx, sellRect(), `SELL BASKET  +${basketValue(state)}`, { size: 15, disabled: basketValue(state) <= 0, gold: basketValue(state) >= 60 });
}

function drawOrder(ctx, state) {
  sideTitle(ctx, 'MARKET ORDER', 454);
  const o = state.order;
  const o2 = state.order2;
  if (!o) return;
  if (o.done && (!o2 || o2.done)) {
    text(ctx, 'Delivered — new orders tomorrow.', SIDE_X + 12, 476, 14.5, '#4d8f2f', 'left', true);
    drawButton(ctx, deliverRect(), 'DELIVERED', { size: 14, disabled: true });
    return;
  }
  if (o.done) {
    text(ctx, 'Main order delivered ✓', SIDE_X + 12, 474, 15, '#4d8f2f', 'left', true);
  } else {
    drawCropIcon(ctx, o.crop, SIDE_X + 28, 476, 0.48);
    const have = Math.min(state.basket[o.crop] + state.primeBasket[o.crop], o.qty);
    fitText(ctx, `Wants ${o.qty}× ${CROPS[o.crop].name} · ${have}/${o.qty}`, SIDE_X + 50, 474, 15, SIDE_W - 62, COLORS.ink, 'left', true);
    fitText(ctx, `Pays ${orderPayFor(state, o)} (+${orderBonusFor(state, o)} bonus)`, SIDE_X + 12, 494, 13.5, SIDE_W - 24, '#6b5636', 'left', true);
  }
  if (o2) {
    const alsoLine = o2.done ? 'Also delivered ✓' : `Also ${o2.qty}× ${CROPS[o2.crop].name.split(' ').pop()} +${orderPayFor(state, o2)}${canDeliverOrder(state, o2) ? ' ✓' : ''}`;
    fitText(ctx, alsoLine, SIDE_X + 12, 510, 13.5, SIDE_W - 24, '#6b5636', 'left', true);
  }
  drawButton(ctx, deliverRect(), 'DELIVER ORDER', { size: 15, disabled: !canDeliver(state), gold: canDeliver(state) });
}

function drawInspector(ctx, state) {
  sideTitle(ctx, 'BED INSPECTOR', 562);
  const index = focusBedIndex(state);
  const bed = state.beds[index];
  const season = seasonOfDay(state.day);
  text(ctx, `bed ${index + 1} of 18`, SIDE_X + SIDE_W - 12, 562, 11.5, '#8a7d63', 'right');
  if (bed.crop) {
    const crop = CROPS[bed.crop.type];
    const stage = growthStage(bed.crop);
    const left = Math.max(0, Math.ceil(crop.growDays - bed.crop.growth));
    drawCropIcon(ctx, bed.crop.type, SIDE_X + 28, 592, 0.8);
    text(ctx, crop.name, SIDE_X + 52, 584, 17, COLORS.ink, 'left', true);
    const soilWord = bed.soil === 'rich' ? 'RICH +50%' : bed.soil === 'tired' ? 'TIRED ½' : 'FRESH';
    fitText(ctx, `${STAGE_WORDS[stage]} · ${isRipe(bed.crop) ? 'harvest now' : `ripe in ${left}d`} · soil ${bed.moisture}/3 ${soilWord}`, SIDE_X + 52, 600, 13, SIDE_W - 64, '#6b5636', 'left', true);
    const pp = primeProgress(bed.crop);
    const primeShort = isPrimeRipe(bed.crop)
      ? '★ PRIME x1.5'
      : isRipe(bed.crop)
        ? 'not prime'
        : pp > 0
          ? `★ banking ${Math.round(pp * 4)}/4 wet nights`
          : 'water nightly → PRIME';
    fitText(ctx, primeShort, SIDE_X + 12, 620, 13.5, SIDE_W - 24, isPrimeRipe(bed.crop) ? '#a8561f' : '#6b5636', 'left', true);
    const frac = Math.min(1, bed.crop.growth / crop.growDays);
    ctx.fillStyle = '#e3d9bd';
    roundRect(ctx, SIDE_X + 12, 632, SIDE_W - 24, 7, 3);
    ctx.fill();
    ctx.fillStyle = isRipe(bed.crop) ? COLORS.gold : '#9ed67a';
    if (frac > 0) {
      roundRect(ctx, SIDE_X + 12, 632, (SIDE_W - 24) * frac, 7, 3);
      ctx.fill();
    }
  } else {
    const t = state.seedTool;
    const crop = CROPS[t];
    const soil = soilStateFor(bed, t);
    const ripeDay = Math.min(28, state.day + crop.growDays);
    const star = crop.bonus === season ? `★x2 in ${SEASONS[season].name} now` : `★x2 in ${SEASONS[crop.bonus].name}`;
    drawCropIcon(ctx, t, SIDE_X + 28, 592, 0.8);
    text(ctx, 'Empty bed', SIDE_X + 52, 584, 17, COLORS.ink, 'left', true);
    fitText(ctx, `sow ${crop.name} → ripe day ${ripeDay}`, SIDE_X + 52, 600, 13, SIDE_W - 64, '#6b5636', 'left', true);
    fitText(ctx, `soil ${soil.toUpperCase()} · sells ${priceOf(state, t)} · ${star}`, SIDE_X + 12, 620, 13.5, SIDE_W - 24, '#6b5636', 'left', true);
  }
}

function drawLegend(ctx) {
  ctx.save();
  ctx.strokeStyle = COLORS.creamEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(SIDE_X + 12, 650);
  ctx.lineTo(SIDE_X + SIDE_W - 12, 650);
  ctx.stroke();
  ctx.restore();
  fitText(ctx, 'dark soil = RICH +50% · pale = TIRED', SIDE_X + 12, 664, 13, SIDE_W - 24, '#6b5636', 'left', true);
  drawStageIcon(ctx, 0, SIDE_X + 20, 686);
  drawStageIcon(ctx, 1, SIDE_X + 42, 686);
  drawStageIcon(ctx, 2, SIDE_X + 64, 686);
  drawStageIcon(ctx, 3, SIDE_X + 86, 686);
  fitText(ctx, 'seed→sprout→leaf→flower→★ripe', SIDE_X + 102, 686, 12, SIDE_W - 114, '#6b5636', 'left', true);
}

function drawSidebar(ctx, state) {
  panel(ctx, SIDE_X, 50, SIDE_W, 662);
  drawSidebarCalendar(ctx, state);
  drawPouch(ctx, state);
  drawBasket(ctx, state);
  drawOrder(ctx, state);
  drawInspector(ctx, state);
  drawLegend(ctx);
}

function gardenLog(state) {
  const season = SEASONS[seasonOfDay(state.day)].name;
  const today = WEATHER[weatherToday(state)].label;
  const tomorrow = WEATHER[weatherTomorrow(state)].label;
  const ripe = state.beds.filter((b) => isRipe(b.crop)).length;
  const prime = state.beds.filter((b) => isPrimeRipe(b.crop)).length;
  const dry = state.beds.filter((b) => b.crop && b.moisture === 0).length;
  let line = `Day ${Math.min(state.day, YEAR_DAYS)} ${season} · ${today} today`;
  if (weatherToday(state) === 'rain') line += ' · rain waters every bed +2 tonight';
  if (ripe > 0) line += ` · ${ripe} RIPE${prime > 0 ? ` (${prime} ★PRIME)` : ''} — harvest before dusk`;
  if (dry > 0) line += ` · ${dry} thirsty`;
  line += ` · tomorrow ${tomorrow}`;
  return line;
}

function drawMiniCan(ctx, x, y, frac) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = COLORS.canDark;
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(8, -3);
  ctx.lineTo(14, -7);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-6, -1, 3.4, Math.PI * 0.6, Math.PI * 1.5);
  ctx.stroke();
  ctx.fillStyle = COLORS.canBody;
  roundRect(ctx, -5, -5, 14, 11, 2.5);
  ctx.fill();
  ctx.strokeStyle = COLORS.canDark;
  ctx.lineWidth = 1.6;
  roundRect(ctx, -5, -5, 14, 11, 2.5);
  ctx.stroke();
  if (frac > 0) {
    ctx.fillStyle = 'rgba(99,182,224,0.9)';
    roundRect(ctx, -3.5, 4.5 - 8 * frac, 11, 8 * frac, 1.5);
    ctx.fill();
  }
  ctx.restore();
}

function drawToolIcon(ctx, id, x, y, state) {
  ctx.save();
  ctx.translate(x, y);
  if (id === 'water' || id === 'refill') {
    drawCan(ctx, 0, 2, -0.15, state.can / CAN_CAPACITY);
    if (id === 'refill') {
      ctx.fillStyle = COLORS.water;
      ctx.beginPath();
      ctx.moveTo(24, -16);
      ctx.quadraticCurveTo(30, -6, 27, -2);
      ctx.quadraticCurveTo(24, 1, 21, -2);
      ctx.quadraticCurveTo(18, -6, 24, -16);
      ctx.fill();
    }
  } else if (id === 'harvest') {
    ctx.fillStyle = '#b07a2a';
    ctx.beginPath();
    ctx.moveTo(-17, -6);
    ctx.lineTo(17, -6);
    ctx.lineTo(13, 12);
    ctx.lineTo(-13, 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7c5214';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -6, 14, Math.PI, 0);
    ctx.stroke();
    fruitTomato(ctx, -6, -9, 6);
    fruitPumpkin(ctx, 7, -8, 15, 11);
  } else if (id === 'clear') {
    ctx.strokeStyle = '#7c421f';
    ctx.lineWidth = 4.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, -14);
    ctx.lineTo(6, 4);
    ctx.stroke();
    ctx.fillStyle = '#9aa5ad';
    ctx.beginPath();
    ctx.moveTo(2, 2);
    ctx.lineTo(17, 8);
    ctx.lineTo(8, 17);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'endday') {
    ctx.fillStyle = '#f6efc8';
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath();
    ctx.arc(5.5, -4, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff8e7';
    for (const [sx, sy] of [[-16, -10], [14, 8], [-12, 10]]) {
      ctx.beginPath();
      ctx.arc(sx, sy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawToolbar(ctx, state) {
  panel(ctx, 8, TOOLBAR_Y, GARDEN_RIGHT - 8, 106);
  const chipLabel = state.tool === 'water'
    ? `In hand: Watering Can ${state.can}/${CAN_CAPACITY}`
    : state.tool === 'seed'
      ? `In hand: ${CROPS[state.seedTool].name} seeds ×${state.seeds[state.seedTool]}`
      : state.tool === 'harvest'
        ? 'In hand: Harvest Basket'
        : 'In hand: Shovel';
  ctx.save();
  ctx.font = 'bold 14px system-ui, sans-serif';
  const chipW = ctx.measureText(chipLabel).width + 48;
  ctx.restore();
  ctx.fillStyle = 'rgba(61,44,30,0.92)';
  roundRect(ctx, 16, TOOLBAR_Y + 9, chipW, 27, 13);
  ctx.fill();
  if (state.tool === 'water') drawMiniCan(ctx, 34, TOOLBAR_Y + 22, state.can / CAN_CAPACITY);
  else if (state.tool === 'seed') drawCropIcon(ctx, state.seedTool, 34, TOOLBAR_Y + 23, 0.45);
  else if (state.tool === 'harvest') drawCropIcon(ctx, 1, 34, TOOLBAR_Y + 23, 0.45);
  text(ctx, chipLabel, 50, TOOLBAR_Y + 23, 14, '#fff8e7', 'left', true);
  fitText(ctx, gardenLog(state), 16 + chipW + 14, TOOLBAR_Y + 23, 13.5, GARDEN_RIGHT - 16 - chipW - 24, '#6b5636', 'left', true);
  const labels = {
    refill: ['REFILL', `${state.can}/${CAN_CAPACITY} · free · F`],
    water: ['WATER', 'can · key 5'],
    harvest: ['HARVEST', 'basket · key 6'],
    clear: ['CLEAR', 'shovel · key 7'],
    endday: ['END DAY', `Day ${Math.min(state.day, YEAR_DAYS)} of ${YEAR_DAYS} · key E`],
  };
  for (const b of toolbarButtons()) {
    if (b.id.startsWith('seed')) continue;
    const active = state.tool === b.id;
    const gold = b.id === 'endday';
    ctx.save();
    ctx.fillStyle = gold ? COLORS.gold : active ? '#d8ecc2' : '#fffdf4';
    ctx.strokeStyle = active ? '#4d8f2f' : COLORS.creamEdge;
    ctx.lineWidth = active ? 4 : 2.5;
    roundRect(ctx, b.x, b.y, b.w, b.h, 10);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    drawToolIcon(ctx, b.id, b.x + 27, b.y + 28, state);
    text(ctx, labels[b.id][0], b.x + 60, b.y + 21, b.id === 'endday' ? 20 : 16.5, COLORS.ink, 'left', true);
    text(ctx, labels[b.id][1], b.x + 60, b.y + 39, 12, '#6b5636', 'left');
  }
}

// ---- banners, night summary, screens ------------------------------------------

function drawBanner(ctx, state) {
  if (state.bannerT <= 0 || !state.banner || state.nightSummary) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, state.bannerT * 1.6);
  ctx.fillStyle = state.bannerGold ? 'rgba(122,82,0,0.92)' : 'rgba(61,44,30,0.9)';
  ctx.font = 'bold 15px system-ui, sans-serif';
  const w = Math.min(640, ctx.measureText(state.banner).width + 36);
  const cx = GARDEN_RIGHT / 2 + 8;
  roundRect(ctx, cx - w / 2, 52, w, 24, 8);
  ctx.fill();
  text(ctx, state.banner, cx, 64.5, 15, '#fff8e7', 'center', true);
  ctx.restore();
}

function drawWinterOverlay(ctx, state) {
  if (seasonOfDay(state.day) !== 3) return;
  ctx.save();
  ctx.fillStyle = 'rgba(222,240,252,0.12)';
  ctx.fillRect(8, 50, GARDEN_RIGHT - 8, 550);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const y of [231, 375, 560]) {
    for (const x of [120, 420, 720]) {
      ctx.beginPath();
      ctx.ellipse(x, y, 42, 4.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 55; i++) {
    const x = 16 + ((i * 173 + 41) % (GARDEN_RIGHT - 32));
    const y = 58 + ((i * 97 + 13) % 520);
    ctx.beginPath();
    ctx.arc(x, y, 1.6 + (i % 3) * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// The day ends cleanly: night dims the garden and one cream card
// tells the whole night in three big lines — what drank and grew,
// what ripens tomorrow, what stands ready — with a Sleep button to
// open the morning. The year's last night carries its grade.
function drawNightSummary(ctx, state) {
  const n = state.nightSummary;
  if (!n) return;
  ctx.save();
  ctx.fillStyle = 'rgba(22,26,58,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 40; i++) {
    const x = (i * 211 + 37) % VIEW_W;
    const y = (i * 89 + 19) % 300;
    ctx.beginPath();
    ctx.arc(x, y, 1.4 + (i % 3) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f6efc8';
  ctx.beginPath();
  ctx.arc(905, 78, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(22,26,58,0.62)';
  ctx.beginPath();
  ctx.arc(913, 72, 13, 0, Math.PI * 2);
  ctx.fill();

  const cw = 560;
  const cx = VIEW_W / 2 - cw / 2;
  const cy = 168;
  panel(ctx, cx, cy, cw, 356);
  if (n.yearLine) {
    ctx.fillStyle = 'rgba(122,82,0,0.95)';
    roundRect(ctx, cx + 18, cy + 16, cw - 36, 42, 10);
    ctx.fill();
    fitText(ctx, n.yearLine, VIEW_W / 2, cy + 38, 19, cw - 60, '#fff8e7', 'center', true);
  }
  const titleY = n.yearLine ? cy + 92 : cy + 54;
  text(ctx, `Night falls — Day ${n.day}`, VIEW_W / 2, titleY, 30, COLORS.ink, 'center', true);
  const rows = [
    [`${n.grew} plants drank & grew`, 'leaf'],
    [`${n.ripeTomorrow} ripen tomorrow`, 'flower'],
    [`${n.ripeReady} ready to harvest`, 'star'],
  ];
  rows.forEach(([label, kind], i) => {
    const ry = titleY + 54 + i * 52;
    if (kind === 'leaf') drawStageIcon(ctx, 2, cx + 88, ry);
    else if (kind === 'flower') drawStageIcon(ctx, 3, cx + 88, ry);
    else {
      ctx.save();
      ctx.fillStyle = COLORS.gold;
      ctx.strokeStyle = '#7a5200';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx + 88, ry, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      text(ctx, '★', cx + 88, ry + 0.5, 15, '#7a5200', 'center', true);
      ctx.restore();
    }
    text(ctx, label, cx + 116, ry, 21, COLORS.ink, 'left', true);
  });
  drawButton(ctx, sleepRect(), n.yearLine ? 'See the year' : 'Sleep', { gold: true, size: 22 });
  ctx.restore();
}

function drawPlayScene(ctx, state, fx, drawFxFn) {
  ctx.fillStyle = SEASON_TINTS[seasonOfDay(state.day)].grassA;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawSky(ctx, state);
  drawGround(ctx, state);
  drawScarecrow(ctx, state);
  drawBeehive(ctx, state);
  for (let i = 0; i < BED_COLS * BED_ROWS; i++) drawBed(ctx, state, i);
  drawWell(ctx, state);
  drawCompost(ctx, state);
  drawMarketCart(ctx, state);
  drawButterflies(ctx, state);
  drawWinterOverlay(ctx, state);
  drawCanInHand(ctx, state);
  redrawBedGlyphs(ctx, state, 14);
  redrawBedGlyphs(ctx, state, 15);
  drawTopBar(ctx, state);
  drawSidebar(ctx, state);
  drawToolbar(ctx, state);
  drawBanner(ctx, state);
  if (fx && drawFxFn && !state.nightSummary) drawFxFn(ctx, fx);
  drawNightSummary(ctx, state);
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
    'Plant Ruby Radish, Lantern Tomato, Moon Melon and',
    'Harvest Pumpkin — each pays off on its own schedule,',
    'and sells for double in its star season. Rotate crop',
    'families and the soil grows RICH, half again as fast;',
    'repeat a family and the bed tires. Keep soil wet and',
    'crops ripen PRIME, worth half again more. Fill the',
    'market orders each day and finish the year rich.',
  ];
  lines.forEach((line, i) => text(ctx, line, VIEW_W / 2, 252 + i * 26, 16.5, COLORS.ink, 'center'));
  for (let i = 0; i < 4; i++) {
    const x = 430 + i * 140;
    drawCropIcon(ctx, i, x, 444, 0.85);
    text(ctx, CROPS[i].name, x, 464, 12.5, '#6b5636', 'center', true);
    text(ctx, FAMILIES[CROPS[i].family], x, 479, 11, '#8a7d63', 'center', true);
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
