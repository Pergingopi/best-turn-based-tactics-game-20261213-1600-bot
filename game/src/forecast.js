// CINDER BANNER — combat forecast: the numbers the panel shows before a strike is
// committed, and the dice roll that resolves it. Split out of rules.js so the forecast
// maths (hit / damage / crit / counterattack, with every terrain modifier spelled out
// as a human-readable reason) lives in one cohesive place shared by the UI forecast
// panel, the enemy AI's strike scoring and node-side tests. Pure functions, no DOM.

import { CLASSES } from './data.js';
import { canHitFrom, clamp, terrainAt, terrainChar } from './rules.js';

// The damage forecast the panel shows before the player commits: hit chance with every
// modifier spelled out, expected damage, crit chance, and the counterattack if the
// defender survives and can reach back. `power` overrides ATK for abilities.
export function forecast(map, attacker, defender, power = null) {
  const aCls = CLASSES[attacker.cls];
  const dCls = CLASSES[defender.cls];
  const dTerrain = terrainAt(map, defender.x, defender.y);
  const aTerrain = terrainAt(map, attacker.x, attacker.y);
  const reasons = [];
  let hit = aCls.hit;
  if (dTerrain.evade) {
    hit -= dTerrain.evade;
    reasons.push(`${dTerrain.name} +${dTerrain.evade} evade`);
  }
  if (terrainChar(map, attacker.x, attacker.y) === 'H') {
    hit += 5;
    reasons.push('High ground +5 hit');
  }
  hit = clamp(hit, 5, 100);
  const raw = power ?? attacker.atk;
  const damage = Math.max(1, raw - defender.def - dTerrain.def);
  if (dTerrain.def) reasons.push(`${dTerrain.name} +${dTerrain.def} DEF`);
  const crit = aCls.crit;
  const critDamage = Math.floor(damage * 1.5);
  // Counterattack: only if the defender would survive a normal hit and the attacker
  // stands inside the defender's own weapon range.
  let counter = null;
  if (defender.hp > damage && canHitFrom(map, defender, defender, attacker)) {
    const cHit = clamp(dCls.hit - aTerrain.evade, 5, 100);
    const cDamage = Math.max(1, defender.atk - attacker.def - aTerrain.def);
    counter = { hit: cHit, damage: cDamage, crit: dCls.crit };
  }
  return {
    hit, damage, crit, critDamage, counter, reasons,
    lethal: damage >= defender.hp,
    expected: Math.round(((hit / 100) * damage + (hit / 100) * (crit / 100) * (critDamage - damage)) * 10) / 10,
  };
}

// Resolve one strike with an injected rng (so tests can force outcomes).
// Returns { hit, crit, damage } and mutates nothing.
export function rollStrike(fc, rng) {
  if (rng() * 100 >= fc.hit) return { hit: false, crit: false, damage: 0 };
  const crit = rng() * 100 < fc.crit;
  return { hit: true, crit, damage: crit ? fc.critDamage : fc.damage };
}
