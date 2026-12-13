// CINDER BANNER — pure tactics rules: movement ranges, weapon ranges and progression.
// Damage forecasts and strike resolution live in forecast.js.
// No DOM access here, so the same functions drive the UI, the enemy AI and node-side tests.

import { BOARD_H, BOARD_W, CLASSES, TERRAIN } from './data.js';

export const key = (x, y) => `${x},${y}`;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Deterministic seeded hash for tile decoration: same tile, same look, every run.
export function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export function terrainAt(map, x, y) {
  return TERRAIN[map.rows[y][x]] ?? TERRAIN['.'];
}
export function terrainChar(map, x, y) {
  return map.rows[y][x];
}

export function unitAt(units, x, y) {
  return units.find((u) => u.hp > 0 && u.x === x && u.y === y) ?? null;
}

// Effective weapon range. Archers (and only archers) gain +1 max range standing on a hill,
// which is why the forecast panel calls the hill out by name.
export function effectiveRange(map, unit) {
  const [lo, hi] = CLASSES[unit.cls].range;
  const hillBonus = unit.cls === 'archer' && terrainChar(map, unit.x, unit.y) === 'H' ? 1 : 0;
  return [lo, hi + hillBonus];
}

export function canHitFrom(map, attacker, from, target) {
  const [lo, hi] = effectiveRange(map, { ...attacker, x: from.x, y: from.y });
  const d = manhattan(from, target);
  return d >= lo && d <= hi;
}

// Dijkstra over terrain costs from the unit's tile. Enemy-occupied tiles block movement,
// allied tiles may be passed through but not stopped on. Returns a Map of "x,y" -> {cost, prev}
// so the UI can both paint the blue overlay and animate the walked path.
export function movementRange(map, units, unit) {
  const budget = CLASSES[unit.cls].mov;
  const dist = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, prev: null }]]);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    const known = dist.get(key(cur.x, cur.y));
    if (!known || cur.cost > known.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      const step = terrainAt(map, nx, ny).cost;
      if (!Number.isFinite(step)) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // foes block the path entirely
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (!dist.has(k) || cost < dist.get(k).cost) {
        dist.set(k, { x: nx, y: ny, cost, prev: key(cur.x, cur.y) });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Tiles the unit may actually stop on: reachable and unoccupied (or its own tile).
  const stoppable = new Map();
  for (const [k, node] of dist) {
    const occupant = unitAt(units, node.x, node.y);
    if (!occupant || occupant === unit) stoppable.set(k, node);
  }
  return { dist, stoppable };
}

// Rebuild the walked path (list of tiles) from a movementRange result.
export function pathTo(range, x, y) {
  const path = [];
  let node = range.dist.get(key(x, y));
  while (node) {
    path.unshift({ x: node.x, y: node.y });
    node = node.prev ? range.dist.get(node.prev) : null;
  }
  return path;
}

// Every tile the unit could attack from its current position (the red overlay).
export function attackTiles(map, unit) {
  const [lo, hi] = effectiveRange(map, unit);
  const tiles = [];
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) {
      const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
      if (d >= lo && d <= hi) tiles.push({ x, y });
    }
  }
  return tiles;
}

// Damage forecasts and strike resolution live in forecast.js (hit / damage / crit /
// counterattack with terrain reasons); this file keeps movement, ranges and progression.

// Initiative order for the turn strip: fastest first, heroes win ties.
export function initiativeOrder(units) {
  return units
    .filter((u) => u.hp > 0)
    .slice()
    .sort((a, b) => (b.spd - a.spd) || (a.side === b.side ? a.name.localeCompare(b.name) : a.side === 'player' ? -1 : 1));
}

// Experience needed for the next level, and the stat growth a hero gains on level-up.
export const xpForLevel = (level) => 60 + (level - 1) * 40;
export function levelUpGrowth(cls) {
  const base = { hp: 3, atk: 1, def: 0, spd: 0 };
  if (cls === 'knight') return { hp: 4, atk: 1, def: 1, spd: 0 };
  if (cls === 'lancer' || cls === 'archer') return { hp: 2, atk: 1, def: 0, spd: 1 };
  if (cls === 'mage') return { hp: 2, atk: 2, def: 0, spd: 0 };
  if (cls === 'cleric') return { hp: 3, atk: 1, def: 1, spd: 0 };
  return base;
}
