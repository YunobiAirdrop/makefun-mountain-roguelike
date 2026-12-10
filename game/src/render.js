// render.js — draws the whole game as coloured ASCII: the region map on the
// left, and a panel that always names the seed, region (1-9), quest, true
// clue and gear, so the run reads at a glance in any screenshot.

import { GEAR } from './world.js';
import { describeIntent, encounterChoices } from './combat.js';

const GLYPH_CLASS = {
  '@': 'g-player', '#': 'g-rock', 'T': 'g-pine', '^': 'g-peak', '.': 'g-path',
  ',': 'g-ground', ':': 'g-cliff', '~': 'g-water', '=': 'g-ice', 'o': 'g-oil',
  'D': 'g-dark', '"': 'g-snow', '*': 'g-relic', 'O': 'g-curse', 'S': 'g-sign',
  'w': 'g-foe', 'l': 'g-foe', 'b': 'g-foe', 'g': 'g-foe', 'W': 'g-wraith', 'B': 'g-beast',
  ']': 'g-gear', '%': 'g-gear', '&': 'g-gear', '!': 'g-gear', 'r': 'g-food',
};

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function mapHtml(state) {
  const { region, player } = state;
  const foeAt = new Map();
  for (const e of region.enemies) if (e.alive) foeAt.set(`${e.x},${e.y}`, e);
  let html = '';
  for (let y = 0; y < region.grid.length; y += 1) {
    for (let x = 0; x < region.grid[y].length; x += 1) {
      let ch = region.grid[y][x];
      let cls = GLYPH_CLASS[ch] || (/[1-9]/.test(ch) ? 'g-exit' : 'g-ground');
      const foe = foeAt.get(`${x},${y}`);
      if (foe) { ch = foe.glyph; cls = GLYPH_CLASS[ch] || 'g-foe'; }
      if (x === player.x && y === player.y) { ch = '@'; cls = 'g-player'; }
      html += `<span class="${cls}">${esc(ch)}</span>`;
    }
    html += '\n';
  }
  return html;
}

function passMiniMap(state) {
  let cells = '';
  for (let id = 1; id <= 9; id += 1) {
    const here = id === state.region.id;
    const target = id === state.pass.quest.targetRegion && !state.pass.quest.done;
    cells += `<span class="mini${here ? ' mini-here' : ''}">${here ? '@' : id}${target ? '*' : ''}</span>`;
    if (id % 3 === 0 && id < 9) cells += '<br>';
  }
  return cells;
}

function gearHtml(state) {
  const p = state.player;
  return Object.entries(GEAR).map(([kind, def]) => {
    const have = Boolean(p.gear[kind]);
    const extra = kind === 'oil' && have ? ` ×${p.oilCharges}` : '';
    return `<div class="gear ${have ? 'have' : 'missing'}">${have ? '✓' : '✗'} ${def.label}${extra} <span>— ${def.opens}</span></div>`;
  }).join('');
}

function encounterHtml(state) {
  const enemy = state.encounter;
  if (!enemy) {
    return `<div class="box help"><b>Move</b> WASD / arrows / HJKL · <b>E</b> eat ration (+6 HP)
      · <b>R</b> restart seed · <b>N</b> new seed<br>
      Walk into a numbered exit to cross regions. HP 0 = death ends the run.</div>`;
  }
  const choices = encounterChoices(state, enemy)
    .map((c) => `<button class="choice" data-choice="${c.id}"><b>${c.key}</b> ${esc(c.text)}</button>`)
    .join('');
  return `<div class="box encounter">
    <div class="enc-title">⚔ ORDINARY ENCOUNTER — ${esc(enemy.name)} (HP ${enemy.hp}/${enemy.maxHp})${enemy.exposed ? ' · EXPOSED' : ''}</div>
    <div class="telegraph">${esc(describeIntent(enemy))}</div>
    ${choices}
    <div class="enc-note">…or move: position is a choice — step off the line, use cliff (:) &amp; oil (o).</div>
  </div>`;
}

export function render(state, els) {
  const p = state.player;
  const q = state.pass.quest;
  els.map.innerHTML = mapHtml(state);
  els.banner.textContent = state.banner || '';
  els.banner.className = state.banner ? 'banner show' : 'banner';
  const hpPct = Math.max(0, Math.round((p.hp / p.maxHp) * 100));
  els.panel.innerHTML = `
    <div class="row big"><span>SEED <b>${esc(state.pass.seed)}</b></span>
      <span>REGION <b>${state.region.id}/9 ${esc(state.region.name)}</b></span></div>
    <div class="row"><div class="minimap">${passMiniMap(state)}</div>
      <div class="vitals">HP <b>${Math.max(0, p.hp)}/${p.maxHp}</b>
        <span class="hpbar"><span style="width:${hpPct}%"></span></span><br>
        Rations <b>${p.rations}</b> · Focus <b>${p.focus}</b> · Turn <b>${state.turn}</b> · Kills <b>${state.kills}</b></div></div>
    <div class="box quest"><b>QUEST — ${esc(q.title)}</b> ${q.done ? '<span class="done">✓ SETTLED — GET HOME TO REGION 1</span>' : ''}<br>
      ${esc(q.verb)}<br><span class="clue">${esc(q.clue)}</span></div>
    <div class="box"><b>GEAR — decisions you carry</b><div class="gearwrap">${gearHtml(state)}</div></div>
    ${state.pass.changed ? `<div class="box changed"><b>THE PASS HAS CHANGED</b><br>${state.pass.changes.map(esc).join('<br>')}</div>` : ''}
    ${encounterHtml(state)}`;
  els.log.innerHTML = state.log.slice(-4).map((l) => `<div>${esc(l)}</div>`).join('');
  if (state.over) {
    els.overlay.innerHTML = `<div class="endcard">
      <div class="endtitle">${esc(state.over.title)}</div>
      ${state.over.lines.map((l) => `<div>${esc(l)}</div>`).join('')}
      <div class="endkeys">Press <b>R</b> to retry seed ${esc(state.pass.seed)} · <b>N</b> for a new seed</div>
    </div>`;
    els.overlay.className = 'overlay show';
  } else {
    els.overlay.className = 'overlay';
    els.overlay.innerHTML = '';
  }
}
