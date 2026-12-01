// config.js — every constant of SEASONFALL GARDEN in one place: the field geometry,
// the four crops with their schedules and season bonuses, the weather table, and the
// palette. No behaviour lives here; garden.js and economy.js read these tables.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The year: four seasons of seven days each.
export const DAYS_PER_SEASON = 7;
export const YEAR_DAYS = 28;
export const SEASONS = [
  { name: 'Spring', color: '#7ec850', dark: '#4d8f2f' },
  { name: 'Summer', color: '#f2b134', dark: '#c07f14' },
  { name: 'Autumn', color: '#e07b39', dark: '#a8561f' },
  { name: 'Winter', color: '#7fb3d5', dark: '#4a7fa5' },
];

// Beds: a 6 by 3 grid that owns the left of the screen.
export const BED_COLS = 6;
export const BED_ROWS = 3;
export const BED_W = 138;
export const BED_H = 128;
export const BED_X = 36;
export const BED_Y = 128;
export const BED_GAP_X = 12;
export const BED_GAP_Y = 14;

export function bedRect(index) {
  const col = index % BED_COLS;
  const row = Math.floor(index / BED_COLS);
  return {
    x: BED_X + col * (BED_W + BED_GAP_X),
    y: BED_Y + row * (BED_H + BED_GAP_Y),
    w: BED_W,
    h: BED_H,
  };
}

// Crops pay off on different schedules: a radish is quick and cheap, a pumpkin is
// slow and dear. `bonus` is the season whose price is doubled (the star season).
export const CROPS = [
  { id: 'radish', name: 'Radish', seedCost: 2, price: 6, growDays: 2, bonus: 0, ripe: '#e23b3b', flower: '#f6c9d8' },
  { id: 'tomato', name: 'Tomato', seedCost: 5, price: 16, growDays: 4, bonus: 1, ripe: '#e2483d', flower: '#ffd94d' },
  { id: 'melon', name: 'Melon', seedCost: 7, price: 24, growDays: 5, bonus: 1, ripe: '#57a64b', flower: '#ffe066' },
  { id: 'pumpkin', name: 'Pumpkin', seedCost: 9, price: 32, growDays: 6, bonus: 2, ripe: '#ef7d1a', flower: '#ffb347' },
];

// Weather lands on the soil at the end of the day: `moisture` is added to every
// bed (clamped to 0..3). Frost also stalls a sprout for that night.
export const WEATHER = {
  sunny: { label: 'Sunny', moisture: -1 },
  cloudy: { label: 'Cloudy', moisture: 0 },
  rain: { label: 'Rain', moisture: 2 },
  drought: { label: 'Drought', moisture: -2 },
  frost: { label: 'Frost', moisture: -1, stallsSprouts: true },
};

export const START_COINS = 40;
export const START_SEEDS = [4, 2, 1, 1];
export const CAN_CAPACITY = 6;
export const WATER_AMOUNT = 2;
export const MAX_MOISTURE = 3;

// The market pays the crop value plus this share again as an order bonus.
export const ORDER_BONUS_RATE = 0.9;

// Year-end grades, best first: [minimum earned, letter].
export const GRADE_STEPS = [
  [1600, 'S'],
  [1100, 'A'],
  [650, 'B'],
  [300, 'C'],
];

// Right-hand panels and the toolbar share one geometry table so input hit-tests
// and rendering can never disagree about where a button is.
export const PANEL_X = 940;
export const PANEL_W = 304;
export const TOOLBAR_Y = 556;

export const COLORS = {
  ink: '#33241a',
  cream: '#fff6df',
  creamEdge: '#d9c48f',
  grassA: '#5da24a',
  grassB: '#549544',
  soilDry: '#b98a5a',
  soilWet: '#6e4a2c',
  gold: '#ffcf3f',
  leaf: '#3f9e4d',
  leafDark: '#2c7a38',
  water: '#4db8e8',
  canBody: '#8a94a6',
  canDark: '#5d6678',
};
