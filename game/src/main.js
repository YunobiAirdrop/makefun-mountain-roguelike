// main.js — game state and keyboard turns: movement, gear gates, pickups,
// region travel, quest settlement, the changed return, death and victory.
// Rendering lives in render.js, fighting in combat.js, generation in world.js.

import { generatePass, applyReturnChange, GEAR } from './world.js';
import { adjacent, resolveChoice, enemyTurn } from './combat.js';
import { render } from './render.js';
import { stageShot } from './shots.js';

const BLOCKING = new Set(['#', 'T', '^', ':']);
const GATE_GEAR = { '=': 'crampons', '~': 'rope', 'D': 'lantern' };
const GATE_NAME = { '=': 'the icefall', '~': 'the deep ford', 'D': 'the dark shrine' };

export function createState(seed) {
  const pass = generatePass(seed);
  const state = {
    pass,
    region: pass.regions[0],
    player: {
      x: 3, y: 10, hp: 24, maxHp: 24, rations: 3, focus: 0,
      gear: {}, oilCharges: 0, bracing: false,
    },
    log: [`The mountain calls. Seed ${seed}: nine regions, one quest, no second chances.`],
    turn: 0,
    kills: 0,
    encounter: null,
    banner: '',
    over: null,
    say(msg) { this.log.push(msg); },
    questSettled() {
      if (this.pass.quest.done) return;
      this.pass.quest.done = true;
      const changes = applyReturnChange(this.pass);
      this.banner = 'QUEST SETTLED — BUT THE PASS HAS CHANGED BEHIND YOU. GET HOME TO REGION 1.';
      this.say(`The mountain answers: ${changes.join('; ')}.`);
    },
  };
  return state;
}

function refreshEncounter(state) {
  const p = state.player;
  state.encounter = state.region.enemies.find((e) => e.alive && adjacent(e, p)) || null;
}

function endTurn(state) {
  state.turn += 1;
  const p = state.player;
  for (const enemy of state.region.enemies) {
    if (!enemy.alive) continue;
    const dist = Math.abs(enemy.x - p.x) + Math.abs(enemy.y - p.y);
    if (dist <= 7) enemyTurn(state, enemy);
    if (p.hp <= 0) break;
  }
  if (p.hp <= 0 && !state.over) {
    state.over = {
      title: '☠ RUN ENDED — YOU DIED',
      lines: [
        `Death in Region ${state.region.id}/9 (${state.region.name}) on turn ${state.turn}, seed ${state.pass.seed}.`,
        state.pass.quest.done
          ? `Quest: ${state.pass.quest.title} — SETTLED ✓, but you never made it home.`
          : `Quest: ${state.pass.quest.title} — unfinished. The mountain keeps it.`,
        `Kills ${state.kills} · Gear carried: ${Object.keys(p.gear).join(', ') || 'none'} · Rations left ${p.rations}.`,
        'Outcome: the pass wins this seed. A better line, shove or brace might not have.',
      ],
    };
    state.say('You die on the pass. Death ends the run.');
  }
  refreshEncounter(state);
}

function pickup(state, x, y) {
  const item = state.region.items.find((i) => !i.taken && i.x === x && i.y === y);
  if (!item) return;
  item.taken = true;
  state.region.grid[y][x] = '.';
  const p = state.player;
  if (item.kind === 'objective') {
    state.say(state.pass.quest.type === 'relic'
      ? 'You lift the Sun Relic (*). It is warm. Now carry it home through the changed pass.'
      : 'You shatter the Curse Stone (O). Something vast exhales — and the pass shifts.');
    state.questSettled();
  } else if (item.kind === 'ration') {
    p.rations += 1;
    state.say(`Picked up a trail ration (${p.rations} carried). Eat with E, or spend one to flee.`);
  } else {
    p.gear[item.kind] = true;
    if (item.kind === 'oil') p.oilCharges += 2;
    state.say(`GEAR: ${item.label} — opens ${GEAR[item.kind].opens}.`);
  }
}

function travel(state, destId) {
  const from = state.region.id;
  state.region = state.pass.regions[destId - 1];
  const p = state.player;
  // Arrive at the matching exit on the far side.
  for (let y = 0; y < state.region.grid.length; y += 1) {
    for (let x = 0; x < state.region.grid[y].length; x += 1) {
      if (state.region.grid[y][x] === String(from)) {
        p.x = x === 0 ? 1 : x === state.region.grid[y].length - 1 ? x - 1 : x;
        p.y = y === 0 ? 1 : y === state.region.grid.length - 1 ? y - 1 : y;
      }
    }
  }
  state.banner = '';
  state.say(`Region ${destId}/9 — ${state.region.name}.`);
  if (destId === 1 && state.pass.quest.done && !state.over) {
    state.over = {
      title: '★ QUEST COMPLETE — YOU MADE IT HOME',
      lines: [
        `${state.pass.quest.title} settled, and the changed pass crossed back to Region 1.`,
        `Seed ${state.pass.seed} · ${state.turn} turns · HP ${p.hp}/${p.maxHp} · kills ${state.kills} · rations left ${p.rations}.`,
        `Gear that shaped the run: ${Object.keys(p.gear).join(', ') || 'none'}.`,
        'Outcome: the mountain called, and this time you answered.',
      ],
    };
  }
  refreshEncounter(state);
}

export function doMove(state, dx, dy) {
  if (state.over) return;
  const p = state.player;
  const tx = p.x + dx;
  const ty = p.y + dy;
  const tile = state.region.grid[ty]?.[tx];
  if (tile === undefined) return;
  const foe = state.region.enemies.find((e) => e.alive && e.x === tx && e.y === ty);
  if (foe) {
    state.encounter = foe;
    state.say(`You face the ${foe.name}. Choose 1-5, or move — position is a choice.`);
    return;
  }
  if (BLOCKING.has(tile)) {
    state.say(tile === ':' ? 'Cliff edge (:) — a long way down. Shove enemies here; do not step here.'
      : 'Rock and pine block the way.');
    return;
  }
  const gateGear = GATE_GEAR[tile];
  if (gateGear && !p.gear[gateGear]) {
    state.say(`GEAR GATE: ${GATE_NAME[tile]} stops you — you need ${GEAR[gateGear].label} (found earlier in the pass).`);
    state.banner = `⛔ ${GATE_NAME[tile].toUpperCase()} NEEDS ${GEAR[gateGear].label.toUpperCase()}`;
    return;
  }
  if (gateGear) state.say(`Your ${GEAR[gateGear].label} gets you across ${GATE_NAME[tile]}.`);
  if (/[1-9]/.test(tile)) { travel(state, Number(tile)); endTurn(state); return; }
  p.x = tx;
  p.y = ty;
  if (tile === 'S') state.say(`Cairn sign: "${state.pass.quest.clue}"`);
  if (tile === 'o') state.say('Oil slick (o) underfoot — flammable. Shove something into it.');
  pickup(state, tx, ty);
  endTurn(state);
}

export function doChoice(state, choiceId) {
  if (state.over || !state.encounter) return;
  if (resolveChoice(state, state.encounter, choiceId)) endTurn(state);
  refreshEncounter(state);
}

export function doEat(state) {
  const p = state.player;
  if (state.over) return;
  if (p.rations <= 0) { state.say('No rations left.'); return; }
  if (p.hp >= p.maxHp) { state.say('Already at full HP — save the ration.'); return; }
  p.rations -= 1;
  p.hp = Math.min(p.maxHp, p.hp + 6);
  state.say(`You eat a ration (+6 HP, ${p.rations} left). HP ${p.hp}/${p.maxHp}.`);
  endTurn(state);
}

// ---- browser wiring ----
const params = new URLSearchParams(location.search);
const seed = params.get('seed') || `MTN-${Math.floor(Math.random() * 9000 + 1000)}`;
let state = createState(seed);
const els = {
  map: document.getElementById('map'),
  panel: document.getElementById('panel'),
  log: document.getElementById('log'),
  banner: document.getElementById('banner'),
  overlay: document.getElementById('overlay'),
};
const shot = params.get('shot');
if (shot) stageShot(shot, state, { doMove, doChoice });
render(state, els);
document.getElementById('status').textContent =
  `When the Mountain Calls, seed ${seed}. ${state.pass.quest.title}. Region 1 of 9.`;

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
};
addEventListener('keydown', (ev) => {
  const key = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
  if (key === 'r') { state = createState(state.pass.seed); render(state, els); return; }
  if (key === 'n') {
    const fresh = `MTN-${Math.floor(Math.random() * 9000 + 1000)}`;
    state = createState(fresh);
    render(state, els);
    return;
  }
  if (state.over) return;
  if (['1', '2', '3', '4', '5'].includes(key) && state.encounter) {
    const ids = ['strike', 'shove', 'brace', 'gear', 'flee'];
    let id = ids[Number(key) - 1];
    if (id === 'gear') {
      // Re-derive the gear answer the panel is showing.
      const foe = state.encounter;
      id = foe.kind === 'wraith' && state.player.gear.salt ? 'salt'
        : state.player.gear.oil && state.player.oilCharges > 0 ? 'oil'
        : state.player.gear.rope ? 'snare' : 'none';
    }
    doChoice(state, id);
  } else if (key === 'e') doEat(state);
  else if (MOVES[key]) { doMove(state, MOVES[key][0], MOVES[key][1]); ev.preventDefault(); }
  else return;
  render(state, els);
});
els.panel.addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-choice]');
  if (btn) { doChoice(state, btn.dataset.choice); render(state, els); }
});
