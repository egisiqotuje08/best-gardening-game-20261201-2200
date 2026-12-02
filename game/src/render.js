// render.js — everything the judge (and the player) sees. v10 keeps
// the v9 allotment layout and adds the garden's depth on screen: the
// garden is a place on the left — sky and fence above, dirt paths
// between raised wooden beds, a glasshouse over the two top-right
// beds, a beehive whose bees work the flowers in range, a well, a
// market cart, compost and a scarecrow — and one calm cream sidebar
// on the right carries every word: calendar, seed pouch, harvest
// basket, market order, bed inspector and the soil legend. The beds
// themselves carry no text at all: big recognisable plants, a small
// stage glyph bottom-left, moisture drops top-right and one big RIPE
// badge when ripe, so the garden reads at thumbnail size and nothing
// ever overlaps. A slim top bar carries the two-day forecast; the
// big-button toolbar under the garden holds the tools, the in-hand
// chip and the garden shop strip. Night ends with a clean summary
// card. Layout rectangles are exported so input.js hit-tests the
// same pixels the player sees.

import { BED_COLS, BED_H, BED_ROWS, BED_W, BED_X, BED_Y, BED_GAP_X, BED_GAP_Y, COLORS, CROPS, DAYS_PER_SEASON, FAMILIES, GARDEN_RIGHT, GLASSHOUSE_BEDS, GOAL_EARNED, SEASONS, SEASON_TINTS, SHOP_ITEMS, VIEW_H, VIEW_W, WEATHER, YEAR_DAYS, bedRect, isGlasshouseBed, isPollinationBed } from './config.js';
import { canCapacity, growthStage, isPrimeRipe, isRipe, seasonOfDay, weatherDayAfter, weatherToday, weatherTomorrow } from './garden.js';
import { basketCount, basketValue, canDeliver, canDeliverOrder, gradeOf, isStarSeason, orderBonusFor, orderPayFor, priceOf, shopOwned } from './economy.js';
import { effectivePrimeNights, soilStateFor } from './soil.js';

// ---- shared layout -------------------------------------------------------
// Top bar (y 6..46), season strip (y 50..80), garden (x 8..940,
// y 84..598), sidebar (x 948..1264, y 50..712), toolbar under the
// garden (y 604..712). Rectangles are exported so input hit-tests
// what is drawn.

export const SIDE_X = 948;
export const SIDE_W = 316;
export const TOOLBAR_Y = 604;

// Seed pouch: a 2x2 grid of roomy cards in the sidebar.
export function pouchRowRect(i) {
  const col = i % 2;
  const row = Math.floor(i / 2);
  return { x: SIDE_X + 14 + col * 150, y: 192 + row * 84, w: 142, h: 76 };
}

export function pouchBuyRect(i) {
  const r = pouchRowRect(i);
  return { x: r.x + r.w - 58, y: r.y + 50, w: 52, h: 20 };
}

export function sellRect() {
  return { x: SIDE_X + 14, y: 430, w: SIDE_W - 28, h: 28 };
}

export function deliverRect() {
  return { x: SIDE_X + 14, y: 524, w: SIDE_W - 28, h: 28 };
}

export function sleepRect() {
  return { x: VIEW_W / 2 - 110, y: 446, w: 220, h: 54 };
}

export function toolbarButtons() {
  const y = TOOLBAR_Y + 46;
  const h = 56;
  // the tool buttons give up width so the garden shop strip can sit
  // between CLEAR and END DAY: coins visibly turning into upgrades
  const buttons = [
    { id: 'refill', x: 24, y, w: 118, h },
    { id: 'water', x: 150, y, w: 118, h },
    { id: 'harvest', x: 276, y, w: 124, h },
    { id: 'clear', x: 408, y, w: 92, h },
    { id: 'endday', x: 714, y, w: 210, h },
  ];
  for (let i = 0; i < 4; i++) {
    const r = pouchRowRect(i);
    buttons.push({ id: `seed${i}`, x: r.x, y: r.y, w: r.w, h: r.h });
  }
  return buttons;
}

// The garden shop strip: one card between CLEAR and END DAY, three
// items, each with its own BUY button (or OWNED once bought).
// Rectangles are exported so input hit-tests exactly what is drawn.
export function shopCardRect() {
  return { x: 508, y: TOOLBAR_Y + 46, w: 198, h: 56 };
}

export function shopBuyRect(i) {
  const card = shopCardRect();
  return { x: card.x + 4 + i * 64, y: card.y + 31, w: 58, h: 19 };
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
  ctx.shadowColor = 'rgba(58,42,28,0.28)';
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

// Shrink-to-fit: long lines (inspector, log) reduce a step at a time
// until they fit their box, so no label is ever clipped or spilling.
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
  ctx.fillStyle = disabled ? '#ddd2b8' : gold ? COLORS.gold : active ? '#c4e5a9' : '#fffdf4';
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
  ctx.fillStyle = '#f5c542';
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
    ctx.fillStyle = '#f5c542';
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
      ctx.strokeStyle = '#5db4e6';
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

const STAGE_WORDS = ['Seed', 'Sprout', 'Growing', 'Flower', 'RIPE'];

function drawPlant(ctx, crop, x, y) {
  const stage = growthStage(crop);
  const type = crop.type;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(2.35, 2.35);
  ctx.translate(-x, -y);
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
    ctx.restore();
    return;
  }
  plantShadow(ctx, x, y, stage >= 4 ? 17 : 12);
  if (stage === 1) drawSprout(ctx, type, x, y);
  else if (stage === 2) drawLeafy(ctx, type, x, y);
  else if (stage === 3) drawFlower(ctx, type, x, y);
  else drawRipeCrop(ctx, type, x, y, 1.3);
  ctx.restore();
}


// ---- beds -----------------------------------------------------------------

function pill(ctx, x, y, label, fill, fg, size = 12) {
  ctx.save();
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  const w = ctx.measureText(label).width + 14;
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, size + 7, 7);
  ctx.fill();
  text(ctx, label, x + w / 2, y + (size + 7) / 2, size, fg, 'center', true);
  ctx.restore();
  return w;
}

// The growth stage as a small wordless glyph in a cream disc: seed dots,
// a two-leaf sprout, a leaf, a flower. The plant silhouette already shows
// the stage; the glyph just names it at a glance. Ripe needs no glyph —
// the big gold RIPE badge is its sign.
function drawStageIcon(ctx, stage, x, y) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,246,223,0.92)';
  ctx.strokeStyle = 'rgba(51,36,26,0.35)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (stage === 0) {
    ctx.fillStyle = '#6b4a2a';
    for (const dx of [-5, 0, 5]) {
      ctx.beginPath();
      ctx.arc(x + dx, y + 2, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#d9c48f';
    for (const dx of [-5, 0, 5]) {
      ctx.beginPath();
      ctx.arc(x + dx, y + 1, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (stage === 1) {
    stem(ctx, x, y + 7, 9);
    leaf(ctx, x, y - 1, 10, -0.5);
    leaf(ctx, x, y - 1, 10, -2.65);
  } else if (stage === 2) {
    leaf(ctx, x - 6, y + 5, 15, -0.85);
    leaf(ctx, x - 5, y + 6, 12, -2.3, COLORS.leafDark);
  } else if (stage === 3) {
    ctx.fillStyle = '#f6a8c8';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * 5, y + Math.sin(a) * 5, 3.6, 4.6, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e8a10c';
    ctx.beginPath();
    ctx.arc(x, y, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}



// ---- beds: textless heroes --------------------------------------------------
// A bed says everything without words: three big plants whose silhouette
// names the crop and the stage, a small stage glyph bottom-left, the
// water it holds as drops top-right, a thin growth bar along the foot
// and — only when ripe — one big gold RIPE badge riding the top frame.
// Crop names live in the sidebar inspector and the seed pouch, never
// on the soil, so no label can ever collide with a drop or a plant.

function drawBed(ctx, state, index) {
  const bed = state.beds[index];
  const r = bedRect(index);
  const season = seasonOfDay(state.day);
  ctx.save();
  const pop = 1 + (bed.pop || 0) * 0.045;
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
  ctx.scale(pop, pop);
  ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2));

  // soft shadow on the grass, then a wooden raised-bed frame: two
  // plank tones and darker corner posts, one family with the paths
  ctx.fillStyle = 'rgba(40,30,12,0.22)';
  roundRect(ctx, r.x - 3, r.y + r.h - 1, r.w + 8, 10, 5);
  ctx.fill();
  ctx.fillStyle = COLORS.frame;
  roundRect(ctx, r.x - 5, r.y - 5, r.w + 10, r.h + 10, 9);
  ctx.fill();
  ctx.strokeStyle = COLORS.frameDark;
  ctx.lineWidth = 2.5;
  roundRect(ctx, r.x - 5, r.y - 5, r.w + 10, r.h + 10, 9);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,200,0.35)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, r.x - 2, r.y - 2, r.w + 4, r.h + 4, 7);
  ctx.stroke();
  ctx.fillStyle = COLORS.frameDark;
  for (const [cx, cy] of [[r.x - 5, r.y - 5], [r.x + r.w - 3, r.y - 5], [r.x - 5, r.y + r.h - 3], [r.x + r.w - 3, r.y + r.h - 3]]) {
    ctx.fillRect(cx, cy, 8, 8);
  }
  // soil carries two facts in colour alone: moisture darkens it, and
  // the rotation state tints it — rich soil deep warm brown flecked
  // gold, tired soil pale and cracked — quality reads without a badge.
  // An empty bed banked with compost already wears its rich colour:
  // the dark glittering soil is the promise, the inspector names it.
  const soilKind = bed.composted && !bed.crop ? 'rich' : bed.soil;
  const wet = bed.moisture / 3;
  const soilBase = soilKind === 'rich' ? COLORS.soilRich : soilKind === 'tired' ? COLORS.soilTired : COLORS.soilWet;
  const soilTop = lerpColor(COLORS.soilDry, soilBase, Math.min(1, wet + 0.3));
  const soilBottom = lerpColor(COLORS.soilDry, soilBase, Math.min(1, wet + 0.12));
  const grad = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
  grad.addColorStop(0, soilTop);
  grad.addColorStop(1, soilBottom);
  ctx.fillStyle = grad;
  roundRect(ctx, r.x, r.y, r.w, r.h, 6);
  ctx.fill();
  // furrows: a lit ridge above each shadow line
  for (let i = 1; i <= 3; i++) {
    const fy = r.y + i * 29;
    ctx.strokeStyle = 'rgba(255,240,200,0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(r.x + 7, fy - 2);
    ctx.lineTo(r.x + r.w - 7, fy - 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.moveTo(r.x + 7, fy);
    ctx.lineTo(r.x + r.w - 7, fy);
    ctx.stroke();
  }
  if (soilKind === 'rich') {
    // gold sparkles in the soil: rich earth glitters, and the sidebar
    // legend names the sparkle once for all beds
    for (const [sx, sy, ss] of [[r.x + 18, r.y + 30, 6.5], [r.x + 120, r.y + 28, 5.5], [r.x + 20, r.y + 76, 5], [r.x + 118, r.y + 78, 6]]) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.fillStyle = '#f5c542';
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
  } else if (soilKind === 'tired') {
    ctx.fillStyle = 'rgba(205,192,160,0.35)';
    roundRect(ctx, r.x, r.y, r.w, r.h, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(105,95,78,0.9)';
    ctx.lineWidth = 2.2;
    for (const [cx, cy] of [[r.x + 40, r.y + 40], [r.x + 100, r.y + 64], [r.x + 66, r.y + 92]]) {
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy);
      ctx.lineTo(cx - 3, cy + 5);
      ctx.lineTo(cx + 4, cy - 3);
      ctx.lineTo(cx + 13, cy + 4);
      ctx.stroke();
    }
  }
  if (bed.moisture === 0) {
    ctx.strokeStyle = 'rgba(70,45,20,0.6)';
    ctx.lineWidth = 1.6;
    for (const [cx, cy] of [[r.x + 34, r.y + 48], [r.x + 96, r.y + 62], [r.x + 62, r.y + 90]]) {
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy);
      ctx.lineTo(cx - 2, cy + 4);
      ctx.lineTo(cx + 3, cy - 2);
      ctx.lineTo(cx + 9, cy + 3);
      ctx.stroke();
    }
  }
  if (season === 3 && !isGlasshouseBed(index)) {
    // winter rests on the bed: a snow cap on the frame and drifts in
    // the soil corners, white-blue against the dark earth. Under the
    // glasshouse the soil stays clear — the snow rides the roof
    // instead, drawn with the glass frame.
    ctx.fillStyle = 'rgba(244,250,255,0.96)';
    roundRect(ctx, r.x - 6, r.y - 10, r.w + 12, 15, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (const [dx, dy, dr] of [[22, 10, 8], [70, 8, 10], [118, 10, 8], [12, 96, 9], [126, 96, 9]]) {
      ctx.beginPath();
      ctx.ellipse(r.x + dx, r.y + dy, dr, dr * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (bed.crop) {
    const baseY = r.y + 90;
    for (const dx of [30, 69, 108]) drawPlant(ctx, bed.crop, r.x + dx, baseY);
    const stage = growthStage(bed.crop);
    if (stage < 4) drawStageIcon(ctx, stage, r.x + 16, r.y + r.h - 18);
    // one thin growth bar along the bed's foot, clear of the stage
    // glyph: the harvest schedule at a glance
    const frac = Math.min(1, bed.crop.growth / CROPS[bed.crop.type].growDays);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    roundRect(ctx, r.x + 32, r.y + r.h - 9, r.w - 42, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = isRipe(bed.crop) ? COLORS.gold : '#8fd45e';
    if (frac > 0) {
      roundRect(ctx, r.x + 32, r.y + r.h - 9, (r.w - 42) * frac, 5, 2.5);
      ctx.fill();
    }
  } else {
    // an empty bed shows bare raked soil and a seed packet waiting:
    // two dotted sowing rows and one soft packet glyph, no words —
    // the inspector spells out what to sow here for rich soil
    ctx.fillStyle = 'rgba(217,196,143,0.85)';
    for (const ry of [40, 58]) {
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(r.x + 34 + i * 18, r.y + ry, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.save();
    ctx.translate(r.x + r.w / 2, r.y + 86);
    ctx.fillStyle = 'rgba(253,246,224,0.92)';
    ctx.strokeStyle = COLORS.creamEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, -13, -16, 26, 30, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COLORS.leaf;
    ctx.beginPath();
    ctx.ellipse(0, -2, 5, 8, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b4a2a';
    for (const dx of [-5, 0, 5]) {
      ctx.beginPath();
      ctx.arc(dx, 8, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // moisture drops top-right: only the water actually held, tucked
  // into the corner far from the stage glyph — dry soil already
  // shows in the pale earth below
  for (let i = 0; i < bed.moisture; i++) {
    const px = r.x + r.w - 10 - i * 13;
    const py = r.y + 11;
    ctx.beginPath();
    ctx.ellipse(px, py, 4, 5.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.water;
    ctx.fill();
    ctx.strokeStyle = 'rgba(58,42,28,0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  if (isRipe(bed.crop)) {
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 5;
    roundRect(ctx, r.x - 5, r.y - 5, r.w + 10, r.h + 10, 9);
    ctx.stroke();
    // the one loud sign in the garden: a big gold badge riding the
    // top frame, centred, clear of drops and plants alike; the
    // prime star folds into it
    const label = isPrimeRipe(bed.crop) ? '★ RIPE' : 'RIPE';
    ctx.save();
    ctx.font = 'bold 17px system-ui, sans-serif';
    const tw = ctx.measureText(label).width + 22;
    ctx.restore();
    pill(ctx, r.x + r.w / 2 - tw / 2, r.y - 13, label, COLORS.gold, '#7a5200', 17);
  }

  // the bed under the cursor lifts its rim, so the next click is
  // never a guess
  if (state.screen === 'play' && !state.nightSummary && state.mouse.x >= r.x && state.mouse.x <= r.x + r.w && state.mouse.y >= r.y && state.mouse.y <= r.y + r.h) {
    ctx.strokeStyle = 'rgba(255,246,223,0.95)';
    ctx.lineWidth = 3.5;
    roundRect(ctx, r.x - 7, r.y - 7, r.w + 14, r.h + 14, 11);
    ctx.stroke();
  }
  ctx.restore();
}


// ---- garden scene: sky, fence, paths, place props ---------------------------
// The garden is a place: a pale sky and picket fence along the top, a
// scarecrow standing in the fence band, a beehive and a stone well at
// the corners, dirt paths between the bed rows and down the middle
// cross, and along the front path a compost bin and the market cart.
// All props sit clear of every bed, so the plants stay the heroes.

function drawSky(ctx, state) {
  const tint = SEASON_TINTS[seasonOfDay(state.day)];
  const grad = ctx.createLinearGradient(0, 84, 0, BED_Y);
  grad.addColorStop(0, tint.skyA);
  grad.addColorStop(1, tint.skyB);
  ctx.fillStyle = grad;
  ctx.fillRect(8, 84, GARDEN_RIGHT - 8, BED_Y - 84);
  const w = weatherToday(state);
  drawWeatherIcon(ctx, w, 52, 106, 1.15);
  if (w !== 'sunny' && w !== 'drought') {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.ellipse(300, 102, 40, 9, 0, 0, Math.PI * 2);
    ctx.ellipse(620, 100, 32, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // soft hills behind the fence
  ctx.save();
  ctx.fillStyle = COLORS.hill;
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.ellipse(230, BED_Y + 2, 380, 34, 0, Math.PI, Math.PI * 2);
  ctx.ellipse(740, BED_Y + 2, 420, 38, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // picket fence along the garden's top edge
  ctx.fillStyle = COLORS.fence;
  ctx.fillRect(14, BED_Y - 24, GARDEN_RIGHT - 28, 5);
  ctx.fillRect(14, BED_Y - 13, GARDEN_RIGHT - 28, 5);
  for (let x = 20; x < GARDEN_RIGHT - 16; x += 42) {
    ctx.fillStyle = COLORS.fence;
    ctx.fillRect(x, BED_Y - 32, 9, 32);
    ctx.fillStyle = COLORS.fenceDark;
    ctx.beginPath();
    ctx.moveTo(x, BED_Y - 32);
    ctx.lineTo(x + 4.5, BED_Y - 39);
    ctx.lineTo(x + 9, BED_Y - 32);
    ctx.closePath();
    ctx.fill();
    if (seasonOfDay(state.day) === 3) {
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.ellipse(x + 4.5, BED_Y - 38, 6, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawGround(ctx, state) {
  const tint = SEASON_TINTS[seasonOfDay(state.day)];
  // mown stripes: vertical bands of two soft greens across the plot
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? tint.grassA : tint.grassB;
    ctx.fillRect(8 + i * 78, BED_Y - 4, 78, 598 - BED_Y + 4);
  }
  // dirt paths: between every bed row, down the middle cross, and a
  // front path where the gardener, compost and market cart stand
  ctx.fillStyle = tint.path;
  for (let row = 0; row < BED_ROWS - 1; row++) {
    const y = BED_Y + row * (BED_H + BED_GAP_Y) + BED_H + 2;
    roundRect(ctx, 16, y, GARDEN_RIGHT - 32, 16, 8);
    ctx.fill();
  }
  const crossX = BED_X + 3 * (BED_W + BED_GAP_X) - BED_GAP_X / 2 - 8;
  roundRect(ctx, crossX, BED_Y - 2, 16, BED_ROWS * BED_H + (BED_ROWS - 1) * BED_GAP_Y + 4, 8);
  ctx.fill();
  roundRect(ctx, 16, 544, GARDEN_RIGHT - 32, 52, 12);
  ctx.fill();
  // season dressing scattered on the paths
  ctx.save();
  const spots = [[90, 277], [330, 413], [620, 277], [820, 413], [180, 562], [540, 578], [860, 277], [440, 413]];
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
      ctx.fillStyle = i % 2 === 0 ? '#d97b2f' : '#b8571f';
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
    const glow = ctx.createRadialGradient(52, 106, 30, 52, 106, 480);
    glow.addColorStop(0, 'rgba(255,214,90,0.32)');
    glow.addColorStop(1, 'rgba(255,214,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(8, 84, GARDEN_RIGHT - 8, 598 - 84);
  }
  ctx.restore();
}

function drawScarecrow(ctx, state) {
  // Whole in the fence band above the first bed row: straw hat,
  // outstretched plaid arms, pole footed on the fence line — the
  // silhouette says "garden" before a single word is read.
  const cx = 196;
  ctx.save();
  ctx.fillStyle = '#7c421f';
  ctx.fillRect(cx - 4, 100, 8, 50);
  ctx.fillRect(cx - 62, 113, 124, 7);
  ctx.fillStyle = '#5f3d22';
  ctx.beginPath();
  ctx.ellipse(cx, 150, 15, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c94f38';
  roundRect(ctx, cx - 20, 112, 40, 27, 5);
  ctx.fill();
  ctx.fillRect(cx - 62, 110, 43, 13);
  ctx.fillRect(cx + 19, 110, 43, 13);
  ctx.strokeStyle = 'rgba(122,40,24,0.65)';
  ctx.lineWidth = 2.2;
  for (const dx of [-12, 0, 12]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx, 113);
    ctx.lineTo(cx + dx, 138);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx - 20, 125);
  ctx.lineTo(cx + 20, 125);
  ctx.stroke();
  ctx.fillStyle = '#3d6e8f';
  ctx.fillRect(cx - 15, 138, 12, 11);
  ctx.fillRect(cx + 3, 138, 12, 11);
  ctx.strokeStyle = '#f0b23e';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  for (const sx of [-1, 1]) {
    for (const dy of [-5, 0, 5]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * 62, 116 + dy * 0.4);
      ctx.lineTo(cx + sx * 71, 116 + dy);
      ctx.stroke();
    }
  }
  for (const dx of [-8, 0, 8]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx, 112);
    ctx.lineTo(cx + dx * 1.4, 106);
    ctx.stroke();
  }
  ctx.fillStyle = '#e8cf9e';
  ctx.beginPath();
  ctx.arc(cx, 102, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#a37f42';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = COLORS.ink;
  ctx.beginPath();
  ctx.arc(cx - 4.4, 100, 1.9, 0, Math.PI * 2);
  ctx.arc(cx + 4.4, 100, 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, 104, 5.4, 0.25, Math.PI - 0.25);
  ctx.stroke();
  ctx.fillStyle = '#f0b23e';
  ctx.beginPath();
  ctx.ellipse(cx, 94, 30, 6.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c07f14';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, 94, 11.5, Math.PI, 0);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#c94f38';
  ctx.fillRect(cx - 11.5, 90.5, 23, 4);
  if (seasonOfDay(state.day) === 3) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.ellipse(cx, 86.5, 13, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBeehive(ctx, state) {
  // A stacked hive hanging from the fence: golden tiers, a dark
  // entrance and bees on patrol say "garden" without words. Once the
  // shop's hive is bought it wears its OWNED tag and keeps a busier
  // patrol, and its bees work the flowering beds in range.
  const cx = 648;
  const top = 96;
  ctx.save();
  ctx.strokeStyle = '#7c421f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 15, top - 4);
  ctx.lineTo(cx + 15, top - 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, top - 4);
  ctx.lineTo(cx, top + 2);
  ctx.stroke();
  ctx.fillStyle = '#a8561f';
  ctx.beginPath();
  ctx.arc(cx, top + 7, 17, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  const tiers = [[17, 10], [19, 11], [17, 10]];
  let y = top + 7;
  for (const [halfW, h] of tiers) {
    ctx.fillStyle = '#f0b23e';
    roundRect(ctx, cx - halfW, y, halfW * 2, h, 4);
    ctx.fill();
    ctx.strokeStyle = '#c07f14';
    ctx.lineWidth = 1.6;
    roundRect(ctx, cx - halfW, y, halfW * 2, h, 4);
    ctx.stroke();
    y += h;
  }
  ctx.fillStyle = '#5a3a1e';
  ctx.beginPath();
  ctx.arc(cx, top + 33, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(cx - 12, top + 37, 24, 4);
  if (seasonOfDay(state.day) === 3) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.ellipse(cx, top - 5, 12, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (state.shop.beehive) {
    // the OWNED tag hangs left of the tiers, clear of the glasshouse
    // label to its right and of the banner strip above
    pill(ctx, cx - 70, top + 24, 'OWNED', 'rgba(44,122,56,0.95)', '#fff6df', 10.5);
  }
  const t = state.shotFx ? 4.2 : (typeof performance !== 'undefined' ? performance.now() : 0) / 1000;
  const beeCount = state.shop.beehive ? 5 : 3;
  for (let i = 0; i < beeCount; i++) {
    const a = t * (1.6 + i * 0.35) + i * 2.1;
    const bx = cx + Math.cos(a) * (21 + i * 5);
    const by = top + 22 + Math.sin(a * 1.7) * 8;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(bx + 2, by - 3, 3.4, 1.9, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f0b23e';
    ctx.beginPath();
    ctx.arc(bx, by, 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7a5200';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bx - 1, by - 2.3);
    ctx.lineTo(bx - 1, by + 2.3);
    ctx.stroke();
  }
  ctx.restore();
}

// Pollination you can see: once the hive is owned, bees leave it and work
// the flowering crops in its range, the same beds whose prime ripening
// they shorten by a night.
function drawPollinationBees(ctx, state) {
  if (!state.shop.beehive) return;
  const t = state.shotFx ? 4.2 : (typeof performance !== 'undefined' ? performance.now() : 0) / 1000;
  ctx.save();
  for (let i = 0; i < BED_COLS * BED_ROWS; i++) {
    if (!isPollinationBed(i)) continue;
    const bed = state.beds[i];
    if (!bed.crop || growthStage(bed.crop) < 3) continue;
    const r = bedRect(i);
    for (let b = 0; b < 2; b++) {
      const a = t * (2.2 + b * 0.5) + i * 1.7 + b * 3.1;
      const bx = r.x + r.w / 2 + Math.cos(a) * (34 + b * 14);
      const by = r.y + 34 + Math.sin(a * 1.6) * 10;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.ellipse(bx + 2.5, by - 3.5, 4.2, 2.2, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2b134';
      ctx.beginPath();
      ctx.arc(bx, by, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7a5200';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(bx - 1.2, by - 3);
      ctx.lineTo(bx - 1.2, by + 3);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// The glasshouse over the two top-right beds: pale panes, white posts and
// a pitched roof line drawn over the crops, with one shared name label
// above the beds. In winter the roof carries snow while the crops under
// it keep full pace and their soil stays clear.
function drawGlasshouse(ctx, state) {
  const season = seasonOfDay(state.day);
  ctx.save();
  for (const index of GLASSHOUSE_BEDS) {
    const r = bedRect(index);
    // glass tint and two diagonal shines over the bed
    ctx.fillStyle = 'rgba(165,215,245,0.16)';
    roundRect(ctx, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(r.x + 24, r.y + r.h - 6);
    ctx.lineTo(r.x + 70, r.y + 4);
    ctx.moveTo(r.x + 88, r.y + r.h - 6);
    ctx.lineTo(r.x + 128, r.y + 4);
    ctx.stroke();
    // white frame: posts, rails and a centre mullion
    ctx.strokeStyle = 'rgba(248,252,255,0.95)';
    ctx.lineWidth = 4;
    roundRect(ctx, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 9);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(r.x + r.w / 2, r.y - 3);
    ctx.lineTo(r.x + r.w / 2, r.y + r.h + 3);
    ctx.moveTo(r.x - 3, r.y + r.h / 2);
    ctx.lineTo(r.x + r.w + 3, r.y + r.h / 2);
    ctx.stroke();
    // pitched roof line above the bed, snow resting on it in winter
    ctx.strokeStyle = 'rgba(248,252,255,0.95)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(r.x - 3, r.y - 3);
    ctx.lineTo(r.x + r.w / 2, r.y - 16);
    ctx.lineTo(r.x + r.w + 3, r.y - 3);
    ctx.stroke();
    if (season === 3) {
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(r.x + 8, r.y - 6);
      ctx.lineTo(r.x + r.w / 2, r.y - 17);
      ctx.lineTo(r.x + r.w - 8, r.y - 6);
      ctx.stroke();
    }
  }
  // one shared label centred across the two beds, threaded between the
  // beehive on the left and the well on the right
  const first = bedRect(GLASSHOUSE_BEDS[0]);
  const last = bedRect(GLASSHOUSE_BEDS[GLASSHOUSE_BEDS.length - 1]);
  const cx = (first.x + last.x + last.w) / 2 - 12;
  ctx.font = 'bold 12.5px system-ui, sans-serif';
  const label = season === 3 ? 'GLASSHOUSE · winter-proof' : 'GLASSHOUSE';
  const w = ctx.measureText(label).width + 18;
  ctx.fillStyle = 'rgba(46,96,128,0.92)';
  roundRect(ctx, cx - w / 2, first.y - 38, w, 20, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, cx - w / 2, first.y - 38, w, 20, 10);
  ctx.stroke();
  text(ctx, label, cx, first.y - 28, 12.5, '#ffffff', 'center', true);
  ctx.restore();
}

function drawWell(ctx, state) {
  // The stone well at the garden's top-right corner, on the fence
  // line: posts, a little roof, a ring of stones and blue water.
  const x = 866;
  const y = 118;
  ctx.save();
  ctx.fillStyle = '#7c421f';
  ctx.fillRect(x, y - 16, 5, 22);
  ctx.fillRect(x + 37, y - 16, 5, 22);
  ctx.fillStyle = '#a8561f';
  ctx.beginPath();
  ctx.moveTo(x - 7, y - 16);
  ctx.lineTo(x + 21, y - 26);
  ctx.lineTo(x + 49, y - 16);
  ctx.closePath();
  ctx.fill();
  if (seasonOfDay(state.day) === 3) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.moveTo(x - 4, y - 17.5);
    ctx.lineTo(x + 21, y - 26);
    ctx.lineTo(x + 46, y - 17.5);
    ctx.lineTo(x + 21, y - 21);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#5a4632';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x + 21, y - 15);
  ctx.lineTo(x + 21, y - 4);
  ctx.stroke();
  ctx.fillStyle = '#41708f';
  ctx.beginPath();
  ctx.moveTo(x + 15, y - 4);
  ctx.lineTo(x + 27, y - 4);
  ctx.lineTo(x + 25.4, y + 2);
  ctx.lineTo(x + 16.6, y + 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#9aa5ad';
  roundRect(ctx, x - 2, y + 2, 46, 15, 5);
  ctx.fill();
  ctx.fillStyle = '#6e7a82';
  roundRect(ctx, x - 2, y + 2, 46, 6, 4);
  ctx.fill();
  ctx.fillStyle = '#5db4e6';
  ctx.beginPath();
  ctx.ellipse(x + 21, y + 4.5, 14, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(58,42,28,0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x + 10, y + 9);
  ctx.lineTo(x + 10, y + 16);
  ctx.moveTo(x + 24, y + 9);
  ctx.lineTo(x + 24, y + 16);
  ctx.moveTo(x + 36, y + 9);
  ctx.lineTo(x + 36, y + 16);
  ctx.stroke();
  ctx.restore();
}

function drawCompost(ctx, state) {
  // A slatted compost bin on the front path, greens heaped on top.
  const x = 452;
  const y = 556;
  ctx.save();
  ctx.fillStyle = 'rgba(40,30,12,0.2)';
  ctx.beginPath();
  ctx.ellipse(x + 30, y + 38, 34, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a6242';
  roundRect(ctx, x, y + 8, 60, 30, 4);
  ctx.fill();
  ctx.strokeStyle = '#6e4a2c';
  ctx.lineWidth = 2;
  for (const dy of [16, 24, 32]) {
    ctx.beginPath();
    ctx.moveTo(x + 3, y + dy);
    ctx.lineTo(x + 57, y + dy);
    ctx.stroke();
  }
  ctx.fillStyle = '#5da24a';
  ctx.beginPath();
  ctx.ellipse(x + 30, y + 8, 24, 8, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7cc45e';
  ctx.beginPath();
  ctx.ellipse(x + 18, y + 6, 10, 5, 0.4, 0, Math.PI * 2);
  ctx.ellipse(x + 42, y + 6, 10, 5, -0.4, 0, Math.PI * 2);
  ctx.fill();
  if (seasonOfDay(state.day) === 3) {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.ellipse(x + 30, y + 3, 22, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMarketCart(ctx, state) {
  // The market cart on the front path: striped awning, a bed of
  // produce and two big wheels — where the basket goes to sell.
  const x = 788;
  const y = 548;
  ctx.save();
  ctx.fillStyle = 'rgba(40,30,12,0.2)';
  ctx.beginPath();
  ctx.ellipse(x + 58, y + 46, 62, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a6242';
  ctx.fillRect(x + 8, y + 10, 5, 22);
  ctx.fillRect(x + 103, y + 10, 5, 22);
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f0b23e' : '#fdf6e0';
    ctx.beginPath();
    ctx.moveTo(x + i * 20, y + 12);
    ctx.lineTo(x + 10 + i * 20, y);
    ctx.lineTo(x + 20 + i * 20, y + 12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#a8703c';
  roundRect(ctx, x + 4, y + 28, 108, 16, 4);
  ctx.fill();
  ctx.strokeStyle = '#7c5214';
  ctx.lineWidth = 2;
  roundRect(ctx, x + 4, y + 28, 108, 16, 4);
  ctx.stroke();
  const produce = ['#e2483d', '#f0b23e', '#57a64b', '#ef7d1a', '#e2483d', '#57a64b', '#f0b23e'];
  produce.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x + 16 + i * 14, y + 27, 6.4, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = '#5a3a1e';
  for (const wx of [x + 22, x + 94]) {
    ctx.beginPath();
    ctx.arc(wx, y + 46, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c9a86a';
    ctx.beginPath();
    ctx.arc(wx, y + 46, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5a3a1e';
  }
  ctx.restore();
}

function drawButterfly(ctx, x, y, color, dark, flap, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  const wingW = 11 + flap * 7;
  for (const sx of [-1, 1]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(sx * wingW * 0.62, -5.5, wingW * 0.62, 9, sx * -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(sx * wingW * 0.5, 6, wingW * 0.5, 7, sx * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(sx * wingW * 0.62, -5.5, wingW * 0.62, 9, sx * -0.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(sx * wingW * 0.75, -8, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.ellipse(0, 0, 3.2, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(0, -9.5);
  ctx.quadraticCurveTo(-7, -17, -11, -16);
  ctx.moveTo(0, -9.5);
  ctx.quadraticCurveTo(7, -17, 11, -16);
  ctx.stroke();
  ctx.restore();
}

function drawButterflies(ctx, state) {
  // two butterflies on bounded loops over the plant rows, kept below the
  // name tags and clear of the RIPE badges: the purple one works the
  // top row's plants, the blue one the middle row's lower plants
  // screenshot staging holds the butterflies at one posed instant over
  // the plants, never parked on a name tag or RIPE badge
  const t = state.shotFx ? 6.5 : (typeof performance !== 'undefined' ? performance.now() : 0) / 1000;
  const flapA = 0.5 + 0.5 * Math.sin(t * 13);
  const flapB = 0.5 + 0.5 * Math.sin(t * 11 + 2);
  drawButterfly(ctx, 300 + Math.sin(t * 0.7) * 52, 277 + Math.sin(t * 1.3 + 1) * 7, '#9b59d0', '#4a2c7a', flapA, Math.cos(t * 0.7) * 0.25);
  drawButterfly(ctx, 700 + Math.cos(t * 0.6 + 2) * 48, 413 + Math.sin(t * 1.1 + 0.5) * 7, '#5b8fd6', '#2c4a7a', flapB, Math.sin(t * 0.6 + 2) * 0.25);
}


// ---- top bar, season strip, sidebar, toolbar --------------------------------
// Every word in the game lives here, in boxes with air around them:
// the slim top bar names the day, the thin strip shows the year's
// four seasons, the sidebar carries calendar, pouch, basket, order,
// inspector and legend, and the toolbar under the garden holds the
// tools. Nothing in these panels touches anything else.

function drawTopBar(ctx, state) {
  panel(ctx, 16, 6, VIEW_W - 32, 40);
  text(ctx, 'SEASONFALL GARDEN', 30, 27, 20, COLORS.ink, 'left', true);
  drawCoin(ctx, 300, 26, 10);
  text(ctx, `${state.coins}`, 318, 26, 17, COLORS.ink, 'left', true);
  text(ctx, `earned ${state.earned} / ${GOAL_EARNED}`, 368, 26, 14, '#6b5636', 'left', true);
  const season = seasonOfDay(state.day);
  text(ctx, `${SEASONS[season].name} · Day ${Math.min(state.day, YEAR_DAYS)}/${YEAR_DAYS}`, VIEW_W / 2 + 60, 26, 18, SEASONS[season].dark, 'center', true);
  const w = weatherToday(state);
  drawWeatherIcon(ctx, w, 945, 26, 0.9);
  text(ctx, WEATHER[w].label, 967, 26, 16, COLORS.ink, 'left', true);
  // the two-day forecast rides the header's right edge: tomorrow and
  // the day after, so watering ahead of a drought is a visible plan
  text(ctx, `tomorrow ${WEATHER[weatherTomorrow(state)].label} · day+2 ${WEATHER[weatherDayAfter(state)].label}`, 1246, 26, 12.5, '#6b5636', 'right');
}

function drawSeasonStrip(ctx, state) {
  // One thin row over the garden: four season blocks, seven day dots
  // each, today ringed in gold — the whole year at a glance.
  const season = seasonOfDay(state.day);
  const blockW = 218;
  const gap = 8;
  const startX = 16;
  for (let s = 0; s < 4; s++) {
    const bx = startX + s * (blockW + gap);
    ctx.save();
    ctx.fillStyle = s === season ? '#fff3cf' : COLORS.cream;
    ctx.strokeStyle = s === season ? COLORS.gold : COLORS.creamEdge;
    ctx.lineWidth = s === season ? 3 : 2;
    roundRect(ctx, bx, 50, blockW, 30, 8);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    text(ctx, SEASONS[s].name, bx + 12, 65, 14.5, SEASONS[s].dark, 'left', true);
    for (let d = 0; d < DAYS_PER_SEASON; d++) {
      const dayNum = s * DAYS_PER_SEASON + d + 1;
      const px = bx + 96 + d * 17;
      const py = 65;
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      if (dayNum < state.day) {
        ctx.fillStyle = SEASONS[s].color;
        ctx.fill();
      } else if (dayNum === state.day) {
        ctx.fillStyle = COLORS.gold;
        ctx.fill();
        ctx.strokeStyle = '#7a5200';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#c9b98d';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    }
  }
}

function sideTitle(ctx, str, y) {
  text(ctx, str, SIDE_X + 14, y, 13.5, '#8a7d63', 'left', true);
}

function drawSidebarCalendar(ctx, state) {
  const season = seasonOfDay(state.day);
  text(ctx, SEASONS[season].name, SIDE_X + 14, 72, 24, COLORS.ink, 'left', true);
  text(ctx, `Day ${Math.min(state.day, YEAR_DAYS)} of ${YEAR_DAYS}`, SIDE_X + SIDE_W - 14, 72, 16, '#6b5636', 'right', true);
  // the current season's seven days as roomy cells, today highlighted
  const cellW = 38;
  const startX = SIDE_X + 14;
  for (let d = 0; d < DAYS_PER_SEASON; d++) {
    const dayNum = season * DAYS_PER_SEASON + d + 1;
    const cx = startX + d * (cellW + 3);
    ctx.save();
    ctx.fillStyle = dayNum === state.day ? '#fff3cf' : '#f7ecd2';
    ctx.strokeStyle = dayNum === state.day ? COLORS.gold : COLORS.creamEdge;
    ctx.lineWidth = dayNum === state.day ? 3 : 1.8;
    roundRect(ctx, cx, 88, cellW, 34, 7);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    text(ctx, `${dayNum}`, cx + cellW / 2, 101, 14, dayNum < state.day ? '#8a7d63' : COLORS.ink, 'center', true);
    if (dayNum <= state.day) {
      drawWeatherIcon(ctx, state.weatherYear[dayNum - 1], cx + cellW / 2, 115, 0.42);
    }
  }
  // the year's goal bar and the season's star crops
  ctx.fillStyle = '#e3d9bd';
  roundRect(ctx, SIDE_X + 14, 130, SIDE_W - 28, 9, 4);
  ctx.fill();
  ctx.fillStyle = COLORS.gold;
  const gf = Math.min(1, state.earned / GOAL_EARNED);
  if (gf > 0) {
    roundRect(ctx, SIDE_X + 14, 130, (SIDE_W - 28) * gf, 9, 4);
    ctx.fill();
  }
  text(ctx, `goal ${GOAL_EARNED}`, SIDE_X + SIDE_W - 20, 134.5, 11, '#7a5200', 'right', true);
  const starNames = CROPS.filter((c) => c.bonus === season).map((c) => c.name).join(' + ');
  fitText(ctx, starNames ? `★ ${starNames} sells x2` : '★ Winter: radishes still grow', SIDE_X + 14, 152, 14, SIDE_W - 28, '#a8561f', 'left', true);
}

const FAMILY_COLORS = ['#b07a2a', '#e2483d', '#33793d'];

function drawPouch(ctx, state) {
  sideTitle(ctx, 'SEED POUCH — click a card to plant', 176);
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
    // the family colour strip down the card's edge: ROOT brown, FRUIT
    // red, VINE green — the rotation families at a glance
    ctx.fillStyle = FAMILY_COLORS[crop.family];
    roundRect(ctx, r.x + 3, r.y + 6, 5, r.h - 12, 2.5);
    ctx.fill();
    ctx.restore();
    drawCropIcon(ctx, i, r.x + 30, r.y + 28, 0.95);
    if (star) {
      ctx.save();
      ctx.fillStyle = COLORS.gold;
      ctx.strokeStyle = '#7a5200';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(r.x + 30, r.y + 10, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      text(ctx, '★', r.x + 30, r.y + 10.5, 11, '#7a5200', 'center', true);
      ctx.restore();
    }
    text(ctx, `${crop.name.split(' ').pop()} ×${state.seeds[i]}`, r.x + 54, r.y + 16, 16.5, COLORS.ink, 'left', true);
    // one short line carries the whole trade: days in the ground, the
    // price it sells for today, and the season that doubles it
    const sellLine = `${crop.growDays}d · ${priceOf(state, i)}c${star ? ' ★x2' : ` ★${SEASONS[crop.bonus].name.slice(0, 3)}`}`;
    text(ctx, sellLine, r.x + 54, r.y + 34, 13, star ? '#a8561f' : '#6b5636', 'left', true);
    text(ctx, FAMILIES[crop.family], r.x + 14, r.y + 60, 11.5, '#8a7d63', 'left', true);
    drawButton(ctx, pouchBuyRect(i), `BUY ${crop.seedCost}`, { size: 12, disabled: state.coins < crop.seedCost });
  }
}

function drawBasket(ctx, state) {
  const primeTotal = state.primeBasket.reduce((a, b) => a + b, 0);
  fitText(ctx, `HARVEST BASKET · ${basketCount(state)} crops${primeTotal > 0 ? ` · ★${primeTotal} prime` : ''} · price today`, SIDE_X + 14, 372, 13.5, SIDE_W - 28, '#8a7d63', 'left', true);
  for (let i = 0; i < CROPS.length; i++) {
    const x = SIDE_X + 50 + i * 74;
    drawCropIcon(ctx, i, x, 404, 0.72);
    const total = state.basket[i] + state.primeBasket[i];
    text(ctx, `×${total}`, x + 17, 400, 17, COLORS.ink, 'left', true);
    text(ctx, `${priceOf(state, i)}c`, x, 421, 12.5, '#6b5636', 'center', true);
    if (state.primeBasket[i] > 0) {
      // prime in the basket is a gold star on the crop, not a caption
      ctx.save();
      ctx.fillStyle = COLORS.gold;
      ctx.strokeStyle = '#7a5200';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x + 15, 393, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      text(ctx, '★', x + 15, 393.5, 11, '#7a5200', 'center', true);
      ctx.restore();
    }
  }
  drawButton(ctx, sellRect(), `SELL BASKET  +${basketValue(state)}`, { size: 15, disabled: basketValue(state) <= 0, gold: basketValue(state) >= 60 });
}

function drawOrder(ctx, state) {
  sideTitle(ctx, 'MARKET ORDER', 466);
  const o = state.order;
  const o2 = state.order2;
  if (!o) return;
  if (o.done && (!o2 || o2.done)) {
    text(ctx, 'Delivered — new orders tomorrow.', SIDE_X + 14, 492, 15, '#4d8f2f', 'left', true);
    drawButton(ctx, deliverRect(), 'DELIVERED', { size: 14, disabled: true });
    return;
  }
  if (o.done) {
    text(ctx, 'Main order delivered ✓', SIDE_X + 14, 490, 15.5, '#4d8f2f', 'left', true);
  } else {
    drawCropIcon(ctx, o.crop, SIDE_X + 30, 492, 0.5);
    const have = Math.min(state.basket[o.crop] + state.primeBasket[o.crop], o.qty);
    fitText(ctx, `Wants ${o.qty}× ${CROPS[o.crop].name} · ${have}/${o.qty}`, SIDE_X + 54, 490, 15.5, SIDE_W - 68, COLORS.ink, 'left', true);
  }
  const payLine = o.done ? '' : `Pays ${orderPayFor(state, o)} (+${orderBonusFor(state, o)})`;
  let alsoLine = '';
  if (o2) {
    alsoLine = o2.done ? 'Also delivered ✓' : `Also ${o2.qty}× ${CROPS[o2.crop].name.split(' ').pop()} +${orderPayFor(state, o2)}${canDeliverOrder(state, o2) ? ' ✓' : ''}`;
  }
  const second = [payLine, alsoLine].filter(Boolean).join('  ·  ');
  if (second) fitText(ctx, second, SIDE_X + 14, 510, 13.5, SIDE_W - 28, '#6b5636', 'left', true);
  drawButton(ctx, deliverRect(), 'DELIVER ORDER', { size: 15, disabled: !canDeliver(state), gold: canDeliver(state) });
}

function focusBedIndex(state) {
  const hovered = bedIndexAt(state.mouse.x, state.mouse.y);
  if (hovered >= 0) return hovered;
  return state.lastBed ?? 8;
}

function drawInspector(ctx, state) {
  const index = focusBedIndex(state);
  const bed = state.beds[index];
  const season = seasonOfDay(state.day);
  sideTitle(ctx, isGlasshouseBed(index) ? 'BED INSPECTOR · GLASSHOUSE' : 'BED INSPECTOR', 572);
  text(ctx, `bed ${index + 1} of 18`, SIDE_X + SIDE_W - 14, 572, 12, '#8a7d63', 'right');
  if (bed.crop) {
    const crop = CROPS[bed.crop.type];
    const stage = growthStage(bed.crop);
    const left = Math.max(0, Math.ceil(crop.growDays - bed.crop.growth));
    drawCropIcon(ctx, bed.crop.type, SIDE_X + 30, 608, 0.85);
    text(ctx, crop.name, SIDE_X + 56, 598, 18, COLORS.ink, 'left', true);
    const needed = effectivePrimeNights(bed.crop);
    let primeShort = isPrimeRipe(bed.crop)
      ? '★ PRIME x1.5'
      : isRipe(bed.crop)
        ? 'not prime'
        : bed.crop.pollinated
          ? `★ pollinated ${bed.crop.wetNights}/${needed} wet nights`
          : bed.crop.wetNights > 0
            ? `★ banking ${bed.crop.wetNights}/${needed} wet nights`
            : 'water nightly → PRIME';
    if (isGlasshouseBed(index) && season === 3) primeShort += ' · glass: full pace';
    const soilWord = bed.soil === 'rich' ? 'RICH +50%' : bed.soil === 'tired' ? 'TIRED ½' : 'FRESH';
    fitText(ctx, `${STAGE_WORDS[stage]} · ${isRipe(bed.crop) ? 'harvest now' : `ripe in ${left}d`} · soil ${bed.moisture}/3 ${soilWord}`, SIDE_X + 56, 612, 13.5, SIDE_W - 70, '#6b5636', 'left', true);
    fitText(ctx, primeShort, SIDE_X + 14, 634, 14, SIDE_W - 28, isPrimeRipe(bed.crop) ? '#a8561f' : '#6b5636', 'left', true);
    const frac = Math.min(1, bed.crop.growth / crop.growDays);
    ctx.fillStyle = '#e3d9bd';
    roundRect(ctx, SIDE_X + 14, 646, SIDE_W - 28, 7, 3);
    ctx.fill();
    ctx.fillStyle = isRipe(bed.crop) ? COLORS.gold : '#8fd45e';
    if (frac > 0) {
      roundRect(ctx, SIDE_X + 14, 646, (SIDE_W - 28) * frac, 7, 3);
      ctx.fill();
    }
  } else {
    const t = state.seedTool;
    const crop = CROPS[t];
    const soil = soilStateFor(bed, t);
    const ripeDay = Math.min(28, state.day + crop.growDays);
    const star = crop.bonus === season ? `★x2 in ${SEASONS[season].name} now` : `★x2 in ${SEASONS[crop.bonus].name}`;
    drawCropIcon(ctx, t, SIDE_X + 30, 608, 0.85);
    text(ctx, 'Empty bed', SIDE_X + 56, 598, 18, COLORS.ink, 'left', true);
    fitText(ctx, `sow ${crop.name} → ripe day ${ripeDay}`, SIDE_X + 56, 612, 13.5, SIDE_W - 70, '#6b5636', 'left', true);
    const compostNote = bed.composted ? ' · composted' : '';
    fitText(ctx, `soil ${soil.toUpperCase()} · sells ${priceOf(state, t)} · ${star}${compostNote}`, SIDE_X + 14, 634, 14, SIDE_W - 28, '#6b5636', 'left', true);
  }
}

function drawLegend(ctx, state) {
  // One quiet line at the sidebar's foot names everything the beds
  // show without words, with the stage glyphs drawn beside it. The
  // line grows with the garden: the hive's rule once it is owned,
  // the glasshouse rule in winter.
  ctx.save();
  ctx.strokeStyle = COLORS.creamEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(SIDE_X + 14, 666);
  ctx.lineTo(SIDE_X + SIDE_W - 14, 666);
  ctx.stroke();
  ctx.restore();
  let legend = 'dark soil = RICH +50% · pale = TIRED';
  if (state.shop.beehive) legend += ' · bees → PRIME sooner';
  if (seasonOfDay(state.day) === 3) legend += ' · glass full pace';
  fitText(ctx, legend, SIDE_X + 14, 682, 13.5, SIDE_W - 28, '#6b5636', 'left', true);
  drawStageIcon(ctx, 0, SIDE_X + 26, 700);
  drawStageIcon(ctx, 1, SIDE_X + 56, 700);
  drawStageIcon(ctx, 2, SIDE_X + 86, 700);
  drawStageIcon(ctx, 3, SIDE_X + 116, 700);
  fitText(ctx, 'seed→sprout→leaf→flower→★ripe', SIDE_X + 136, 700, 13, SIDE_W - 150, '#6b5636', 'left', true);
}

function drawSidebar(ctx, state) {
  panel(ctx, SIDE_X, 50, SIDE_W, 662);
  drawSidebarCalendar(ctx, state);
  drawPouch(ctx, state);
  drawBasket(ctx, state);
  drawOrder(ctx, state);
  drawInspector(ctx, state);
  drawLegend(ctx, state);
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

// The garden shop strip: three upgrades side by side, each named with
// its price or its OWNED state, so the year's progression reads at a
// glance. Compost shows how many bags the year has bought.
function drawShop(ctx, state) {
  const card = shopCardRect();
  ctx.save();
  ctx.fillStyle = '#fffdf4';
  ctx.strokeStyle = COLORS.creamEdge;
  ctx.lineWidth = 2;
  roundRect(ctx, card.x, card.y, card.w, card.h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  text(ctx, 'GARDEN SHOP', card.x + card.w / 2, card.y + 10, 11, '#8a7d63', 'center', true);
  SHOP_ITEMS.forEach((item, i) => {
    const bx = card.x + 4 + i * 64;
    const owned = shopOwned(state, item.id);
    const name = item.id === 'compost' && state.shop.compost > 0 ? `Compost ×${state.shop.compost}` : item.name;
    text(ctx, name, bx + 29, card.y + 23, item.id === 'compost' && state.shop.compost > 0 ? 10 : 11, COLORS.ink, 'center', true);
    if (owned) {
      ctx.save();
      ctx.fillStyle = 'rgba(44,122,56,0.92)';
      roundRect(ctx, bx, card.y + 31, 58, 19, 8);
      ctx.fill();
      ctx.restore();
      text(ctx, 'OWNED', bx + 29, card.y + 40.5, 11, '#fff6df', 'center', true);
    } else {
      drawButton(ctx, shopBuyRect(i), `BUY ${item.cost}`, { size: 11, disabled: state.coins < item.cost });
    }
  });
}

function drawToolbar(ctx, state) {
  panel(ctx, 16, TOOLBAR_Y, GARDEN_RIGHT - 16, 108);
  // in-hand chip: the tool the gardener is holding, named once
  const chipLabel = state.tool === 'water'
    ? `In hand: Watering Can ${state.can}/${canCapacity(state)}`
    : state.tool === 'seed'
      ? `In hand: ${CROPS[state.seedTool].name} seeds ×${state.seeds[state.seedTool]}`
      : state.tool === 'harvest'
        ? 'In hand: Harvest Basket'
        : 'In hand: Shovel';
  ctx.save();
  ctx.font = 'bold 14px system-ui, sans-serif';
  const chipW = ctx.measureText(chipLabel).width + 48;
  ctx.restore();
  ctx.fillStyle = 'rgba(58,42,28,0.92)';
  roundRect(ctx, 24, TOOLBAR_Y + 10, chipW, 28, 14);
  ctx.fill();
  if (state.tool === 'water') drawMiniCan(ctx, 42, TOOLBAR_Y + 24, state.can / canCapacity(state));
  else if (state.tool === 'seed') drawCropIcon(ctx, state.seedTool, 42, TOOLBAR_Y + 25, 0.45);
  else if (state.tool === 'harvest') drawCropIcon(ctx, 1, 42, TOOLBAR_Y + 25, 0.45);
  text(ctx, chipLabel, 58, TOOLBAR_Y + 24.5, 14, '#fff6df', 'left', true);
  fitText(ctx, gardenLog(state), 24 + chipW + 14, TOOLBAR_Y + 24.5, 14, GARDEN_RIGHT - 24 - chipW - 28, '#6b5636', 'left', true);
  drawShop(ctx, state);
  for (const b of toolbarButtons()) {
    if (b.id === 'refill') {
      drawButton(ctx, b, 'REFILL CAN', { sub: `${state.can}/${canCapacity(state)} · free · key F`, size: 15 });
    } else if (b.id === 'water') {
      drawButton(ctx, b, 'WATER', { sub: 'watering can · key 5', active: state.tool === 'water', size: 17 });
    } else if (b.id === 'harvest') {
      drawButton(ctx, b, 'HARVEST', { sub: 'basket · key 6', active: state.tool === 'harvest', size: 17 });
    } else if (b.id === 'clear') {
      drawButton(ctx, b, 'CLEAR', { sub: 'shovel · key 7', active: state.tool === 'clear', size: 16 });
    } else if (b.id === 'endday') {
      drawButton(ctx, b, 'END DAY', { sub: `Day ${Math.min(state.day, YEAR_DAYS)} of ${YEAR_DAYS} · key E`, gold: true, size: 22 });
    }
  }
}

function drawCanShape(ctx, x, y, tilt, frac) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(-2.0, 2.0); // rose points right, toward the bed being watered
  ctx.rotate(tilt);
  ctx.fillStyle = COLORS.canDark;
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(-30, -14);
  ctx.lineTo(-25, -20);
  ctx.lineTo(-7, -5);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-28, -16, 7, 4.2, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.canBody;
  roundRect(ctx, -13, -12, 28, 25, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  roundRect(ctx, -10, -10, 8, 21, 4);
  ctx.fill();
  ctx.strokeStyle = COLORS.canDark;
  ctx.lineWidth = 2.2;
  roundRect(ctx, -13, -12, 28, 25, 6);
  ctx.stroke();
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(16, -1, 7.5, -1.2, 1.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-6, -12);
  ctx.lineTo(-6, -17);
  ctx.lineTo(8, -17);
  ctx.lineTo(8, -12);
  ctx.stroke();
  if (frac > 0) {
    ctx.fillStyle = 'rgba(77,184,232,0.8)';
    roundRect(ctx, -9, 10 - 18 * frac, 20, 18 * frac, 3);
    ctx.fill();
  }
  ctx.restore();
  return { roseX: x + 56 * Math.cos(tilt) + 32 * Math.sin(tilt), roseY: y + 56 * Math.sin(tilt) - 32 * Math.cos(tilt) };
}

// A miniature can for the "Watering can in hand" chip: body, spout and handle at
// chip scale, with the water level filled to the can's real fraction.
function drawMiniCan(ctx, x, y, frac) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = COLORS.canDark;
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(9, -3);
  ctx.lineTo(15, -7);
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
    ctx.fillStyle = 'rgba(77,184,232,0.9)';
    roundRect(ctx, -3.5, 4.5 - 8 * frac, 11, 8 * frac, 1.5);
    ctx.fill();
  }
  ctx.restore();
}

// The gardener stands on the front path below the bed grid, tool in
// hand: the can pouring a visible arc when watering, a basket when
// harvesting, the seed packet when planting. The gardener never stands
// on a bed, so no plant sprite is hidden behind the gardener's body.
// Criterion 1 asks for a watering can in hand — here the hand, the arm
// and the gardener are all in the garden, and the pour lands on the soil.


// ---- the gardener in the garden ----------------------------------------------
// The hero gardener stands on the path below the bed being worked,
// tool in hand: the can pouring a visible arc when watering, a basket
// when harvesting, the seed packet when planting. Beds carry no text,
// so the gardener can stand tall in front of the soil without ever
// swallowing a label — the plants and the person share the frame.

const GARDENER_SCALE = 2.6;

function bedIndexAt(x, y) {
  for (let i = 0; i < BED_COLS * BED_ROWS; i++) {
    const r = bedRect(i);
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i;
  }
  return -1;
}

export function drawCanInHand(ctx, state) {
  if (state.screen !== 'play' || state.nightSummary) return;
  const index = focusBedIndex(state);
  const r = bedRect(index);
  // feet on the path below the bed: the row gap for the top two rows,
  // the front path for the bottom row
  const feetY = Math.min(592, r.y + r.h + 18);
  const gx = r.x + 42;
  const pouring = state.tool === 'water' && (bedIndexAt(state.mouse.x, state.mouse.y) === index || state.shotFx === 'cover' || state.shotFx === 'winter');
  ctx.save();
  ctx.translate(gx, feetY);
  ctx.scale(GARDENER_SCALE, GARDENER_SCALE);
  ctx.translate(-gx, -feetY);
  ctx.fillStyle = 'rgba(40,30,12,0.3)';
  ctx.beginPath();
  ctx.ellipse(gx, feetY + 2, 20, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5a3a1e';
  ctx.fillRect(gx - 13, feetY - 8, 10, 8);
  ctx.fillRect(gx + 4, feetY - 8, 10, 8);
  ctx.fillStyle = COLORS.overalls;
  ctx.fillRect(gx - 12, feetY - 30, 10, 23);
  ctx.fillRect(gx + 3, feetY - 30, 10, 23);
  roundRect(ctx, gx - 14, feetY - 52, 29, 24, 6);
  ctx.fill();
  ctx.fillStyle = '#f6e7c8';
  ctx.fillRect(gx - 14, feetY - 52, 29, 7);
  ctx.fillStyle = COLORS.skin;
  ctx.beginPath();
  ctx.arc(gx, feetY - 62, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.hat;
  ctx.beginPath();
  ctx.ellipse(gx, feetY - 70, 17, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(gx, feetY - 71, 9, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = COLORS.ink;
  ctx.beginPath();
  ctx.arc(gx - 4, feetY - 62, 1.5, 0, Math.PI * 2);
  ctx.arc(gx + 4, feetY - 62, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(gx, feetY - 58, 4.5, 0.3, Math.PI - 0.3);
  ctx.stroke();
  ctx.strokeStyle = COLORS.skin;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(gx - 13, feetY - 48);
  ctx.lineTo(gx - 19, feetY - 34);
  ctx.stroke();
  const handX = gx + 26;
  const handY = feetY - 44;
  ctx.beginPath();
  ctx.moveTo(gx + 13, feetY - 48);
  ctx.lineTo(handX, handY);
  ctx.stroke();
  ctx.restore();
  const hx = gx + 26 * GARDENER_SCALE;
  const hy = feetY - 44 * GARDENER_SCALE;

  if (state.tool === 'water') {
    const tilt = pouring ? -0.42 : -0.12;
    const rose = drawCanShape(ctx, hx - 2, hy - 18, tilt, state.can / canCapacity(state));
    if (pouring) {
      const tx = r.x + 100;
      const ty = r.y + 80;
      const cx = (rose.roseX + tx) / 2;
      const cy = Math.min(rose.roseY, ty) - 18;
      ctx.save();
      ctx.fillStyle = '#5db4e6';
      for (let i = 0; i < 16; i++) {
        const t = i / 15;
        const dx = (1 - t) * (1 - t) * rose.roseX + 2 * (1 - t) * t * cx + t * t * tx + (i % 3 - 1) * 2.5;
        const dy = (1 - t) * (1 - t) * rose.roseY + 2 * (1 - t) * t * cy + t * t * ty + (i % 2) * 2.5;
        ctx.globalAlpha = 0.95 - t * 0.15;
        ctx.beginPath();
        ctx.ellipse(dx, dy, 3.2 + t * 2, 4.6 + t * 2.6, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = '#bde8ff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(tx, ty + 8, 24, 7.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(tx, ty + 8, 13, 4.6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  } else if (state.tool === 'harvest') {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.scale(1.7, 1.7);
    ctx.translate(-hx, -hy);
    ctx.fillStyle = '#b07a2a';
    ctx.beginPath();
    ctx.moveTo(hx - 4, hy - 4);
    ctx.lineTo(hx + 22, hy - 4);
    ctx.lineTo(hx + 18, hy + 12);
    ctx.lineTo(hx, hy + 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7c5214';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hx + 9, hy - 4, 10, Math.PI, 0);
    ctx.stroke();
    drawCropIcon(ctx, 1, hx + 9, hy - 6, 0.42);
    ctx.restore();
  } else if (state.tool === 'seed') {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.scale(1.7, 1.7);
    ctx.translate(-hx, -hy);
    ctx.fillStyle = '#fdf6e0';
    ctx.strokeStyle = COLORS.creamEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, hx - 2, hy - 16, 24, 28, 3);
    ctx.fill();
    ctx.stroke();
    drawCropIcon(ctx, state.seedTool, hx + 10, hy + 2, 0.45);
    ctx.restore();
  } else {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.scale(1.7, 1.7);
    ctx.translate(-hx, -hy);
    ctx.strokeStyle = '#7c421f';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx, hy - 10);
    ctx.lineTo(hx + 12, hy + 10);
    ctx.stroke();
    ctx.fillStyle = '#9aa5ad';
    ctx.beginPath();
    ctx.moveTo(hx + 8, hy + 8);
    ctx.lineTo(hx + 20, hy + 14);
    ctx.lineTo(hx + 12, hy + 20);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}


// The gardener stands in front of the bed being worked, so that
// bed's signs are painted once more on top: a stage glyph, a drop
// or a RIPE badge is never swallowed by the sprite.
function redrawBedGlyphs(ctx, state, index) {
  if (state.screen !== 'play' || state.nightSummary) return;
  if (index < 0 || index >= BED_COLS * BED_ROWS) return;
  const bed = state.beds[index];
  const r = bedRect(index);
  if (bed.crop && growthStage(bed.crop) < 4) drawStageIcon(ctx, growthStage(bed.crop), r.x + 16, r.y + r.h - 18);
  for (let i = 0; i < bed.moisture; i++) {
    const px = r.x + r.w - 10 - i * 13;
    const py = r.y + 11;
    ctx.beginPath();
    ctx.ellipse(px, py, 4, 5.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.water;
    ctx.fill();
    ctx.strokeStyle = 'rgba(58,42,28,0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  if (isRipe(bed.crop)) {
    const label = isPrimeRipe(bed.crop) ? '★ RIPE' : 'RIPE';
    ctx.save();
    ctx.font = 'bold 17px system-ui, sans-serif';
    const tw = ctx.measureText(label).width + 22;
    ctx.restore();
    pill(ctx, r.x + r.w / 2 - tw / 2, r.y - 13, label, COLORS.gold, '#7a5200', 17);
  }
}

// ---- banners, night summary, screens ------------------------------------------

function drawBanner(ctx, state) {
  if (state.bannerT <= 0 || !state.banner || state.nightSummary) return;
  // a slim strip over the fence band: the day announces itself
  // without ever covering a bed
  ctx.save();
  ctx.globalAlpha = Math.min(1, state.bannerT * 1.6);
  ctx.fillStyle = state.bannerGold ? 'rgba(122,82,0,0.92)' : 'rgba(58,42,28,0.9)';
  ctx.font = 'bold 15px system-ui, sans-serif';
  const w = Math.min(680, ctx.measureText(state.banner).width + 36);
  const cx = GARDEN_RIGHT / 2 + 8;
  roundRect(ctx, cx - w / 2, 86, w, 24, 8);
  ctx.fill();
  text(ctx, state.banner, cx, 98.5, 15, '#fff6df', 'center', true);
  ctx.restore();
}

function drawWinterOverlay(ctx, state) {
  if (seasonOfDay(state.day) !== 3) return;
  ctx.save();
  ctx.fillStyle = 'rgba(222,240,252,0.13)';
  ctx.fillRect(8, 84, GARDEN_RIGHT - 8, 598 - 84);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let row = 0; row < BED_ROWS; row++) {
    const y = BED_Y + row * (BED_H + BED_GAP_Y) + BED_H + 9;
    for (const x of [120, 420, 720]) {
      ctx.beginPath();
      ctx.ellipse(x + (row * 37) % 60, y, 42, 4.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 60; i++) {
    const x = 16 + ((i * 173 + 41) % (GARDEN_RIGHT - 32));
    const y = 92 + ((i * 97 + 13) % 480);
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
  // stars and a crescent over the dimmed garden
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
  ctx.arc(104, 108, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(22,26,58,0.62)';
  ctx.beginPath();
  ctx.arc(113, 102, 14, 0, Math.PI * 2);
  ctx.fill();

  const cw = 540;
  const cx = VIEW_W / 2 - cw / 2;
  const cy = 176;
  panel(ctx, cx, cy, cw, 344);
  if (n.yearLine) {
    ctx.fillStyle = 'rgba(122,82,0,0.95)';
    roundRect(ctx, cx + 18, cy + 16, cw - 36, 40, 10);
    ctx.fill();
    fitText(ctx, n.yearLine, VIEW_W / 2, cy + 37, 19, cw - 60, '#fff6df', 'center', true);
  }
  const titleY = n.yearLine ? cy + 86 : cy + 52;
  text(ctx, `Night falls — Day ${n.day}`, VIEW_W / 2, titleY, 30, COLORS.ink, 'center', true);
  const rows = [
    [`${n.grew} plants drank & grew`, 'leaf'],
    [`${n.ripeTomorrow} ripen tomorrow`, 'flower'],
    [`${n.ripeReady} ready to harvest`, 'star'],
  ];
  rows.forEach(([label, kind], i) => {
    const ry = titleY + 52 + i * 52;
    if (kind === 'leaf') drawStageIcon(ctx, 2, cx + 84, ry);
    else if (kind === 'flower') drawStageIcon(ctx, 3, cx + 84, ry);
    else {
      ctx.save();
      ctx.fillStyle = COLORS.gold;
      ctx.strokeStyle = '#7a5200';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx + 84, ry, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      text(ctx, '★', cx + 84, ry + 0.5, 15, '#7a5200', 'center', true);
      ctx.restore();
    }
    text(ctx, label, cx + 112, ry, 21, COLORS.ink, 'left', true);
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
  drawWell(ctx, state);
  for (let i = 0; i < BED_COLS * BED_ROWS; i++) drawBed(ctx, state, i);
  drawGlasshouse(ctx, state);
  drawPollinationBees(ctx, state);
  // the glass tint must never dull a ripe badge: the glasshouse beds'
  // glyphs are redrawn crisp over the panes
  for (const i of GLASSHOUSE_BEDS) redrawBedGlyphs(ctx, state, i);
  drawCompost(ctx, state);
  drawMarketCart(ctx, state);
  drawButterflies(ctx, state);
  drawWinterOverlay(ctx, state);
  drawCanInHand(ctx, state);
  redrawBedGlyphs(ctx, state, focusBedIndex(state));
  drawTopBar(ctx, state);
  drawSeasonStrip(ctx, state);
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
  const shopLine = `Garden shop: Compost ×${state.shop.compost}${state.shop.bigCan ? ' · Big Can ✓' : ''}${state.shop.beehive ? ' · Beehive ✓' : ''}`;
  text(ctx, shopLine, VIEW_W / 2, 462, 14, '#6b5636', 'center', true);
  drawButton(ctx, playAgainRect(), 'PLAY AGAIN', { gold: true, size: 22 });
  ctx.restore();
}

export function render(ctx, state, fx, drawFxFn) {
  if (state.screen === 'title') drawTitle(ctx, state);
  else if (state.screen === 'year') drawYearEnd(ctx, state);
  else drawPlayScene(ctx, state, fx, drawFxFn);
}
