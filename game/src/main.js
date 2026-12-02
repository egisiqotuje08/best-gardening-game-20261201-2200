// main.js — boot and heartbeat: build the year, wire mouse and keyboard to
// input.js, advance the feedback effects, and paint with render.js. With a
// ?shot=cover|spring|autumn|winter|year parameter the scripted gardener in
// shots.js stages that scene first and the frame is held still for the
// camera; the staged state is published for play-testing tools.

import { VIEW_H, VIEW_W } from './config.js';
import { canCapacity, growthStage, isPrimeRipe, isRipe, newGame } from './garden.js';
import { drawFx, makeFx, updateFx } from './fx.js';
import { render } from './render.js';
import { handleClick, handleKey } from './input.js';
import { simulateYear, stageScene } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 1) || 1;
const shot = params.get('shot');

let state = newGame(seed);
let fx = makeFx();

function bedSummary(s) {
  const stages = [0, 0, 0, 0, 0];
  const ripeTypes = [];
  let primeRipe = 0;
  let rich = 0;
  let tired = 0;
  for (const bed of s.beds) {
    if (!bed.crop) continue;
    stages[growthStage(bed.crop)]++;
    if (isRipe(bed.crop)) ripeTypes.push(bed.crop.type);
    if (isPrimeRipe(bed.crop)) primeRipe++;
    if (bed.soil === 'rich') rich++;
    if (bed.soil === 'tired') tired++;
  }
  return { stages, ripeTypes, primeRipe, rich, tired };
}

if (shot) {
  stageScene(state, fx, shot);
  const info = {
    scene: shot,
    day: state.day,
    earned: state.earned,
    coins: state.coins,
    harvested: state.harvested,
    primesHarvested: state.primesHarvested,
    yearOver: state.yearOver,
    basket: [...state.basket],
    primeBasket: [...state.primeBasket],
    seeds: [...state.seeds],
    shop: { ...state.shop },
    can: state.can,
    canCapacity: canCapacity(state),
    order: state.order ? { ...state.order } : null,
    order2: state.order2 ? { ...state.order2 } : null,
    beds: bedSummary(state),
  };
  window.__shotInfo = info;
  document.title = `SHOT ${shot} day=${info.day} earned=${info.earned} yearOver=${info.yearOver}`;
  console.log('shot-info', JSON.stringify(info));
} else {
  const year = simulateYear(seed);
  console.log('sim-year', JSON.stringify({ earned: year.earned, harvested: year.harvested, primes: year.primesHarvested, yearOver: year.yearOver }));
}

const hooks = {
  restart() {
    state = newGame(seed);
    fx = makeFx();
    state.screen = 'play';
  },
};

// a small window for play-testing tools: the live state, read-only by habit
window.__seasonfall = () => state;

function toGameCoords(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW_W,
    y: ((event.clientY - rect.top) / rect.height) * VIEW_H,
  };
}

canvas.addEventListener('pointermove', (event) => {
  const p = toGameCoords(event);
  state.mouse.x = p.x;
  state.mouse.y = p.y;
});

canvas.addEventListener('pointerdown', (event) => {
  const p = toGameCoords(event);
  state.mouse.x = p.x;
  state.mouse.y = p.y;
  state.mouse.down = true;
  handleClick(state, fx, p.x, p.y, hooks);
});

window.addEventListener('pointerup', () => {
  state.mouse.down = false;
});

window.addEventListener('keydown', (event) => {
  if (event.key === ' ') event.preventDefault();
  handleKey(state, fx, event.key, hooks);
});

let last = performance.now();
let paints = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const frozen = Boolean(shot);
  updateFx(fx, dt, frozen);
  if (!frozen) {
    if (state.bannerT > 0) state.bannerT = Math.max(0, state.bannerT - dt * 0.35);
    if (state.duskT > 0) state.duskT = Math.max(0, state.duskT - dt * 0.55);
    for (const bed of state.beds) {
      if (bed.pop > 0) bed.pop = Math.max(0, bed.pop - dt * 5);
    }
  }
  render(ctx, state, fx, drawFx);
  paints++;
  if (shot && paints >= 2 && !window.__shotReady) {
    window.__shotReady = true;
    document.title += ' ready';
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
