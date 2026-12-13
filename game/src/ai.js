// CINDER BANNER — enemy AI. For one enemy unit it scores every reachable tile paired with
// every action available from that tile (attack, signature ability, heal, or wait) and
// returns the best plan. Scoring favours expected damage and kills, discounts counterattack
// risk, prefers defensive terrain, keeps ranged units at range, and sends healers to the
// most wounded ally. Pure and deterministic: ties break toward the closest tile.

import { CLASSES } from './data.js';
import { canHitFrom, manhattan, movementRange, terrainAt } from './rules.js';
import { forecast } from './forecast.js';

function terrainScore(map, x, y) {
  const t = terrainAt(map, x, y);
  return t.def * 1.6 + t.evade * 0.06 + t.heal * 0.5;
}

// Score one candidate strike from a hypothetical position. `power` is for abilities.
function strikeScore(map, attacker, from, defender, power = null, bonus = 0) {
  const ghost = { ...attacker, x: from.x, y: from.y };
  const fc = forecast(map, ghost, defender, power);
  let score = fc.expected * 2 + bonus;
  if (fc.lethal) score += 40; // finishing a hero is worth almost any risk
  else if (defender.hp <= fc.damage + 4) score += 10; // nearly dead: press the advantage
  score += (1 - defender.hp / defender.maxHp) * 8; // focus the weakest target
  if (fc.counter) score -= (fc.counter.hit / 100) * fc.counter.damage * 1.1;
  return score;
}

export function planEnemyTurn(map, units, unit) {
  const cls = CLASSES[unit.cls];
  const heroes = units.filter((u) => u.hp > 0 && u.side === 'player');
  const allies = units.filter((u) => u.hp > 0 && u.side === 'enemy');
  const range = movementRange(map, units, unit);
  const tiles = [...range.stoppable.values()];
  let best = { score: -Infinity, moveTo: { x: unit.x, y: unit.y }, action: { type: 'wait' } };

  const consider = (score, tile, action) => {
    // Small penalty for walking far keeps behaviour readable and breaks ties stably.
    const total = score - tile.cost * 0.15;
    if (total > best.score) best = { score: total, moveTo: { x: tile.x, y: tile.y }, action };
  };

  for (const tile of tiles) {
    const ground = terrainScore(map, tile.x, tile.y);
    const nearestHero = Math.min(...heroes.map((h) => manhattan(tile, h)));
    // Baseline: advance toward the heroes, preferring good ground. Ranged units stop
    // at their preferred distance instead of walking into melee.
    const preferred = cls.range[1] >= 2 ? cls.range[1] : 1;
    const advance = -Math.abs(nearestHero - preferred) * 1.4 + ground;
    consider(advance, tile, { type: 'wait' });

    // Healer behaviour: mend the most wounded ally in reach when it matters.
    if (cls.ability.kind === 'healSplash' && unit.cooldown <= 0) {
      for (const ally of allies) {
        const d = manhattan(tile, ally);
        if (d < cls.ability.range[0] || d > cls.ability.range[1]) continue;
        const missing = ally.maxHp - ally.hp;
        if (missing < 6) continue;
        consider(advance + missing * 1.8 + (ally.cls === 'warlord' ? 12 : 0), tile,
          { type: 'ability', targetId: ally.id, tile: { x: ally.x, y: ally.y } });
      }
    }

    for (const hero of heroes) {
      // Plain attack from this tile.
      if (canHitFrom(map, unit, tile, hero)) {
        let score = strikeScore(map, unit, tile, hero) + ground;
        if (cls.range[1] >= 2 && manhattan(tile, hero) <= 1) score -= 6; // archers hate melee
        consider(score, tile, { type: 'attack', targetId: hero.id });
      }
      // Signature ability from this tile, when off cooldown.
      if (unit.cooldown > 0) continue;
      const ab = cls.ability;
      const d = manhattan(tile, hero);
      if ((ab.kind === 'adjacent' && d === 1) ||
          (ab.kind === 'ranged' && d >= ab.range[0] && d <= ab.range[1])) {
        const statusBonus = ab.status === 'stun' ? 14 : ab.status ? 8 : 4;
        consider(strikeScore(map, unit, tile, hero, ab.power, statusBonus) + ground, tile,
          { type: 'ability', targetId: hero.id, tile: { x: hero.x, y: hero.y } });
      }
      if (ab.kind === 'splash' && d >= ab.range[0] && d <= ab.range[1]) {
        // Splash value: sum over every hero caught in the 3x3 around the target tile.
        const caught = heroes.filter((h) => Math.abs(h.x - hero.x) <= 1 && Math.abs(h.y - hero.y) <= 1);
        const value = caught.reduce((sum, h) => sum + Math.min(ab.power, h.hp) * 1.7, 0);
        if (caught.length >= 2 || unit.cls === 'warlord') {
          consider(value + ground + (ab.status ? 8 : 0), tile,
            { type: 'ability', targetId: hero.id, tile: { x: hero.x, y: hero.y } });
        }
      }
    }
  }
  return best;
}
