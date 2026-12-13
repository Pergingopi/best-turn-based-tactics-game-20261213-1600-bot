// CINDER BANNER — game state, input, turn flow and animation. The rules maths lives in
// rules.js, enemy decisions in ai.js and every pixel in board.js; this file wires them
// together: select a hero, walk the blue overlay, strike inside the red one, read the
// forecast before committing, then hand the phase to the ash warband.

import { BOARD_H, BOARD_W, CLASSES, HEROES, MAPS } from './data.js';
import {
  attackTiles, canHitFrom, key, levelUpGrowth, manhattan, movementRange,
  pathTo, terrainAt, unitAt, xpForLevel,
} from './rules.js';
import { forecast, rollStrike } from './forecast.js';
import { planEnemyTurn } from './ai.js';
import { BOARD_X, BOARD_Y, BUTTONS, TILE, draw, tileCenter } from './board.js';
import { isMuted, setMuted, sfx, unlockAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

// ------------------------------------------------------------------ state

const state = {
  screen: 'title',
  mapIndex: 0,
  map: MAPS[0],
  units: [],
  phase: 'player',
  turn: 1,
  gold: 0,
  log: [],
  selectedId: null,
  inspectId: null,
  mode: 'idle', // idle | move (choosing destination) | act (moved, choose strike) | ability
  hover: null,
  cursor: { x: 1, y: 4 },
  floaters: [],
  particles: [],
  shake: 0,
  busy: false,
  endText: '',
  hint: 'Select a hero.',
  activeId: null,
};

let heroProgress = {}; // id -> {level, xp, hp, atk, def, spd} bonuses, kept between maps
let progressAtMapStart = {};
let moveCache = null; // movementRange result for the selected hero
let undoInfo = null; // {unitId, x, y} before the current move, until the hero acts
const renderPos = new Map(); // unitId -> {px, py} animated position
const tweens = [];

const unitById = (id) => state.units.find((u) => u.id === id) ?? null;
const selected = () => unitById(state.selectedId);
const living = (side) => state.units.filter((u) => u.hp > 0 && u.side === side);

function log(line) {
  state.log.push(line);
  if (state.log.length > 40) state.log.shift();
}

function makeUnit(id, name, cls, side, x, y, level, bonus = {}) {
  const base = CLASSES[cls];
  const maxHp = base.hp + (bonus.hp ?? 0);
  return {
    id, name, cls, side, x, y, level,
    maxHp, hp: maxHp,
    atk: base.atk + (bonus.atk ?? 0),
    def: base.def + (bonus.def ?? 0),
    spd: base.spd + (bonus.spd ?? 0),
    xp: bonus.xp ?? 0,
    acted: false, cooldown: 0, status: {}, flash: 0, movedTiles: 0, leveled: false,
  };
}

function loadMap(index) {
  state.mapIndex = index;
  state.map = MAPS[index];
  state.phase = 'player';
  state.turn = 1;
  state.selectedId = null;
  state.inspectId = null;
  state.mode = 'idle';
  state.busy = false;
  state.floaters = [];
  state.particles = [];
  state.log = [];
  undoInfo = null;
  moveCache = null;
  progressAtMapStart = JSON.parse(JSON.stringify(heroProgress));
  state.units = HEROES.map((hero, i) => {
    const [x, y] = state.map.heroes[i];
    const prog = heroProgress[hero.id] ?? { level: 1, xp: 0 };
    return makeUnit(hero.id, hero.name, hero.cls, 'player', x, y, prog.level, prog);
  });
  state.map.foes.forEach((foe, i) => {
    const [x, y] = foe.at;
    // Later maps field tougher foes: a little more HP and bite each step.
    const bonus = { hp: index * 3, atk: index };
    state.units.push(makeUnit(`foe${i}`, foe.name, foe.cls, 'enemy', x, y, index + 1, bonus));
  });
  renderPos.clear();
  for (const u of state.units) renderPos.set(u.id, tileCenter(u.x, u.y));
  log(state.map.intro);
  log(`Objective: ${state.map.objective}.`);
  state.hint = 'Select a hero (click, Tab, or arrows + Enter).';
  state.screen = 'play';
}

// ------------------------------------------------------------------ effects

function floater(unit, textValue, color = '#ffe9a8', size = 24) {
  const pos = renderPos.get(unit.id) ?? tileCenter(unit.x, unit.y);
  state.floaters.push({ text: textValue, px: pos.px, py: pos.py - 58, life: 70, color, size });
}

function burst(unit, color, count = 16, speed = 2.6) {
  const pos = renderPos.get(unit.id) ?? tileCenter(unit.x, unit.y);
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    state.particles.push({
      px: pos.px, py: pos.py - 14,
      vx: Math.cos(angle) * speed * (0.4 + Math.random()),
      vy: Math.sin(angle) * speed * 0.7 - 1.2,
      r: 2 + Math.random() * 3.4, life: 34 + Math.random() * 22, maxLife: 56, color,
    });
  }
}

function tweenUnit(unit, toPx, toPy, dur, onDone) {
  const from = { ...(renderPos.get(unit.id) ?? tileCenter(unit.x, unit.y)) };
  tweens.push({ unitId: unit.id, from, to: { px: toPx, py: toPy }, t: 0, dur, onDone });
}

// Walk a unit along a tile path, one glide per tile, then call back.
function walkPath(unit, path, onDone) {
  const steps = path.slice(1);
  if (!steps.length) { onDone?.(); return; }
  sfx.move();
  const step = (i) => {
    if (i >= steps.length) { onDone?.(); return; }
    const c = tileCenter(steps[i].x, steps[i].y);
    tweenUnit(unit, c.px, c.py, 95, () => step(i + 1));
  };
  step(0);
}

// A short lunge toward the target and back, for strikes.
function lunge(unit, target, onDone) {
  const home = tileCenter(unit.x, unit.y);
  const there = tileCenter(target.x, target.y);
  const midX = home.px + (there.px - home.px) * 0.38;
  const midY = home.py + (there.py - home.py) * 0.38;
  tweenUnit(unit, midX, midY, 110, () => tweenUnit(unit, home.px, home.py, 140, onDone));
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ------------------------------------------------------------------ combat

function gainXp(unit, amount) {
  if (unit.side !== 'player' || unit.hp <= 0) return;
  unit.xp += amount;
  while (unit.xp >= xpForLevel(unit.level)) {
    unit.xp -= xpForLevel(unit.level);
    unit.level += 1;
    unit.leveled = true;
    const g = levelUpGrowth(unit.cls);
    unit.maxHp += g.hp;
    unit.hp = Math.min(unit.maxHp, unit.hp + g.hp + 4);
    unit.atk += g.atk;
    unit.def += g.def;
    unit.spd += g.spd;
    floater(unit, `LEVEL ${unit.level}!`, '#9ed36a', 26);
    burst(unit, '#9ed36a', 22, 3);
    sfx.levelup();
    log(`${unit.name} reaches level ${unit.level}! (+${g.hp} HP, +${g.atk} ATK)`);
  }
}

function applyDamage(target, damage, source) {
  target.hp -= damage;
  target.flash = 6;
  if (target.hp <= 0) {
    target.hp = 0;
    burst(target, target.side === 'enemy' ? '#ff9a5c' : '#c9d6e8', 30, 3.6);
    floater(target, 'FALLEN', '#ff8a75', 25);
    sfx.death();
    log(`${target.name} falls!`);
    if (target.side === 'enemy') {
      const bounty = CLASSES[target.cls].boss ? 150 : 25;
      state.gold += bounty;
      log(`+${bounty} gold bounty.`);
    }
    if (source) gainXp(source, target.side === 'enemy' ? 34 : 0);
  }
}

// One strike (attacker -> defender) with animation, sound, status and counterattack.
// `opts`: {power, status, label, noCounter}. Resolves when the exchange is done.
async function strike(attacker, defender, opts = {}) {
  const fc = forecast(state.map, attacker, defender, opts.power ?? null);
  state.activeId = attacker.id;
  if (CLASSES[attacker.cls].range[1] >= 2 && manhattan(attacker, defender) > 1) sfx.arrow();
  else sfx.swing();
  await new Promise((resolve) => lunge(attacker, defender, resolve));
  const result = rollStrike(fc, Math.random);
  if (!result.hit) {
    floater(defender, 'MISS', '#c9d6e8', 23);
    sfx.miss();
    log(`${attacker.name} misses ${defender.name} (${fc.hit}% to hit).`);
  } else {
    if (result.crit) { sfx.crit(); state.shake = 7; } else sfx.hit();
    floater(defender, `${result.crit ? 'CRIT ' : ''}-${result.damage}`,
      result.crit ? '#ffd24d' : '#ffffff', result.crit ? 30 : 25);
    burst(defender, result.crit ? '#ffd24d' : '#ff9a5c', result.crit ? 24 : 14);
    log(`${attacker.name}${opts.label ? ` ${opts.label}` : ''} hits ${defender.name} for ${result.damage}${result.crit ? ' (crit!)' : ''}.`);
    applyDamage(defender, result.damage, attacker);
    gainXp(attacker, 10);
    if (opts.status && defender.hp > 0) {
      defender.status[opts.status] = opts.status === 'stun' ? 1 : 2;
      floater(defender, opts.status.toUpperCase(), opts.status === 'stun' ? '#f7d154' : '#ff9a5c', 21);
      if (opts.status === 'stun') sfx.stun();
      log(`${defender.name} is ${opts.status === 'stun' ? 'stunned' : opts.status === 'poison' ? 'poisoned' : 'burning'}!`);
    }
  }
  await wait(300);
  // Counterattack if the defender lived and can reach back.
  if (!opts.noCounter && defender.hp > 0 && attacker.hp > 0 &&
      canHitFrom(state.map, defender, defender, attacker)) {
    log(`${defender.name} counters!`);
    await strike(defender, attacker, { noCounter: true });
  }
  state.activeId = null;
}

async function splashAttack(caster, tile, ability) {
  state.activeId = caster.id;
  sfx.fireball();
  state.shake = 6;
  const victims = state.units.filter((u) => u.hp > 0 && u.side !== caster.side &&
    Math.abs(u.x - tile.x) <= 1 && Math.abs(u.y - tile.y) <= 1);
  for (const v of victims) {
    burst(v, '#ff7b3c', 20, 3.2);
    const damage = Math.max(1, ability.power - v.def - terrainAt(state.map, v.x, v.y).def);
    floater(v, `-${damage}`, '#ffb59d', 25);
    log(`${caster.name}'s ${ability.name} scorches ${v.name} for ${damage}.`);
    applyDamage(v, damage, caster);
    if (v.hp > 0 && ability.status) v.status[ability.status] = ability.status === 'stun' ? 1 : 2;
    if (caster.cls === 'mage' && v.hp > 0) v.status.burn = 2;
  }
  if (!victims.length) log(`${caster.name}'s ${ability.name} finds no target.`);
  gainXp(caster, 12);
  await wait(420);
  state.activeId = null;
}

async function healAlly(caster, target, amount, splashAmount = 0) {
  state.activeId = caster.id;
  sfx.heal();
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  floater(target, `+${healed}`, '#9ed36a', 25);
  burst(target, '#b8f0a0', 16, 2);
  log(`${caster.name} mends ${target.name} for ${healed} HP.`);
  if (splashAmount) {
    for (const ally of state.units) {
      if (ally.hp <= 0 || ally.side !== caster.side || ally === target) continue;
      if (manhattan(ally, target) !== 1) continue;
      const h = Math.min(splashAmount, ally.maxHp - ally.hp);
      if (h > 0) {
        ally.hp += h;
        floater(ally, `+${h}`, '#9ed36a', 20);
        log(`  ${ally.name} recovers ${h} HP.`);
      }
    }
  }
  gainXp(caster, 12);
  await wait(380);
  state.activeId = null;
}

// ------------------------------------------------------------------ turn flow

function checkEnd() {
  if (state.screen !== 'play') return true;
  if (!living('enemy').length) {
    state.gold += state.map.reward;
    // Persist hero growth for the next map.
    for (const hero of living('player').concat(state.units.filter((u) => u.side === 'player' && u.hp <= 0))) {
      const base = CLASSES[hero.cls];
      heroProgress[hero.id] = {
        level: hero.level, xp: hero.xp,
        hp: hero.maxHp - base.hp, atk: hero.atk - base.atk,
        def: hero.def - base.def, spd: hero.spd - base.spd,
      };
    }
    const last = state.mapIndex >= MAPS.length - 1;
    state.screen = last ? 'campaign' : 'victory';
    state.endText = last
      ? 'Warlord Vex is broken. The cinder banner flies over a free ford.'
      : `${state.map.name} cleared! +${state.map.reward} gold. The warband retreats deeper into the ash.`;
    sfx.victory();
    return true;
  }
  if (!living('player').length) {
    state.screen = 'defeat';
    state.endText = 'The banner falls in the ash... but embers can be rekindled.';
    sfx.defeat();
    return true;
  }
  return false;
}

function finishHeroAction(unit) {
  unit.acted = true;
  state.selectedId = null;
  state.mode = 'idle';
  moveCache = null;
  undoInfo = null;
  if (checkEnd()) return;
  const next = living('player').find((u) => !u.acted && !(u.status.stun > 0));
  if (next) {
    selectHero(next);
    state.hint = `${next.name}'s move. Blue = move, red = weapon range.`;
  } else {
    state.hint = 'All heroes have acted — End Turn (E).';
  }
}

// Start-of-phase upkeep for one side: status ticks, ruin healing, cooldowns, acted reset.
async function phaseUpkeep(side) {
  for (const unit of living(side)) {
    unit.acted = false;
    unit.movedTiles = 0;
    if (unit.cooldown > 0) unit.cooldown -= 1;
    const terrain = terrainAt(state.map, unit.x, unit.y);
    if (terrain.heal && unit.hp < unit.maxHp) {
      const h = Math.min(terrain.heal, unit.maxHp - unit.hp);
      unit.hp += h;
      floater(unit, `+${h}`, '#9ed36a', 19);
      log(`${unit.name} rests in the ruin (+${h} HP).`);
    }
    for (const status of ['poison', 'burn']) {
      if (unit.status[status] > 0) {
        unit.status[status] -= 1;
        floater(unit, '-3', status === 'poison' ? '#9ed36a' : '#ff9a5c', 20);
        log(`${unit.name} suffers 3 ${status} damage.`);
        applyDamage(unit, 3, null);
        await wait(240);
      }
    }
  }
  checkEnd();
}

async function runEnemyPhase() {
  state.phase = 'enemy';
  state.selectedId = null;
  state.mode = 'idle';
  state.busy = true;
  state.hint = 'Enemy phase — the ash warband moves...';
  sfx.turn();
  await wait(450);
  await phaseUpkeep('enemy');
  for (const foe of living('enemy')) {
    if (state.screen !== 'play') break;
    if (foe.hp <= 0) continue;
    if (foe.status.stun > 0) {
      foe.status.stun = 0;
      floater(foe, 'STUNNED', '#f7d154', 20);
      log(`${foe.name} is stunned and skips its turn.`);
      await wait(420);
      continue;
    }
    state.activeId = foe.id;
    const plan = planEnemyTurn(state.map, state.units, foe);
    const range = movementRange(state.map, state.units, foe);
    const path = pathTo(range, plan.moveTo.x, plan.moveTo.y);
    foe.movedTiles = Math.max(0, path.length - 1);
    foe.x = plan.moveTo.x;
    foe.y = plan.moveTo.y;
    await new Promise((resolve) => walkPath(foe, path, resolve));
    const target = plan.action.targetId ? unitById(plan.action.targetId) : null;
    if (plan.action.type === 'attack' && target && target.hp > 0) {
      await strike(foe, target);
    } else if (plan.action.type === 'ability' && target) {
      await useAbility(foe, plan.action.tile, target);
    } else {
      log(`${foe.name} advances.`);
      await wait(220);
    }
    foe.acted = true;
    state.activeId = null;
    if (checkEnd()) break;
  }
  state.busy = false;
  if (state.screen !== 'play') return;
  state.phase = 'player';
  state.turn += 1;
  sfx.turn();
  await phaseUpkeep('player');
  if (state.screen !== 'play') return;
  // Stunned heroes lose this phase.
  for (const hero of living('player')) {
    if (hero.status.stun > 0) {
      hero.status.stun = 0;
      hero.acted = true;
      floater(hero, 'STUNNED', '#f7d154', 20);
      log(`${hero.name} is stunned and cannot act.`);
    }
  }
  const first = living('player').find((u) => !u.acted);
  if (first) selectHero(first);
  state.hint = `Turn ${state.turn} — your move, commander.`;
}

async function useAbility(unit, tile, target) {
  const ability = CLASSES[unit.cls].ability;
  unit.cooldown = ability.cooldown + 1; // ticks down at the owner's next phase starts
  if (ability.kind === 'splash') {
    await splashAttack(unit, tile, ability);
  } else if (ability.kind === 'healSplash') {
    await healAlly(unit, target, ability.power, Math.floor(ability.power / 2));
  } else {
    let power = ability.power;
    if (ability.charge) power += Math.min(8, unit.movedTiles * 2);
    await strike(unit, target, { power, status: ability.status, label: `uses ${ability.name} on` });
  }
}

// ------------------------------------------------------------------ selection & overlays

function selectHero(unit) {
  state.selectedId = unit.id;
  state.inspectId = null;
  state.mode = 'move';
  state.cursor = { x: unit.x, y: unit.y };
  moveCache = movementRange(state.map, state.units, unit);
  undoInfo = null;
  sfx.select();
}

function abilityTilesFor(unit) {
  const ability = CLASSES[unit.cls].ability;
  const tiles = [];
  if (ability.kind === 'adjacent') {
    for (const foe of living('enemy')) if (manhattan(unit, foe) === 1) tiles.push({ x: foe.x, y: foe.y });
  } else if (ability.kind === 'healSplash') {
    for (const ally of living(unit.side)) {
      const d = manhattan(unit, ally);
      if (d >= ability.range[0] && d <= ability.range[1]) tiles.push({ x: ally.x, y: ally.y });
    }
  } else {
    for (let y = 0; y < BOARD_H; y++) {
      for (let x = 0; x < BOARD_W; x++) {
        const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
        if (d >= ability.range[0] && d <= ability.range[1]) tiles.push({ x, y });
      }
    }
  }
  return tiles;
}

function computeView(time) {
  const unit = selected();
  const hoverUnit = state.hover ? unitAt(state.units, state.hover.x, state.hover.y) : null;
  const view = {
    time,
    renderPos,
    muted: isMuted(),
    activeId: state.activeId,
    hoverTile: state.hover,
    cursor: state.screen === 'play' ? state.cursor : null,
    moveTiles: [],
    attackTiles: [],
    abilityTiles: [],
    pathPreview: [],
    forecast: null,
    panelUnit: unit ?? hoverUnit ?? unitById(state.inspectId),
    hint: state.hint,
    abilityLabel: unit ? `★ ${CLASSES[unit.cls].ability.name}` : 'Ability',
    buttonEnabled: {
      ability: !!unit && !state.busy && unit.cooldown <= 0 && state.phase === 'player',
      wait: !!unit && !state.busy,
      undo: !!unit && !state.busy && !!undoInfo && state.mode !== 'move',
      end: state.phase === 'player' && !state.busy && state.screen === 'play',
    },
  };
  if (unit && state.phase === 'player' && state.screen === 'play') {
    if (state.mode === 'move' && moveCache) {
      view.moveTiles = [...moveCache.stoppable.values()].filter((t) => !(t.x === unit.x && t.y === unit.y));
      view.attackTiles = attackTiles(state.map, unit);
      if (state.hover && moveCache.stoppable.has(key(state.hover.x, state.hover.y))) {
        view.pathPreview = pathTo(moveCache, state.hover.x, state.hover.y).slice(1);
      }
    } else if (state.mode === 'act') {
      view.attackTiles = attackTiles(state.map, unit);
    } else if (state.mode === 'ability') {
      view.abilityTiles = abilityTilesFor(unit);
    }
    // Damage forecast while hovering a foe we could strike (now, or with the ability).
    if (hoverUnit && hoverUnit.side === 'enemy' && state.mode !== 'move') {
      const ability = CLASSES[unit.cls].ability;
      if (state.mode === 'ability' && (ability.kind === 'adjacent' || ability.kind === 'ranged')) {
        const d = manhattan(unit, hoverUnit);
        const inRange = ability.kind === 'adjacent' ? d === 1 : d >= ability.range[0] && d <= ability.range[1];
        if (inRange) {
          let power = ability.power;
          if (ability.charge) power += Math.min(8, unit.movedTiles * 2);
          view.forecast = { attacker: unit, defender: hoverUnit, fc: forecast(state.map, unit, hoverUnit, power) };
        }
      } else if (state.mode === 'act' && canHitFrom(state.map, unit, unit, hoverUnit)) {
        view.forecast = { attacker: unit, defender: hoverUnit, fc: forecast(state.map, unit, hoverUnit) };
      }
    } else if (hoverUnit && hoverUnit.side === 'enemy' && state.mode === 'move' &&
        canHitFrom(state.map, unit, unit, hoverUnit)) {
      view.forecast = { attacker: unit, defender: hoverUnit, fc: forecast(state.map, unit, hoverUnit) };
    }
  }
  return view;
}

// ------------------------------------------------------------------ input actions

async function heroMoveTo(unit, x, y) {
  const path = pathTo(moveCache, x, y);
  undoInfo = { unitId: unit.id, x: unit.x, y: unit.y };
  unit.movedTiles = Math.max(0, path.length - 1);
  unit.x = x;
  unit.y = y;
  state.busy = true;
  await new Promise((resolve) => walkPath(unit, path, resolve));
  state.busy = false;
  state.mode = 'act';
  state.hint = `${unit.name}: click a foe in red range, use ★ ability, or Wait. Undo takes the move back.`;
}

async function heroAct(action) {
  const unit = selected();
  if (!unit || state.busy) return;
  state.busy = true;
  await action(unit);
  state.busy = false;
  finishHeroAction(unit);
}

function clickTile(x, y) {
  if (state.screen !== 'play' || state.busy || state.phase !== 'player') return;
  state.cursor = { x, y };
  const clicked = unitAt(state.units, x, y);
  const unit = selected();

  if (state.mode === 'ability' && unit) {
    const ability = CLASSES[unit.cls].ability;
    const valid = abilityTilesFor(unit).some((t) => t.x === x && t.y === y);
    if (!valid) { state.mode = undoInfo ? 'act' : 'move'; state.hint = 'Ability cancelled.'; return; }
    if (ability.kind === 'healSplash') {
      if (clicked && clicked.side === 'player') heroAct((u) => useAbility(u, { x, y }, clicked));
      return;
    }
    if (ability.kind === 'splash') { heroAct((u) => useAbility(u, { x, y }, clicked)); return; }
    if (clicked && clicked.side === 'enemy') heroAct((u) => useAbility(u, { x, y }, clicked));
    return;
  }

  if (!unit) {
    if (clicked?.side === 'player' && !clicked.acted) selectHero(clicked);
    else if (clicked) { state.inspectId = clicked.id; state.hint = `${clicked.name} — ${CLASSES[clicked.cls].blurb}`; }
    return;
  }

  if (state.mode === 'move') {
    if (clicked === unit) { // stay put and act from here
      undoInfo = { unitId: unit.id, x: unit.x, y: unit.y };
      unit.movedTiles = 0;
      state.mode = 'act';
      state.hint = `${unit.name} holds position. Strike, use ability, or Wait.`;
      return;
    }
    if (clicked?.side === 'player' && !clicked.acted) { selectHero(clicked); return; }
    if (clicked?.side === 'enemy' && canHitFrom(state.map, unit, unit, clicked)) {
      // Attacking without moving first is allowed.
      undoInfo = { unitId: unit.id, x: unit.x, y: unit.y };
      state.mode = 'act';
      heroAct((u) => strike(u, clicked));
      return;
    }
    if (moveCache?.stoppable.has(key(x, y))) { heroMoveTo(unit, x, y); return; }
    if (clicked) state.inspectId = clicked.id;
    return;
  }

  if (state.mode === 'act') {
    if (clicked?.side === 'enemy' && canHitFrom(state.map, unit, unit, clicked)) {
      heroAct((u) => strike(u, clicked));
      return;
    }
    // The cleric's basic action on an ally is a heal.
    if (unit.cls === 'cleric' && clicked?.side === 'player' && clicked !== unit &&
        manhattan(unit, clicked) <= 2) {
      heroAct((u) => healAlly(u, clicked, 9));
      return;
    }
    if (clicked === unit) { heroAct(async () => log(`${unit.name} waits.`)); return; }
    state.hint = 'That target is out of weapon range. Wait, use ability, or Undo.';
  }
}

function pressButton(id) {
  if (state.screen !== 'play' || state.busy) return;
  const unit = selected();
  if (id === 'end' && state.phase === 'player') { runEnemyPhase(); return; }
  if (!unit) return;
  if (id === 'ability') {
    if (unit.cooldown > 0) { state.hint = `${CLASSES[unit.cls].ability.name} is on cooldown (${unit.cooldown}).`; return; }
    state.mode = state.mode === 'ability' ? (undoInfo ? 'act' : 'move') : 'ability';
    state.hint = state.mode === 'ability'
      ? `${CLASSES[unit.cls].ability.name}: choose a highlighted target.`
      : 'Ability cancelled.';
    sfx.select();
  } else if (id === 'wait') {
    heroAct(async (u) => log(`${u.name} waits.`));
  } else if (id === 'undo' && undoInfo && state.mode !== 'move') {
    unit.x = undoInfo.x;
    unit.y = undoInfo.y;
    unit.movedTiles = 0;
    renderPos.set(unit.id, tileCenter(unit.x, unit.y));
    undoInfo = null;
    state.mode = 'move';
    moveCache = movementRange(state.map, state.units, unit);
    state.hint = 'Move undone. Choose again.';
    sfx.select();
  }
}

function advanceScreen() {
  if (state.screen === 'title') {
    heroProgress = {};
    state.gold = 0;
    loadMap(0);
  } else if (state.screen === 'victory') {
    loadMap(state.mapIndex + 1);
  } else if (state.screen === 'defeat') {
    heroProgress = JSON.parse(JSON.stringify(progressAtMapStart));
    loadMap(state.mapIndex);
  } else if (state.screen === 'campaign') {
    heroProgress = {};
    state.gold = 0;
    loadMap(0);
  }
}

function tileFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (canvas.width / rect.width);
  const py = (event.clientY - rect.top) * (canvas.height / rect.height);
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  return { px, py, tile: x >= 0 && x < BOARD_W && y >= 0 && y < BOARD_H ? { x, y } : null };
}

canvas.addEventListener('mousemove', (event) => {
  const { tile } = tileFromEvent(event);
  state.hover = tile;
  if (tile) state.cursor = tile;
});
canvas.addEventListener('click', (event) => {
  unlockAudio();
  if (state.screen !== 'play') { advanceScreen(); return; }
  const { px, py, tile } = tileFromEvent(event);
  const button = BUTTONS.find((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);
  if (button) { pressButton(button.id); return; }
  if (tile) clickTile(tile.x, tile.y);
});

window.addEventListener('keydown', (event) => {
  unlockAudio();
  const k = event.key.toLowerCase();
  if (k === 'm') { setMuted(!isMuted()); return; }
  if (state.screen !== 'play') {
    if (k === 'enter' || k === ' ') advanceScreen();
    return;
  }
  const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (dirs[k]) {
    const [dx, dy] = dirs[k];
    state.cursor = {
      x: Math.max(0, Math.min(BOARD_W - 1, state.cursor.x + dx)),
      y: Math.max(0, Math.min(BOARD_H - 1, state.cursor.y + dy)),
    };
    state.hover = state.cursor;
    event.preventDefault();
  } else if (k === 'enter' || k === ' ') {
    clickTile(state.cursor.x, state.cursor.y);
    event.preventDefault();
  } else if (k === 'tab') {
    event.preventDefault();
    const ready = living('player').filter((u) => !u.acted);
    if (ready.length && !state.busy && state.phase === 'player' && state.mode !== 'act') {
      const at = ready.findIndex((u) => u.id === state.selectedId);
      selectHero(ready[(at + 1) % ready.length]);
    }
  } else if (k === 'e') {
    pressButton('end');
  } else if (k === 'escape') {
    if (state.mode === 'ability') pressButton('ability');
    else if (undoInfo && state.mode === 'act') pressButton('undo');
    else { state.selectedId = null; state.mode = 'idle'; state.hint = 'Select a hero.'; }
  }
});

// ------------------------------------------------------------------ screenshot staging
// Deterministic mid-battle states for the dossier screenshots. Every position, HP value
// and overlay here is a state real play can reach; ?shot= only arranges the board.

function stageShot(kind) {
  heroProgress = {
    bram: { level: 2, xp: 20, hp: 4, atk: 1, def: 1, spd: 0 },
    sella: { level: 2, xp: 35, hp: 2, atk: 1, def: 0, spd: 1 },
    wren: { level: 2, xp: 10, hp: 2, atk: 1, def: 0, spd: 1 },
    odric: { level: 2, xp: 44, hp: 2, atk: 2, def: 0, spd: 0 },
    mira: { level: 2, xp: 28, hp: 3, atk: 1, def: 1, spd: 0 },
  };
  state.gold = 265;
  const place = (id, x, y, hp) => {
    const u = unitById(id);
    u.x = x; u.y = y;
    if (hp !== undefined) u.hp = hp;
    renderPos.set(id, tileCenter(x, y));
    return u;
  };
  if (kind === 'cover') {
    loadMap(1);
    state.turn = 3;
    place('bram', 5, 4, 27); place('sella', 4, 6, 19); place('wren', 4, 2, 20);
    place('odric', 3, 4, 16); place('mira', 4, 3, 21);
    place('foe0', 7, 4, 18); place('foe1', 6, 2, 12); place('foe2', 7, 6, 21);
    place('foe3', 9, 3, 15); place('foe4', 9, 5, 22); place('foe5', 8, 7, 24);
    place('foe6', 10, 1, 19);
    unitById('foe1').status.poison = 1;
    unitById('bram').status.stun = 0;
    selectHero(unitById('wren')); // archer: blue move overlay + red range, forecast on the skirmisher
    state.hover = { x: 6, y: 2 };
    state.cursor = { x: 6, y: 2 };
    state.hint = 'Wren: blue = move, red = bow range. Forecast shows the forest evade.';
    log('Sella charges Pell for 9 (crit!).');
    log('Mother Ash mends Ghor the Younger for 10 HP.');
    log('Bram holds the ruin (+4 HP).');
    const foe = unitById('foe1');
    state.floaters.push({ text: '-9', px: tileCenter(foe.x, foe.y).px, py: tileCenter(foe.x, foe.y).py - 62, life: 70, color: '#ffd24d', size: 27 });
    burst(unitById('foe0'), '#ff9a5c', 12, 2.2);
  } else if (kind === 'move') {
    loadMap(0);
    state.turn = 2;
    place('bram', 4, 3, 31); place('sella', 3, 5, 24); place('wren', 2, 4, 22);
    place('odric', 3, 3, 20); place('mira', 2, 6, 24);
    place('foe0', 8, 3, 26); place('foe1', 7, 5, 17); place('foe2', 9, 4, 19);
    place('foe3', 10, 6, 30); place('foe4', 8, 1, 21); place('foe5', 11, 2, 19);
    selectHero(unitById('sella')); // lancer mid-decision, path preview across the bridge
    state.hover = { x: 6, y: 4 };
    state.cursor = { x: 6, y: 4 };
    state.hint = 'Sella can reach the bridge — Ember Charge grows with distance moved.';
    log('Wren shoots Nix for 8.');
    log('Odric scorches the ford crossing.');
  } else if (kind === 'attack') {
    loadMap(2);
    state.turn = 4;
    place('bram', 5, 3, 24); place('sella', 4, 5, 15); place('wren', 3, 3, 18);
    place('odric', 4, 6, 12); place('mira', 5, 6, 20);
    place('foe0', 6, 3, 37); place('foe1', 5, 1, 19); place('foe2', 7, 1, 22);
    place('foe3', 4, 1, 14); place('foe4', 8, 1, 18); place('foe5', 3, 4, 9);
    place('foe6', 9, 4, 21); place('foe7', 6, 0, 16);
    unitById('foe0').status.burn = 1;
    selectHero(unitById('bram'));
    state.mode = 'act';
    undoInfo = { unitId: 'bram', x: 4, y: 3 };
    state.hover = { x: 6, y: 3 };
    state.cursor = { x: 6, y: 3 };
    state.hint = 'Bram faces Warlord Vex — check the counter before you swing.';
    log('Odric\'s Fireball scorches the keep guard for 8.');
    log('Vex is burning (-3).');
    const boss = unitById('foe0');
    state.floaters.push({ text: '-8', px: tileCenter(boss.x, boss.y).px, py: tileCenter(boss.x, boss.y).py - 66, life: 70, color: '#ffb59d', size: 27 });
    burst(boss, '#ff7b3c', 14, 2.4);
  } else if (kind === 'victory') {
    loadMap(1);
    state.turn = 6;
    place('bram', 7, 4, 19); place('sella', 8, 5, 14); place('wren', 6, 2, 17);
    place('odric', 6, 4, 11); place('mira', 7, 6, 22);
    for (const foe of living('enemy')) foe.hp = 0;
    unitById('wren').leveled = true;
    unitById('odric').leveled = true;
    state.screen = 'victory';
    state.endText = 'Map 2 — Cinderwood Ambush cleared! +180 gold. The warband retreats deeper into the ash.';
    state.hint = 'Victory.';
    log('Mother Ash falls!');
    log('The Cinderwood is quiet again.');
  }
}

// ------------------------------------------------------------------ main loop

loadMap(0);
state.screen = 'title';
if (shotMode) stageShot(shotMode);

// Exposed for headless smoke tests (AI soak, forecast sanity) — not used by the game.
window.__cinder = { state, planEnemyTurn, movementRange, forecast, loadMap, stageShot };

let last = performance.now();
function frame(now) {
  const dt = Math.min(50, now - last);
  last = now;
  if (!shotMode) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      tw.t += dt;
      const f = Math.min(1, tw.t / tw.dur);
      const ease = 1 - (1 - f) * (1 - f);
      renderPos.set(tw.unitId, {
        px: tw.from.px + (tw.to.px - tw.from.px) * ease,
        py: tw.from.py + (tw.to.py - tw.from.py) * ease,
      });
      if (f >= 1) { tweens.splice(i, 1); tw.onDone?.(); }
    }
    for (const u of state.units) if (u.flash > 0) u.flash -= 1;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 0.03);
    for (const f of state.floaters) { f.py -= dt * 0.045; f.life -= dt * 0.06; }
    state.floaters = state.floaters.filter((f) => f.life > 0);
    for (const p of state.particles) {
      p.px += p.vx; p.py += p.vy; p.vy += 0.06; p.life -= 1;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
  }
  draw(ctx, state, computeView(shotMode ? 1200 : now));
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
