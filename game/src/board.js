// CINDER BANNER — all canvas rendering: the dusk-lit board, procedurally drawn units,
// overlays, the initiative strip, the command panel, forecast card and screen overlays.
// Rendering is a pure function of (state, view); game logic lives in main.js.

import { BOARD_H, BOARD_W, CLASSES, TERRAIN } from './data.js';
import { initiativeOrder, key, terrainChar, tileHash } from './rules.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const BOARD_X = 16;
export const BOARD_Y = 80;
export const TILE = 66;
export const PANEL_X = 824;
export const PANEL_W = 440;

// Clickable command buttons in the panel; main.js hit-tests these same rectangles.
export const BUTTONS = [
  { id: 'ability', label: 'Ability', x: PANEL_X + 16, y: 640, w: 128, h: 44 },
  { id: 'wait', label: 'Wait', x: PANEL_X + 152, y: 640, w: 84, h: 44 },
  { id: 'undo', label: 'Undo', x: PANEL_X + 244, y: 640, w: 84, h: 44 },
  { id: 'end', label: 'End Turn', x: PANEL_X + 336, y: 640, w: 88, h: 44 },
];

const INK = '#f5e9d5';
const DIM = '#c9b18c';
const PANEL_BG = 'rgba(38,24,20,0.92)';
const GOLD = '#e8b34b';

export const tileCenter = (x, y) => ({ px: BOARD_X + x * TILE + TILE / 2, py: BOARD_Y + y * TILE + TILE / 2 });

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color = INK, align = 'left', weight = '600') {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

// ------------------------------------------------------------------ terrain tiles

const TILE_BASE = {
  '.': ['#7a5a34', '#86653c'], '=': ['#9a7c52', '#a8895e'], F: ['#44552e', '#4d6134'],
  H: ['#8a6a42', '#97744a'], '~': ['#274b5e', '#2d5569'], R: ['#6e6258', '#7a6e62'],
  B: ['#8a6a48', '#94744e'],
};

function drawPine(ctx, px, py, s, tone) {
  ctx.fillStyle = '#4a3421';
  ctx.fillRect(px - 2 * s, py + 8 * s, 4 * s, 7 * s);
  ctx.fillStyle = tone;
  for (let i = 0; i < 3; i++) {
    const w = (15 - i * 3.5) * s;
    const top = py - (16 - i * 8) * s;
    ctx.beginPath();
    ctx.moveTo(px - w / 2, top + 13 * s);
    ctx.lineTo(px, top);
    ctx.lineTo(px + w / 2, top + 13 * s);
    ctx.closePath();
    ctx.fill();
  }
}

function drawTile(ctx, map, x, y, time) {
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  const ch = terrainChar(map, x, y);
  const vary = tileHash(x, y, 7);
  const [c0, c1] = TILE_BASE[ch] ?? TILE_BASE['.'];
  ctx.fillStyle = vary > 0.5 ? c0 : c1;
  ctx.fillRect(px, py, TILE, TILE);
  // Seeded speckle so no two tiles read identical.
  for (let i = 0; i < 7; i++) {
    const sx = px + 5 + tileHash(x, y, i * 3 + 1) * (TILE - 10);
    const sy = py + 5 + tileHash(x, y, i * 3 + 2) * (TILE - 10);
    ctx.fillStyle = tileHash(x, y, i) > 0.72 ? 'rgba(255,150,60,0.35)' : 'rgba(0,0,0,0.16)';
    ctx.fillRect(sx, sy, 3, 2);
  }
  const cx = px + TILE / 2;
  const cy = py + TILE / 2;
  if (ch === 'F') {
    drawPine(ctx, px + 18, py + 26, 1.05, '#2e4423');
    drawPine(ctx, px + 46, py + 20, 0.85, '#38512a');
    drawPine(ctx, px + 34, py + 44, 1.2, '#2a3f20');
  } else if (ch === 'H') {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(cx, cy + 16, 27, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a37c4e';
    ctx.beginPath(); ctx.ellipse(cx, cy + 4, 27, 19, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b98d58';
    ctx.beginPath(); ctx.ellipse(cx - 6, cy - 4, 16, 10, -0.3, Math.PI, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(70,45,20,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 18, cy + 8); ctx.lineTo(cx - 4, cy - 8); ctx.lineTo(cx + 8, cy + 2); ctx.stroke();
  } else if (ch === '~') {
    ctx.strokeStyle = 'rgba(160,210,230,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 17 + Math.sin(time / 700 + x + i) * 2;
      ctx.beginPath();
      for (let s = 0; s <= 4; s++) {
        const wx = px + 8 + s * 13;
        const yy = wy + Math.sin(s * 1.6 + time / 500 + y) * 2.5;
        if (s === 0) ctx.moveTo(wx, yy); else ctx.lineTo(wx, yy);
      }
      ctx.stroke();
    }
  } else if (ch === 'R') {
    ctx.fillStyle = '#8d8074';
    ctx.fillRect(px + 8, py + 12, 9, 34);
    ctx.fillRect(px + TILE - 17, py + 18, 9, 28);
    ctx.fillRect(px + 6, py + 8, 13, 6);
    ctx.fillStyle = '#6e6258';
    ctx.fillRect(px + 22, py + TILE - 16, 22, 8);
    // A tattered banner still flies over the ruin.
    ctx.strokeStyle = '#3a2c1c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx, py + 6); ctx.lineTo(cx, py + 34); ctx.stroke();
    ctx.fillStyle = '#c0392b';
    ctx.beginPath();
    ctx.moveTo(cx, py + 7); ctx.lineTo(cx + 17, py + 12); ctx.lineTo(cx, py + 19);
    ctx.closePath(); ctx.fill();
  } else if (ch === 'B') {
    ctx.fillStyle = '#6e5136';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 3, py + 5 + i * 13, TILE - 6, 9);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(px, py, 5, TILE); ctx.fillRect(px + TILE - 5, py, 5, TILE);
  } else if (ch === '=') {
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    for (let i = 0; i < 4; i++) {
      const sx = px + 8 + tileHash(x, y, 40 + i) * (TILE - 22);
      const sy = py + 8 + tileHash(x, y, 50 + i) * (TILE - 18);
      ctx.beginPath(); ctx.ellipse(sx, sy, 7, 4.5, vary, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    ctx.strokeStyle = 'rgba(60,42,18,0.5)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) {
      const gx = px + 8 + tileHash(x, y, 60 + i) * (TILE - 16);
      const gy = py + TILE - 8 - tileHash(x, y, 70 + i) * 14;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 2, gy - 7); ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(30,18,10,0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// ------------------------------------------------------------------ unit figures

// A procedurally drawn chibi tactician: cloak, head, class headgear and a readable weapon.
// `s` scales the figure (bosses are bigger); `flash` whitens it on a hit.
export function drawUnitFigure(ctx, unit, px, py, s = 1, flash = 0, time = 0) {
  const cls = CLASSES[unit.cls];
  const bob = Math.sin(time / 420 + unit.x * 1.7 + unit.y) * 1.4 * s;
  const body = flash > 0 ? '#ffffff' : cls.color;
  const dark = flash > 0 ? '#dddddd' : cls.dark;
  ctx.save();
  ctx.translate(px, py + bob);
  ctx.scale(s, s);
  // Ground shadow and team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 24, 19, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? GOLD : '#e74c3c';
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.ellipse(0, 24, 19, 6.5, 0, 0, Math.PI * 2); ctx.stroke();
  // Cloak body.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-13, 23); ctx.lineTo(-9, -4); ctx.quadraticCurveTo(0, -10, 9, -4);
  ctx.lineTo(13, 23); ctx.quadraticCurveTo(0, 27, -13, 23);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-13, 23); ctx.lineTo(-9, -4); ctx.lineTo(-3, -6); ctx.lineTo(-5, 24);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(40,24,12,0.85)';
  ctx.fillRect(-10, 9, 20, 4); // belt
  // Head.
  ctx.fillStyle = flash > 0 ? '#ffffff' : '#f0c8a0';
  ctx.beginPath(); ctx.arc(0, -15, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2c1c10';
  ctx.fillRect(-5.5, -16, 3, 3.4);
  ctx.fillRect(2.5, -16, 3, 3.4);
  // Class headgear.
  ctx.fillStyle = dark;
  if (unit.cls === 'knight' || unit.cls === 'warlord' || unit.cls === 'brute') {
    ctx.beginPath(); ctx.arc(0, -17, 10.5, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(-10.5, -18, 21, 3.5);
    ctx.fillStyle = unit.cls === 'warlord' ? '#ff5252' : GOLD;
    ctx.beginPath(); // plume / crest
    ctx.moveTo(-2, -27); ctx.quadraticCurveTo(6, -33, 12, -26); ctx.quadraticCurveTo(4, -24, -2, -23);
    ctx.closePath(); ctx.fill();
    if (unit.cls === 'warlord') { // horns
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(-10, -20); ctx.quadraticCurveTo(-19, -26, -17, -34); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(10, -20); ctx.quadraticCurveTo(19, -26, 17, -34); ctx.stroke();
    }
  } else if (unit.cls === 'mage' || unit.cls === 'hexer') {
    ctx.beginPath(); // pointed hat / hood
    ctx.moveTo(-11, -19); ctx.lineTo(3, -40); ctx.lineTo(11, -19);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(-12, -21, 24, 3.6);
  } else if (unit.cls === 'cleric' || unit.cls === 'acolyte') {
    ctx.beginPath(); ctx.arc(0, -16, 11, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(0, -27, 3.4, 0, Math.PI * 2); ctx.fill(); // halo bead
  } else { // hood for lancer, archer, skirmisher
    ctx.beginPath(); ctx.arc(0, -15, 11, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-11, -14); ctx.lineTo(-14, 2); ctx.lineTo(-7, -2); ctx.closePath(); ctx.fill();
  }
  // Weapon, drawn to the figure's right so silhouettes differ at a glance.
  ctx.strokeStyle = '#d9d9d9';
  ctx.fillStyle = '#d9d9d9';
  const w = cls.weapon;
  if (w === 'sword' || w === 'greatsword' || w === 'dagger') {
    const len = w === 'greatsword' ? 34 : w === 'dagger' ? 16 : 26;
    ctx.save(); ctx.translate(13, 4); ctx.rotate(-0.7);
    ctx.fillRect(-1.8, -len, 3.6, len);
    ctx.beginPath(); ctx.moveTo(-1.8, -len); ctx.lineTo(0, -len - 6); ctx.lineTo(1.8, -len); ctx.closePath(); ctx.fill();
    ctx.fillStyle = GOLD; ctx.fillRect(-6, -2, 12, 3.4);
    ctx.restore();
  } else if (w === 'lance') {
    ctx.save(); ctx.translate(12, 10); ctx.rotate(-0.95);
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, -34); ctx.stroke();
    ctx.fillStyle = '#e8e8e8';
    ctx.beginPath(); ctx.moveTo(-3.4, -32); ctx.lineTo(0, -44); ctx.lineTo(3.4, -32); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4fc3d9';
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(11, -25); ctx.lineTo(0, -20); ctx.closePath(); ctx.fill();
    ctx.restore();
  } else if (w === 'bow') {
    ctx.save(); ctx.translate(15, -4);
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(0, 0, 17, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,240,0.9)'; ctx.lineWidth = 1.4;
    const ex = Math.cos(1.25) * 17; const ey = Math.sin(1.25) * 17;
    ctx.beginPath(); ctx.moveTo(ex, -ey); ctx.lineTo(ex - 5, 0); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = '#d9d9d9'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ex - 5, 0); ctx.lineTo(ex + 13, 0); ctx.stroke();
    ctx.restore();
  } else if (w === 'staff' || w === 'orb') {
    ctx.save(); ctx.translate(14, 12); ctx.rotate(0.16);
    ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(0, -30); ctx.stroke();
    const glow = ctx.createRadialGradient(0, -36, 1, 0, -36, 11);
    glow.addColorStop(0, '#ffe9b0'); glow.addColorStop(0.5, cls.color); glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, -36, 11, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  } else if (w === 'axe') {
    ctx.save(); ctx.translate(13, 8); ctx.rotate(-0.6);
    ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(0, -24); ctx.stroke();
    ctx.fillStyle = '#c9c9c9';
    ctx.beginPath(); ctx.moveTo(0, -26); ctx.quadraticCurveTo(15, -22, 13, -8); ctx.quadraticCurveTo(6, -13, 0, -13);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  } else if (w === 'mace') {
    ctx.save(); ctx.translate(13, 6); ctx.rotate(-0.5);
    ctx.strokeStyle = '#6e4a26'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, -16); ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(0, -21, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.arc(0, -21, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // Knight's shield on the left arm.
  if (unit.cls === 'knight') {
    ctx.fillStyle = '#b8c4cc';
    ctx.beginPath();
    ctx.moveTo(-20, -8); ctx.lineTo(-9, -8); ctx.lineTo(-9, 6);
    ctx.quadraticCurveTo(-14.5, 14, -20, 6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(-16.5, -6, 3.4, 13); ctx.fillRect(-19, -1.5, 9, 3.4);
  }
  ctx.restore();
}

function drawUnitOnBoard(ctx, unit, view) {
  const pos = view.renderPos.get(unit.id) ?? tileCenter(unit.x, unit.y);
  const scale = CLASSES[unit.cls].boss ? 1.22 : 1;
  const dimmed = unit.side === 'player' && unit.acted && view.state.phase === 'player';
  ctx.save();
  if (dimmed) ctx.globalAlpha = 0.55;
  drawUnitFigure(ctx, unit, pos.px, pos.py - 4, scale, unit.flash ?? 0, view.time);
  ctx.restore();
  // HP bar with numeric HP, level badge and status pips above the head.
  const bw = 46;
  const bx = pos.px - bw / 2;
  const by = pos.py - 46 * scale;
  ctx.fillStyle = 'rgba(20,12,8,0.82)';
  roundRect(ctx, bx - 2, by - 2, bw + 4, 13, 4); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#7ed957' : frac > 0.25 ? '#ffb84d' : '#ff5252';
  ctx.fillRect(bx, by, bw * frac, 5);
  text(ctx, `${unit.hp}`, pos.px, by + 13, 11, INK, 'center', '700');
  ctx.fillStyle = unit.side === 'player' ? '#2c4a6e' : '#6e2c2c';
  ctx.beginPath(); ctx.arc(bx - 4, by + 4, 8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1.4; ctx.stroke();
  text(ctx, `${unit.level}`, bx - 4, by + 4.5, 10, INK, 'center', '700');
  const statuses = Object.keys(unit.status ?? {}).filter((s) => unit.status[s] > 0);
  statuses.forEach((s, i) => {
    const sx = pos.px + bw / 2 + 8 + i * 15;
    ctx.fillStyle = s === 'stun' ? '#f7d154' : s === 'poison' ? '#9ed36a' : '#ff7b3c';
    ctx.beginPath(); ctx.arc(sx, by + 4, 7, 0, Math.PI * 2); ctx.fill();
    text(ctx, s[0].toUpperCase(), sx, by + 4.5, 10, '#2c1c10', 'center', '800');
  });
  if (view.state.selectedId === unit.id) {
    const pulse = 1 + Math.sin(view.time / 180) * 0.06;
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(pos.px, pos.py + 20, 26 * pulse, 10 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// ------------------------------------------------------------------ chrome / panel

function drawTopBar(ctx, state, view) {
  ctx.fillStyle = 'rgba(30,18,14,0.94)';
  ctx.fillRect(0, 0, VIEW_W, 66);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 66, VIEW_W, 2);
  text(ctx, 'CINDER BANNER', 18, 24, 25, GOLD, 'left', '800');
  text(ctx, state.map.name, 18, 50, 14.5, DIM);
  // Initiative strip: every living unit, fastest first, active unit ringed in gold.
  const order = initiativeOrder(state.units);
  const stripX = 322;
  const slot = Math.min(46, 560 / Math.max(1, order.length));
  text(ctx, 'TURN ORDER', stripX, 13, 11, DIM, 'left', '700');
  order.forEach((unit, i) => {
    const cx = stripX + i * slot + slot / 2;
    const cy = 40;
    const active = view.activeId === unit.id || state.selectedId === unit.id;
    ctx.fillStyle = unit.side === 'player' ? '#2c4a6e' : '#5e2626';
    ctx.beginPath(); ctx.arc(cx, cy, 19, 0, Math.PI * 2); ctx.fill();
    if (active) { ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3; ctx.stroke(); }
    else { ctx.strokeStyle = 'rgba(245,233,213,0.35)'; ctx.lineWidth = 1.4; ctx.stroke(); }
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, 18, 0, Math.PI * 2); ctx.clip();
    if (unit.acted && unit.side === state.phase) ctx.globalAlpha = 0.45;
    drawUnitFigure(ctx, unit, cx, cy + 12, 0.52, 0, 0);
    ctx.restore();
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(cx - 16, cy + 20, 32, 4);
    ctx.fillStyle = frac > 0.5 ? '#7ed957' : frac > 0.25 ? '#ffb84d' : '#ff5252';
    ctx.fillRect(cx - 16, cy + 20, 32 * frac, 4);
  });
  const phaseLabel = state.phase === 'player' ? 'PLAYER PHASE' : 'ENEMY PHASE';
  text(ctx, phaseLabel, VIEW_W - 18, 22, 21, state.phase === 'player' ? '#9ed36a' : '#ff8a75', 'right', '800');
  text(ctx, `Turn ${state.turn}   ·   Gold ${state.gold}   ·   ${view.muted ? 'Muted (M)' : 'Sound on (M)'}`,
    VIEW_W - 18, 48, 14.5, DIM, 'right');
}

function statCell(ctx, label, value, x, y) {
  text(ctx, label, x, y, 12.5, DIM, 'left', '700');
  text(ctx, `${value}`, x + 44, y, 16, INK, 'left', '800');
}

function drawPanel(ctx, state, view) {
  const x = PANEL_X;
  ctx.fillStyle = PANEL_BG;
  roundRect(ctx, x, 80, PANEL_W, 632, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(232,179,75,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
  const foesLeft = state.units.filter((u) => u.side === 'enemy' && u.hp > 0).length;
  text(ctx, `Objective: ${state.map.objective} — ${foesLeft} left`, x + 16, 102, 16.5, GOLD, 'left', '800');
  ctx.fillStyle = 'rgba(232,179,75,0.35)';
  ctx.fillRect(x + 16, 116, PANEL_W - 32, 1.5);

  const unit = view.panelUnit;
  if (unit) {
    const cls = CLASSES[unit.cls];
    ctx.fillStyle = unit.side === 'player' ? '#2c4a6e' : '#5e2626';
    roundRect(ctx, x + 16, 128, 84, 96, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(245,233,213,0.4)'; ctx.stroke();
    drawUnitFigure(ctx, unit, x + 58, 186, 1.15, 0, view.time);
    text(ctx, unit.name, x + 112, 140, 23, INK, 'left', '800');
    text(ctx, `${cls.label} · Lv ${unit.level}${unit.side === 'enemy' ? ' · Foe' : ''}`, x + 112, 164, 15, DIM);
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x + 112, 178, 300, 16, 5); ctx.fill();
    ctx.fillStyle = frac > 0.5 ? '#7ed957' : frac > 0.25 ? '#ffb84d' : '#ff5252';
    if (frac > 0) { roundRect(ctx, x + 112, 178, 300 * frac, 16, 5); ctx.fill(); }
    text(ctx, `HP ${unit.hp} / ${unit.maxHp}`, x + 263, 187, 14, 'rgba(20,12,8,0.9)', 'center', '800');
    text(ctx, `HP ${unit.hp} / ${unit.maxHp}`, x + 262, 186, 14, '#fff6e0', 'center', '800');
    const statuses = Object.keys(unit.status ?? {}).filter((s) => unit.status[s] > 0);
    if (statuses.length) {
      text(ctx, `Status: ${statuses.map((s) => s.toUpperCase()).join(', ')}`, x + 112, 208, 13.5, '#ffb84d');
    } else {
      wrapText(ctx, cls.blurb, x + 112, 206, 298, 13, DIM);
    }
    statCell(ctx, 'ATK', unit.atk, x + 16, 242);
    statCell(ctx, 'DEF', unit.def, x + 116, 242);
    statCell(ctx, 'SPD', unit.spd, x + 216, 242);
    statCell(ctx, 'MOV', cls.mov, x + 316, 242);
    statCell(ctx, 'RNG', cls.range[0] === cls.range[1] ? cls.range[0] : `${cls.range[0]}-${cls.range[1]}`, x + 16, 268);
    statCell(ctx, 'HIT', `${cls.hit}%`, x + 116, 268);
    statCell(ctx, 'CRIT', `${cls.crit}%`, x + 216, 268);
    if (unit.side === 'player') statCell(ctx, 'XP', `${unit.xp}`, x + 316, 268);
    // Ability card with cooldown state.
    ctx.fillStyle = 'rgba(232,179,75,0.12)';
    roundRect(ctx, x + 16, 286, PANEL_W - 32, 58, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(232,179,75,0.45)'; ctx.stroke();
    const cd = unit.cooldown > 0 ? `  (cooldown ${unit.cooldown})` : '  (ready)';
    text(ctx, `★ ${cls.ability.name}${unit.side === 'player' ? cd : ''}`, x + 28, 302, 16, GOLD, 'left', '800');
    wrapText(ctx, cls.ability.text, x + 28, 324, PANEL_W - 56, 13.5, INK);
  } else {
    text(ctx, 'Select a hero to command.', x + 16, 150, 17, INK, 'left', '700');
    wrapText(ctx, 'Blue tiles: where they can move. Red tiles: weapon range. Hover a foe to see the damage forecast before you commit.',
      x + 16, 180, PANEL_W - 32, 14.5, DIM);
  }

  // Forecast card (hovering a target) or terrain card (hovering ground).
  const cardY = 356;
  ctx.fillStyle = 'rgba(20,12,10,0.65)';
  roundRect(ctx, x + 16, cardY, PANEL_W - 32, 118, 9); ctx.fill();
  ctx.strokeStyle = view.forecast ? 'rgba(255,120,90,0.7)' : 'rgba(245,233,213,0.25)';
  ctx.lineWidth = 1.6; ctx.stroke();
  if (view.forecast) {
    const f = view.forecast;
    text(ctx, `FORECAST  ${f.attacker.name} → ${f.defender.name}`, x + 28, cardY + 18, 16, '#ffb59d', 'left', '800');
    text(ctx, `Hit ${f.fc.hit}%    Damage ${f.fc.damage}${f.fc.lethal ? '  (LETHAL)' : ''}    Crit ${f.fc.crit}% → ${f.fc.critDamage}`,
      x + 28, cardY + 44, 16.5, INK, 'left', '700');
    text(ctx, f.fc.counter
      ? `Counter: ${f.fc.counter.hit}% for ${f.fc.counter.damage} damage`
      : 'Counter: none (out of reach or lethal)',
    x + 28, cardY + 68, 15, f.fc.counter ? '#ffb84d' : '#9ed36a');
    text(ctx, f.fc.reasons.length ? f.fc.reasons.join(' · ') : 'No terrain modifiers',
      x + 28, cardY + 92, 14, DIM);
  } else if (view.hoverTile) {
    const t = TERRAIN[terrainChar(state.map, view.hoverTile.x, view.hoverTile.y)];
    text(ctx, t.name, x + 28, cardY + 18, 17, INK, 'left', '800');
    text(ctx, t.note, x + 28, cardY + 46, 15.5, DIM);
    wrapText(ctx, view.hint, x + 28, cardY + 76, PANEL_W - 56, 14.5, GOLD);
  } else {
    text(ctx, view.hint, x + 28, cardY + 24, 15, GOLD, 'left', '700');
    wrapText(ctx, 'Keys: arrows/WASD cursor · Enter select · Tab next hero · E end turn · Esc cancel · M mute',
      x + 28, cardY + 56, PANEL_W - 56, 14, DIM);
  }

  // Battle log.
  text(ctx, 'BATTLE LOG', x + 16, 492, 12.5, DIM, 'left', '800');
  state.log.slice(-6).forEach((line, i) => {
    text(ctx, line, x + 16, 514 + i * 20, 14, i === Math.min(5, state.log.length - 1) ? INK : DIM);
  });

  // Command buttons.
  for (const b of BUTTONS) {
    const enabled = view.buttonEnabled[b.id];
    ctx.fillStyle = !enabled ? 'rgba(80,64,52,0.55)' : b.id === 'end' ? '#7a3b1e' : '#4a3220';
    roundRect(ctx, b.x, b.y, b.w, b.h, 9); ctx.fill();
    ctx.strokeStyle = enabled ? GOLD : 'rgba(245,233,213,0.25)';
    ctx.lineWidth = 1.6; ctx.stroke();
    const label = b.id === 'ability' && view.abilityLabel ? view.abilityLabel : b.label;
    text(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.id === 'ability' ? 14.5 : 16,
      enabled ? INK : 'rgba(245,233,213,0.4)', 'center', '800');
  }
}

function wrapText(ctx, str, x, y, maxWidth, size, color) {
  ctx.font = `600 ${size}px Georgia, 'Times New Roman', serif`;
  const words = str.split(' ');
  let line = '';
  let ly = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, ly, size, color);
      line = word;
      ly += size + 5;
    } else line = trial;
  }
  if (line) text(ctx, line, x, ly, size, color);
  return ly;
}

function drawLegend(ctx) {
  const items = [
    ['.', 'Plain'], ['F', 'Forest +evade'], ['H', 'Hill +range'], ['~', 'Water'],
    ['R', 'Ruin heals'], ['B', 'Bridge'],
  ];
  let lx = BOARD_X + 2;
  const ly = BOARD_Y + BOARD_H * TILE + 20;
  text(ctx, 'Terrain:', lx, ly, 13, DIM, 'left', '700');
  lx += 62;
  for (const [ch, label] of items) {
    ctx.fillStyle = TILE_BASE[ch][0];
    ctx.fillRect(lx, ly - 8, 16, 16);
    ctx.strokeStyle = 'rgba(245,233,213,0.4)'; ctx.strokeRect(lx + 0.5, ly - 7.5, 15, 15);
    text(ctx, label, lx + 21, ly, 13, INK);
    lx += 27 + label.length * 7.2;
  }
}

// ------------------------------------------------------------------ overlays / screens

function drawFloatersAndParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.px, p.py, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life / 40));
    text(ctx, f.text, f.px, f.py, f.size, f.color, 'center', '800');
  }
  ctx.globalAlpha = 1;
}

function drawScreenOverlay(ctx, state, view) {
  if (state.screen === 'play') return;
  ctx.fillStyle = state.screen === 'title' ? 'rgba(16,8,6,0.55)' : 'rgba(16,8,6,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cx = VIEW_W / 2;
  if (state.screen === 'title') {
    text(ctx, 'CINDER BANNER', cx, 210, 84, GOLD, 'center', '800');
    text(ctx, 'A turn-based tactics campaign in three maps', cx, 272, 24, INK, 'center');
    wrapText(ctx, 'Command five heroes against the ash warband. Use forest, hills and ruins, read the damage forecast, and bring Warlord Vex down.',
      cx - 330, 322, 660, 19, DIM);
    const pulse = 0.75 + Math.sin(view.time / 350) * 0.25;
    ctx.globalAlpha = pulse;
    text(ctx, 'Click / Enter to start', cx, 440, 30, '#ffe9a8', 'center', '800');
    ctx.globalAlpha = 1;
    text(ctx, 'Mouse + keyboard · Tab cycles heroes · E ends turn', cx, 492, 17, DIM, 'center');
  } else if (state.screen === 'victory' || state.screen === 'defeat' || state.screen === 'campaign') {
    const won = state.screen !== 'defeat';
    text(ctx, state.screen === 'campaign' ? 'THE BANNER STANDS' : won ? 'VICTORY' : 'DEFEAT',
      cx, 196, 72, won ? GOLD : '#ff8a75', 'center', '800');
    text(ctx, state.endText, cx, 256, state.endText.length > 72 ? 18.5 : 22, INK, 'center');
    ctx.fillStyle = 'rgba(20,12,8,0.82)';
    roundRect(ctx, cx - 310, 282, 620, 262, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(232,179,75,0.55)'; ctx.lineWidth = 1.8; ctx.stroke();
    // Per-hero results: level, HP and any level-ups earned this map.
    state.units.filter((u) => u.side === 'player').forEach((u, i) => {
      const y = 312 + i * 46;
      drawUnitFigure(ctx, u, cx - 240, y + 8, 0.72, 0, 0);
      text(ctx, `${u.name} the ${CLASSES[u.cls].label}`, cx - 205, y, 19, INK, 'left', '700');
      text(ctx, `Lv ${u.level} · HP ${Math.max(0, u.hp)}/${u.maxHp}${u.leveled ? ' · LEVEL UP!' : ''}`,
        cx + 60, y, 18, u.leveled ? '#9ed36a' : DIM);
    });
    text(ctx, `Gold ${state.gold} · Turns ${state.turn}`, cx, 560, 19, DIM, 'center');
    const pulse = 0.75 + Math.sin(view.time / 350) * 0.25;
    ctx.globalAlpha = pulse;
    text(ctx, state.screen === 'victory' ? 'Click / Enter — next map'
      : state.screen === 'campaign' ? 'Click / Enter — play again'
        : 'Click / Enter — retry map', cx, 612, 27, '#ffe9a8', 'center', '800');
    ctx.globalAlpha = 1;
  }
}

// ------------------------------------------------------------------ main draw

export function draw(ctx, state, view) {
  view.state = state;
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#3a2118');
  grad.addColorStop(0.55, '#2c1a12');
  grad.addColorStop(1, '#1d110b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Drifting embers in the dusk air.
  for (let i = 0; i < 42; i++) {
    const ex = (tileHash(i, 3, 9) * VIEW_W + view.time / (26 + i)) % VIEW_W;
    const ey = (tileHash(i, 8, 4) * VIEW_H + Math.sin(view.time / 900 + i) * 14 + VIEW_H) % VIEW_H;
    ctx.fillStyle = `rgba(255,${140 + (i % 5) * 18},60,${0.16 + (i % 4) * 0.07})`;
    ctx.beginPath(); ctx.arc(ex, ey, 1.6 + (i % 3), 0, Math.PI * 2); ctx.fill();
  }

  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  // Board frame and tiles.
  ctx.fillStyle = '#241610';
  roundRect(ctx, BOARD_X - 6, BOARD_Y - 6, BOARD_W * TILE + 12, BOARD_H * TILE + 12, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(232,179,75,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) drawTile(ctx, state.map, x, y, view.time);
  }
  // Range overlays: blue movement, red weapon range, violet ability reach.
  const paint = (tiles, fill, stroke) => {
    for (const t of tiles) {
      const px = BOARD_X + t.x * TILE;
      const py = BOARD_Y + t.y * TILE;
      ctx.fillStyle = fill;
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    }
  };
  paint(view.moveTiles, 'rgba(70,140,255,0.34)', 'rgba(140,190,255,0.85)');
  paint(view.attackTiles, 'rgba(255,70,50,0.30)', 'rgba(255,130,105,0.9)');
  paint(view.abilityTiles, 'rgba(190,120,255,0.30)', 'rgba(220,170,255,0.9)');
  // Walked path preview dots.
  ctx.fillStyle = 'rgba(255,240,200,0.9)';
  for (const p of view.pathPreview) {
    const { px, py } = tileCenter(p.x, p.y);
    ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
  }
  // Hover and keyboard cursor.
  if (view.hoverTile) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(BOARD_X + view.hoverTile.x * TILE + 2, BOARD_Y + view.hoverTile.y * TILE + 2, TILE - 4, TILE - 4);
  }
  if (view.cursor) {
    const px = BOARD_X + view.cursor.x * TILE;
    const py = BOARD_Y + view.cursor.y * TILE;
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 3.4;
    for (const [cx, cy, dx, dy] of [[px + 3, py + 3, 1, 1], [px + TILE - 3, py + 3, -1, 1],
      [px + 3, py + TILE - 3, 1, -1], [px + TILE - 3, py + TILE - 3, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * 15, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * 15);
      ctx.stroke();
    }
  }
  // Units, back row first so front figures overlap naturally.
  const living = state.units.filter((u) => u.hp > 0)
    .sort((a, b) => (view.renderPos.get(a.id)?.py ?? a.y) - (view.renderPos.get(b.id)?.py ?? b.y));
  for (const unit of living) drawUnitOnBoard(ctx, unit, view);
  drawFloatersAndParticles(ctx, state);
  ctx.restore();

  drawLegend(ctx);
  drawTopBar(ctx, state, view);
  drawPanel(ctx, state, view);
  // Vignette.
  const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.55, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawScreenOverlay(ctx, state, view);
}

export { key as tileKey };
