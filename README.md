# Cinder Banner

A complete turn-based tactics game in the browser: five heroes, three campaign maps,
terrain that matters, and a damage forecast you can trust before you commit to a strike.
Pure canvas and ES modules — no libraries, no network, no build step.

![Cinder Banner cover](screenshots/1-cover.jpg)

## How to play

You command five heroes against the ash warband. Each hero acts once per turn: move
inside the **blue overlay**, then strike a foe inside the **red weapon-range overlay**,
use a signature ability, or wait. When every hero has acted, press **End Turn** and the
enemy AI takes its phase. Clear all foes to win the map; heroes keep their levels, XP and
stat growth into the next map. Map 2 adds an enemy healer; map 3 is Warlord Vex himself.

Hover any foe before attacking to see the **damage forecast**: hit chance, damage, crit
chance, the counterattack you would eat, and exactly why — for example
"Cinderwood +20 evade" or "Banner Ruin +2 DEF".

### The five heroes

| Hero | Class | Signature ability |
| --- | --- | --- |
| Bram | Knight | **Shield Bash** — damage and stun an adjacent foe |
| Sella | Lancer | **Ember Charge** — bonus damage per tile moved this turn |
| Wren | Archer | **Longshot** — heavy arrow at range 2–4 (bow range 2–3, +1 from a hill) |
| Odric | Mage | **Fireball** — 3×3 blast that sets foes burning |
| Mira | Cleric | **Mend** — heal an ally, splashing to neighbours (basic action heals too) |

### Terrain

- **Cinderwood (forest)** — +1 DEF, +20 evade, costs 2 movement
- **Watch Hill** — +1 DEF, +10 evade, +1 archer range, costs 2 movement
- **Banner Ruin** — +2 DEF, +10 evade, heals 4 HP at the start of your phase
- **Blackwater** — impassable; cross on the **Stone Bridge**
- **Ember Plain / Ash Road** — open ground

Status effects matter: **stun** skips a phase, **poison** and **burn** tick for 3 damage.
Kills pay gold bounties and XP; level-ups raise HP/ATK/DEF/SPD and show on the victory
screen. The enemy AI focuses your weakest hero, keeps its archers at range, uses defensive
terrain, heals its wounded, and Vex's **Bannerfall** stuns everyone around him.

## Controls

- **Mouse** — click a hero, click a blue tile to move, click a foe to attack, hover for forecasts
- **Arrows / WASD** — move the grid cursor · **Enter** — select / confirm
- **Tab** — cycle to the next ready hero · **E** — end turn · **Esc** — cancel / undo move
- **M** — mute the synthesized sound effects
- Buttons in the command panel: **Ability**, **Wait**, **Undo** (take back a move), **End Turn**

## Running it

Serve the game folder with the bundled static server (Node 22, standard library only):

```sh
node serve.ts
# then open the printed localhost address
```

Or open `game/index.html` through any static file server. The entry handover program is
`main.ts`: it copies `game/` and `screenshots/` to `MAKEFUN_OUTPUT_DIR` (or `/output`)
and writes `dossier.json` with the vendored make.fun library.

## Source layout

- `game/src/data.js` — terrain, classes and the three campaign maps
- `game/src/rules.js` — movement ranges (Dijkstra over terrain costs), weapon ranges, progression
- `game/src/forecast.js` — damage forecast (hit/damage/crit/counter + terrain reasons) and strike rolls
- `game/src/ai.js` — enemy planning: scores every reachable tile × action pair
- `game/src/board.js` — all canvas rendering: tiles, procedural unit figures, panel, overlays
- `game/src/audio.js` — WebAudio-synthesized sound effects (no audio files)
- `game/src/main.js` — game state, input, turn flow, animation, screenshot staging
