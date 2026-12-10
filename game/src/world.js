// world.js — generates the seeded mountain pass: nine connected regions in a
// 3x3 grid, one quest with a true clue, gear placed before the danger it
// opens, ordinary enemies beside tactical terrain (cliff, oil, choke rocks),
// and the changed pass the player must cross on the way back.

import { makeRng } from './rng.js';

export const RW = 36;
export const RH = 20;

export const GEAR = {
  crampons: { label: 'Crampons', opens: 'icefall R5', glyph: ']' },
  rope: { label: 'Rope', opens: 'deep ford R6', glyph: '%' },
  lantern: { label: 'Lantern', opens: 'dark shrine R8', glyph: '&' },
  oil: { label: 'Oil flask', opens: 'burn a foe (4)', glyph: '!' },
  salt: { label: 'Salt pouch', opens: 'sear wraith (4)', glyph: ':' },
};

const REGION_NAMES = [
  'Trailhead', 'Pine Hollow', 'Scree Slope',
  'Goat Ledge', 'The Icefall', 'Deep Ford',
  'Wind Gap', 'Old Shrine', 'Summit Cairn',
];

export const ENEMY_TYPES = {
  wolf: { glyph: 'w', name: 'Pass wolf', hp: 9, bite: 3, lunge: 6 },
  lynx: { glyph: 'l', name: 'Scree lynx', hp: 7, bite: 2, lunge: 5 },
  bandit: { glyph: 'b', name: 'Toll bandit', hp: 12, bite: 4, lunge: 5 },
  wraith: { glyph: 'W', name: 'Curse wraith', hp: 10, bite: 4, lunge: 7 },
  goat: { glyph: 'g', name: 'Mad scree-goat', hp: 8, bite: 2, lunge: 7 },
  beast: { glyph: 'B', name: 'The Hollow Beast', hp: 22, bite: 5, lunge: 8 },
};

const QUESTS = {
  relic: {
    title: 'RECOVER THE RELIC',
    verb: 'Take the Sun Relic (*) and carry it home to Region 1.',
    clue: (r) => `True clue: the Sun Relic (*) sleeps in Region ${r}, past ice, ford and dark. Gear first, glory second.`,
  },
  curse: {
    title: 'BREAK THE CURSE',
    verb: 'Shatter the Curse Stone (O), then return alive to Region 1.',
    clue: (r) => `True clue: the Curse Stone (O) stands in Region ${r}; its wraiths fear salt. Break it and run home.`,
  },
  beast: {
    title: 'DRIVE OUT THE BEAST',
    verb: 'Wound the Hollow Beast (B) until it flees, then return to Region 1.',
    clue: (r) => `True clue: the Hollow Beast (B) dens in Region ${r}. It lunges in a straight line — never stand in it.`,
  },
};

function blankRegion(id) {
  const grid = [];
  for (let y = 0; y < RH; y += 1) {
    const row = [];
    for (let x = 0; x < RW; x += 1) {
      row.push(x === 0 || y === 0 || x === RW - 1 || y === RH - 1 ? '#' : ',');
    }
    grid.push(row);
  }
  return { id, name: REGION_NAMES[id - 1], grid, enemies: [], items: [] };
}

function neighbours(id) {
  const col = (id - 1) % 3;
  const row = Math.floor((id - 1) / 3);
  const out = {};
  if (col > 0) out.west = id - 1;
  if (col < 2) out.east = id + 1;
  if (row > 0) out.north = id - 3;
  if (row < 2) out.south = id + 3;
  return out;
}

// Carve the cross of paths every region shares, then exits labelled with the
// destination region's number so the 1-9 pass reads at a glance.
function carvePaths(region) {
  const midY = Math.floor(RH / 2);
  const midX = Math.floor(RW / 2);
  for (let x = 1; x < RW - 1; x += 1) region.grid[midY][x] = '.';
  for (let y = 1; y < RH - 1; y += 1) region.grid[y][midX] = '.';
  const n = neighbours(region.id);
  if (n.east) region.grid[midY][RW - 1] = String(n.east);
  if (n.west) region.grid[midY][0] = String(n.west);
  if (n.south) region.grid[RH - 1][midX] = String(n.south);
  if (n.north) region.grid[0][midX] = String(n.north);
}

function scatter(region, rng, density) {
  for (let y = 1; y < RH - 1; y += 1) {
    for (let x = 1; x < RW - 1; x += 1) {
      if (region.grid[y][x] !== ',') continue;
      const roll = rng.next();
      if (roll < density) region.grid[y][x] = 'T';
      else if (roll < density + 0.05) region.grid[y][x] = '^';
      else if (roll < density + 0.09) region.grid[y][x] = '#';
    }
  }
}

// A vertical hazard band the player cannot cross without its gear. The exit
// beyond it stays visible, so the gate reads as a promise, not a wall.
function hazardBand(region, tile, x) {
  for (let y = 1; y < RH - 1; y += 1) region.grid[y][x] = tile;
}

// Cliff edge + oil slick beside the path: the terrain ordinary encounters
// are fought over. Shove an enemy onto ':' and it falls; onto 'o' and a
// spark (or your oil flask) finishes the argument.
function tacticalTerrain(region, rng) {
  const midY = Math.floor(RH / 2);
  const cliffX = rng.int(8, 12);
  for (let y = midY - 4; y <= midY + 4; y += 1) {
    if (y !== midY) region.grid[y][cliffX] = ':';
  }
  region.grid[midY][cliffX] = '.';
  const oilX = rng.int(23, 28);
  region.grid[midY - 1][oilX] = 'o';
  region.grid[midY][oilX] = 'o';
  region.grid[midY + 1][oilX] = 'o';
  region.grid[midY - 1][oilX + 1] = 'o';
  // Choke rocks above and below the path: brace here, one enemy at a time.
  region.grid[midY - 1][18] = '#';
  region.grid[midY + 1][18] = '#';
}

function placeEnemy(region, rng, kind, nearPath = true) {
  const midY = Math.floor(RH / 2);
  for (let tries = 0; tries < 60; tries += 1) {
    const x = rng.int(4, RW - 5);
    const y = nearPath ? midY + rng.pick([-2, -1, 1, 2]) : rng.int(2, RH - 3);
    if (region.grid[y][x] !== ',' && region.grid[y][x] !== '.') continue;
    if (region.enemies.some((e) => e.x === x && e.y === y)) continue;
    const base = ENEMY_TYPES[kind];
    region.enemies.push({
      kind, glyph: base.glyph, name: base.name, x, y,
      hp: base.hp, maxHp: base.hp, bite: base.bite, lunge: base.lunge,
      intent: 'stalk', facing: { x: -1, y: 0 }, exposed: false, snared: 0, alive: true,
    });
    return;
  }
}

function placeItem(region, rng, kind, label, glyph) {
  const midY = Math.floor(RH / 2);
  for (let tries = 0; tries < 60; tries += 1) {
    const x = rng.int(3, RW - 4);
    const y = midY + rng.pick([-3, -2, 2, 3]);
    if (region.grid[y][x] !== ',') continue;
    region.grid[y][x] = glyph;
    region.items.push({ kind, label, glyph, x, y, taken: false });
    return;
  }
}

export function generatePass(seedText) {
  const rng = makeRng(seedText);
  const questType = rng.pick(['relic', 'curse', 'beast']);
  const targetRegion = questType === 'beast' ? 9 : 8;
  const regions = [];
  for (let id = 1; id <= 9; id += 1) {
    const region = blankRegion(id);
    carvePaths(region);
    scatter(region, rng, id <= 3 ? 0.16 : 0.09);
    tacticalTerrain(region, rng);
    regions.push(region);
  }
  const R = (id) => regions[id - 1];

  // Gear always sits before the danger it opens.
  placeItem(R(2), rng, 'crampons', GEAR.crampons.label, GEAR.crampons.glyph);
  placeItem(R(2), rng, 'oil', GEAR.oil.label, GEAR.oil.glyph);
  placeItem(R(4), rng, 'rope', GEAR.rope.label, GEAR.rope.glyph);
  placeItem(R(4), rng, 'salt', GEAR.salt.label, GEAR.salt.glyph);
  placeItem(R(7), rng, 'lantern', GEAR.lantern.label, GEAR.lantern.glyph);
  placeItem(R(3), rng, 'ration', 'Trail ration', 'r');
  placeItem(R(6), rng, 'ration', 'Trail ration', 'r');
  placeItem(R(7), rng, 'ration', 'Trail ration', 'r');

  // The three gates. A vertical band guards the east exit; in Regions 5-6 a
  // horizontal band also guards the south exit, so the gear is truly needed
  // and cannot be walked around.
  hazardBand(R(5), '=', 24); // icefall — crampons
  hazardBand(R(6), '~', 24); // deep ford — rope
  hazardBand(R(8), 'D', 24); // dark shrine — lantern
  for (let x = 1; x < RW - 1; x += 1) { R(5).grid[14][x] = '='; R(6).grid[14][x] = '~'; }

  // Ordinary enemies, denser and nastier deeper in. Region 1 is safe ground.
  placeEnemy(R(2), rng, 'wolf');
  placeEnemy(R(3), rng, 'goat');
  placeEnemy(R(3), rng, 'lynx');
  placeEnemy(R(4), rng, 'wolf');
  placeEnemy(R(5), rng, 'lynx');
  placeEnemy(R(6), rng, 'bandit');
  placeEnemy(R(7), rng, 'bandit');
  placeEnemy(R(7), rng, 'wolf');
  placeEnemy(R(8), rng, questType === 'curse' ? 'wraith' : 'bandit');
  placeEnemy(R(9), rng, questType === 'curse' ? 'wraith' : 'lynx');

  // The quest objective, east of the dark band so the lantern matters.
  const target = R(targetRegion);
  const midY = Math.floor(RH / 2);
  if (questType === 'beast') {
    const base = ENEMY_TYPES.beast;
    target.enemies.push({
      kind: 'beast', glyph: 'B', name: base.name, x: 29, y: midY,
      hp: base.hp, maxHp: base.hp, bite: base.bite, lunge: base.lunge,
      intent: 'stalk', facing: { x: -1, y: 0 }, exposed: false, snared: 0, alive: true,
    });
  } else {
    const glyph = questType === 'relic' ? '*' : 'O';
    target.grid[midY][29] = glyph;
    target.items.push({
      kind: 'objective', label: questType === 'relic' ? 'Sun Relic' : 'Curse Stone',
      glyph, x: 29, y: midY, taken: false,
    });
  }

  // The cairn sign at the trailhead carries the true clue.
  R(1).grid[midY - 2][4] = 'S';

  return {
    seed: String(seedText),
    quest: {
      type: questType,
      title: QUESTS[questType].title,
      verb: QUESTS[questType].verb,
      clue: QUESTS[questType].clue(targetRegion),
      targetRegion,
      done: false,
    },
    regions,
    changed: false,
    changes: [],
  };
}

// The pass changes behind you once the quest is settled: the way home is a
// different, harder mountain than the way out.
export function applyReturnChange(pass) {
  if (pass.changed) return pass.changes;
  pass.changed = true;
  const midY = Math.floor(RH / 2);
  const r3 = pass.regions[2];
  for (let y = midY - 2; y <= midY + 2; y += 1) {
    for (let x = 14; x <= 22; x += 1) r3.grid[y][x] = '#';
  }
  for (let x = 13; x <= 23; x += 1) r3.grid[midY + 4][x] = '.'; // the new gap
  for (let y = midY; y <= midY + 4; y += 1) { r3.grid[y][13] = '.'; r3.grid[y][23] = '.'; }
  const r6 = pass.regions[5];
  for (let y = 1; y < RH - 1; y += 1) { r6.grid[y][23] = '~'; r6.grid[y][25] = '~'; }
  const rng = makeRng(`${pass.seed}-storm`);
  placeEnemy(pass.regions[1], rng, 'wolf');
  placeEnemy(pass.regions[3], rng, 'wolf');
  for (const id of [1, 2, 3]) {
    const region = pass.regions[id - 1];
    for (let y = 1; y < RH - 1; y += 1) {
      for (let x = 1; x < RW - 1; x += 1) {
        if (region.grid[y][x] === ',' && rng.chance(0.35)) region.grid[y][x] = '"';
      }
    }
  }
  pass.changes = [
    'LANDSLIDE seals the old path in Region 3 (new gap to the south)',
    'FLOOD widens the ford in Region 6 to three columns',
    'STORM WOLVES den in Regions 2 and 4; snow chokes Regions 1-3',
  ];
  return pass.changes;
}
