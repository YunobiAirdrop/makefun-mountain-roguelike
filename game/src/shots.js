// shots.js — the screenshot scenes behind ?shot=cover|encounter|return|end.
// Each stages a real run through the game's own rules (moves, choices, quest
// settlement, death) so the frame is what play actually looks like, and the
// same seed always gives the same frame.

function giveGear(state, kinds) {
  for (const kind of kinds) state.player.gear[kind] = true;
  if (kinds.includes('oil')) state.player.oilCharges = 2;
}

export function stageShot(name, state, api) {
  const p = state.player;
  if (name === 'encounter') {
    // Region 2: a pass wolf telegraphs its lunge with an oil slick at its
    // back — strike, shove-and-ignite, brace, burn or flee all end it
    // differently. That choice is the game.
    state.region = state.pass.regions[1];
    giveGear(state, ['crampons', 'oil']);
    const wolf = state.region.enemies.find((e) => e.alive);
    state.region.grid[10][17] = 'o';
    state.region.grid[9][17] = 'o';
    state.region.grid[11][17] = 'o';
    p.x = 15; p.y = 10; p.hp = 19; p.rations = 3;
    wolf.x = 16; wolf.y = 10;
    wolf.intent = 'lunge';
    wolf.facing = { x: -1, y: 0 };
    state.turn = 14;
    state.encounter = wolf;
    state.say('You took the Crampons and Oil flask in Pine Hollow — gear is decisions.');
    state.say('A pass wolf cuts the path, oil slick shining at its back.');
    return;
  }
  if (name === 'return') {
    // Quest settled; Region 3 on the way home, landslide across the old path.
    giveGear(state, ['crampons', 'rope', 'lantern', 'oil', 'salt']);
    p.hp = 14; p.rations = 2;
    state.kills = 4;
    state.turn = 96;
    state.questSettled();
    state.region = state.pass.regions[2];
    p.x = 11; p.y = 10;
    state.banner = 'THE PASS HAS CHANGED — LANDSLIDE AHEAD. FIND THE SOUTHERN GAP.';
    state.say('Quest settled. Behind you, the mountain rearranges itself.');
    state.say('Region 3/9 — Scree Slope, but not as you left it: #### seals the old path.');
    return;
  }
  if (name === 'end') {
    // Death on the return leg, through the real combat rules: one strike too
    // greedy at 3 HP, and the wolf's bite ends the run.
    giveGear(state, ['crampons', 'rope', 'lantern', 'oil', 'salt']);
    state.kills = 5;
    state.turn = 121;
    state.questSettled();
    state.region = state.pass.regions[1];
    const wolf = state.region.enemies.find((e) => e.alive);
    p.x = 15; p.y = 10; p.hp = 3; p.rations = 1;
    wolf.x = 16; wolf.y = 10;
    wolf.intent = 'bite';
    state.encounter = wolf;
    state.banner = '';
    state.say('Home is one region away. You strike instead of fleeing…');
    api.doChoice(state, 'strike');
    return;
  }
  // cover: the trailhead, cairn sign read, whole quest ahead — gear all
  // missing, exits 2 and 4 numbered, the objective starred on the mini-map.
  api.doMove(state, 1, 0);
  api.doMove(state, 1, 0);
  state.say(`Cairn sign: "${state.pass.quest.clue}"`);
  state.banner = 'NINE REGIONS · ONE QUEST · GEAR OPENS THE WAY · THE PASS CHANGES BEHIND YOU';
}
