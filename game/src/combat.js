// combat.js — the ordinary encounter, the heart of the game. Every enemy
// telegraphs its next move (LUNGE down a straight line, BITE, or STALK
// closer). The player answers with position, terrain, gear or a paid retreat,
// and each answer ends the same fight a different way.

const BLOCKING = new Set(['#', 'T', '^', ':']);

export function adjacent(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
}

export function alignedWith(enemy, player) {
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  if (dx === 0 && Math.abs(dy) <= 3) return { x: 0, y: Math.sign(dy) };
  if (dy === 0 && Math.abs(dx) <= 3) return { x: Math.sign(dx), y: 0 };
  return null;
}

export function describeIntent(enemy) {
  if (enemy.snared > 0) return `${enemy.name} is SNARED — it loses this turn.`;
  if (enemy.intent === 'lunge') {
    const dir = enemy.facing.x < 0 ? 'WEST' : enemy.facing.x > 0 ? 'EAST'
      : enemy.facing.y < 0 ? 'NORTH' : 'SOUTH';
    return `TELEGRAPH: ${enemy.name} will LUNGE ${dir} for ${enemy.lunge} — step off its line and it whiffs, EXPOSED.`;
  }
  if (enemy.intent === 'bite') {
    return `TELEGRAPH: ${enemy.name} will BITE for ${enemy.bite} if you stay beside it.`;
  }
  return `${enemy.name} stalks closer, watching for a straight line to lunge down.`;
}

function tileAt(region, x, y) {
  if (y < 0 || y >= region.grid.length || x < 0 || x >= region.grid[0].length) return '#';
  return region.grid[y][x];
}

function shoveOutcome(state, enemy) {
  const p = state.player;
  const dx = Math.sign(enemy.x - p.x);
  const dy = Math.sign(enemy.y - p.y);
  const tx = enemy.x + dx;
  const ty = enemy.y + dy;
  const tile = tileAt(state.region, tx, ty);
  if (tile === ':') return { tx, ty, tile, text: 'SHOVE it off the CLIFF EDGE (:) — it falls' };
  if (tile === 'o') return { tx, ty, tile, text: 'SHOVE it into the OIL SLICK (o) — it ignites' };
  if (BLOCKING.has(tile)) return { tx, ty, tile, text: 'SHOVE it into the rock — 3 slam damage' };
  return { tx, ty, tile, text: 'SHOVE it back a step — 1 damage, breaks its line' };
}

function gearChoice(state, enemy) {
  const p = state.player;
  if (enemy.kind === 'wraith' && p.gear.salt) {
    return { key: '4', id: 'salt', text: 'SALT pouch — sear the wraith for 8 (gear)' };
  }
  if (p.gear.oil && p.oilCharges > 0) {
    return { key: '4', id: 'oil', text: `OIL FLASK (${p.oilCharges} left) — burn it for 7 (gear)` };
  }
  if (p.gear.rope) {
    return { key: '4', id: 'snare', text: 'ROPE snare — it loses its next turn (gear)' };
  }
  return { key: '4', id: 'none', text: 'GEAR — none carried that helps here (find oil/rope/salt)' };
}

/** The five answers an ordinary encounter offers, with honest predictions. */
export function encounterChoices(state, enemy) {
  const p = state.player;
  const strike = (enemy.exposed ? 8 : 4) + p.focus;
  return [
    { key: '1', id: 'strike', text: `STRIKE — ${strike} damage${enemy.exposed ? ' (EXPOSED ×2)' : ''}${p.focus ? ` (+${p.focus} focus)` : ''}, it answers back` },
    { key: '2', id: 'shove', ...shoveOutcome(state, enemy) },
    { key: '3', id: 'brace', text: 'BRACE at the choke — halve the hit, +2 Focus' },
    gearChoice(state, enemy),
    { key: '5', id: 'flee', text: `FLEE — pay 1 ration (${p.rations} carried), it keeps the ground` },
  ];
}

function hurtEnemy(state, enemy, dmg, how) {
  enemy.hp -= dmg;
  state.say(`${how} — ${enemy.name} takes ${dmg} (HP ${Math.max(0, enemy.hp)}/${enemy.maxHp}).`);
  if (enemy.kind === 'beast' && enemy.hp <= 6 && enemy.alive) {
    enemy.alive = false;
    enemy.fled = true;
    state.say('The Hollow Beast breaks and flees over the summit! The pass is free.');
    state.questSettled();
    return;
  }
  if (enemy.hp <= 0 && enemy.alive) {
    enemy.alive = false;
    state.kills += 1;
    state.say(`${enemy.name} is down. The path is yours — for now.`);
  }
}

/** Resolve one numbered choice. Returns true if it consumed the turn. */
export function resolveChoice(state, enemy, choiceId) {
  const p = state.player;
  if (choiceId === 'strike') {
    const dmg = (enemy.exposed ? 8 : 4) + p.focus;
    p.focus = 0;
    enemy.exposed = false;
    hurtEnemy(state, enemy, dmg, 'You strike');
    return true;
  }
  if (choiceId === 'shove') {
    const out = shoveOutcome(state, enemy);
    enemy.exposed = false;
    if (out.tile === ':') {
      if (enemy.kind === 'beast') hurtEnemy(state, enemy, 10, 'You shove the Beast at the cliff edge; it claws back, bleeding');
      else { enemy.x = out.tx; enemy.y = out.ty; hurtEnemy(state, enemy, 99, 'You shove it off the cliff edge — it falls screaming'); }
    } else if (out.tile === 'o') {
      enemy.x = out.tx; enemy.y = out.ty;
      state.region.grid[out.ty][out.tx] = '.';
      hurtEnemy(state, enemy, 6, 'You shove it into the oil slick and spark it — WHOOMPH');
    } else if (BLOCKING.has(out.tile)) {
      hurtEnemy(state, enemy, 3, 'You slam it into the rock');
    } else {
      enemy.x = out.tx; enemy.y = out.ty;
      hurtEnemy(state, enemy, 1, 'You shove it back, breaking its line');
    }
    return true;
  }
  if (choiceId === 'brace') {
    p.bracing = true;
    p.focus = Math.min(4, p.focus + 2);
    state.say(`You brace behind the choke rocks. Focus +2 (now ${p.focus}); the telegraphed hit will be halved.`);
    return true;
  }
  if (choiceId === 'salt') {
    hurtEnemy(state, enemy, 8, 'You fling salt — the wraith shrieks and unravels');
    return true;
  }
  if (choiceId === 'oil') {
    p.oilCharges -= 1;
    hurtEnemy(state, enemy, 7, `You smash the oil flask and light it (${p.oilCharges} left)`);
    return true;
  }
  if (choiceId === 'snare') {
    enemy.snared = 1;
    state.say('Your rope snare snaps shut — it loses its next turn.');
    return true;
  }
  if (choiceId === 'none') {
    state.say('No gear helps here. Find oil, rope or salt in the pass — gear is decisions.');
    return false;
  }
  if (choiceId === 'flee') {
    if (p.rations <= 0) { state.say('No ration to pay the retreat with — fleeing is not free.'); return false; }
    p.rations -= 1;
    const dx = Math.sign(p.x - enemy.x);
    const dy = Math.sign(p.y - enemy.y);
    const tx = p.x + dx;
    const ty = p.y + dy;
    if (!BLOCKING.has(tileAt(state.region, tx, ty))) { p.x = tx; p.y = ty; }
    enemy.intent = 'stalk';
    state.say(`You drop a ration (${p.rations} left) and slip back. It keeps the ground; you keep your skin.`);
    return true;
  }
  return false;
}

function stepToward(state, enemy) {
  const p = state.player;
  const options = [
    { x: enemy.x + Math.sign(p.x - enemy.x), y: enemy.y },
    { x: enemy.x, y: enemy.y + Math.sign(p.y - enemy.y) },
  ];
  for (const t of options) {
    const tile = tileAt(state.region, t.x, t.y);
    if (BLOCKING.has(tile) || tile === '~' || tile === '=') continue;
    if (t.x === p.x && t.y === p.y) continue;
    enemy.x = t.x; enemy.y = t.y;
    return;
  }
}

function planIntent(enemy, player) {
  const line = alignedWith(enemy, player);
  if (line && !adjacent(enemy, player)) { enemy.intent = 'lunge'; enemy.facing = line; }
  else if (adjacent(enemy, player)) enemy.intent = 'bite';
  else enemy.intent = 'stalk';
}

/** One enemy acts on its telegraph, then plans the next one. */
export function enemyTurn(state, enemy) {
  const p = state.player;
  if (!enemy.alive) return;
  if (enemy.snared > 0) {
    enemy.snared -= 1;
    state.say(`${enemy.name} thrashes in the snare and loses its turn.`);
    planIntent(enemy, p);
    return;
  }
  if (enemy.intent === 'lunge') {
    const line = alignedWith(enemy, p);
    const stillInLine = line && line.x === enemy.facing.x && line.y === enemy.facing.y;
    if (stillInLine) {
      const dmg = p.bracing ? Math.ceil(enemy.lunge / 2) : enemy.lunge;
      p.hp -= dmg;
      enemy.x = p.x - enemy.facing.x;
      enemy.y = p.y - enemy.facing.y;
      state.say(`The ${enemy.name} LUNGES down its line — ${dmg} damage${p.bracing ? ' (braced, halved)' : ''}! HP ${Math.max(0, p.hp)}/${p.maxHp}.`);
    } else {
      enemy.x += enemy.facing.x * 2;
      enemy.y += enemy.facing.y * 2;
      enemy.exposed = true;
      state.say(`The ${enemy.name} lunges at empty stone — WHIFF! It is EXPOSED: your next strike deals double.`);
    }
  } else if (enemy.intent === 'bite' && adjacent(enemy, p)) {
    const dmg = p.bracing ? Math.ceil(enemy.bite / 2) : enemy.bite;
    p.hp -= dmg;
    state.say(`The ${enemy.name} bites for ${dmg}${p.bracing ? ' (braced, halved)' : ''}. HP ${Math.max(0, p.hp)}/${p.maxHp}.`);
  } else {
    stepToward(state, enemy);
  }
  p.bracing = false;
  planIntent(enemy, p);
}
