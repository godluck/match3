// Match-3 Tactics — turn-based match-3 vs enemy waves.
// Rendering: PixiJS on WebGL. No build step: open index.html.
//
// Turn flow: the turn waits untimed until the player's first match, which arms
// a 10s timer. Chain matches (8-direction swaps, matches in any direction);
// matched tiles stay locked on the board until the turn ends (timeout or a
// swap with no new match), then the board resolves: clear -> gravity ->
// cascade clears. Cleared tiles deal damage and charge the 5 color slots.
// Skills are untied from colors: a slot charges from its color's tiles, and
// the player assigns any skill from the bag to any slot.
//
// Balance (from `node sim.js`, 5000 turns/setting, random moves = lower bound):
// with 5 colors, plain random refill is enough to keep cascades sane (~7
// rounds, ~40 dmg and ~8 charge per color per 3-4 move turn), so no
// match-free refill is needed. Player-marked tiles count 1, cascade tiles
// 0.5. Enemy HP/ATK below are tuned for a wave to take ~2-3 turns and idle
// play to die in ~14 turns at wave 1, ramping from there.
'use strict';

const ROWS = 8, COLS = 8, TS = 64, NC = 5;
const BOARD_X = 24, BOARD_Y = 160;
const TURN_TIME = 10;
const COLOR_HEX = [0xe74c3c, 0x3498db, 0x2ecc71, 0xf1c40f, 0x9b59b6]; // red blue green yellow purple
const SKILL_MAX = 20; // ~2.5 turns of per-color charge
const KEY = (r, c) => r * COLS + c;
const inb = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS;
const rnd = n => Math.floor(Math.random() * n);
const sx = c => BOARD_X + c * TS;
const sy = r => BOARD_Y + r * TS;
const wait = s => new Promise(res => setTimeout(res, s * 1000));

const app = new PIXI.Application({ width: 560, height: 800, background: 0x1a1a2e, antialias: true });
document.getElementById('game').appendChild(app.view);

const tileLayer = new PIXI.Container();
const enemyLayer = new PIXI.Container();
const uiLayer = new PIXI.Container();
const fxLayer = new PIXI.Container(); // floating combat text, above everything
app.stage.addChild(tileLayer, enemyLayer, uiLayer, fxLayer);

// ---- look: gradient backdrop + recessed board panel, built once ----
function gradientTexture(w, h, stops) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  for (const [p, col] of stops) grad.addColorStop(p, col);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  return PIXI.Texture.from(cv);
}
const backdrop = new PIXI.Sprite(gradientTexture(560, 800, [[0, '#26264a'], [0.5, '#1a1a30'], [1, '#101020']]));
app.stage.addChildAt(backdrop, 0);
const boardPanel = new PIXI.Graphics();
boardPanel.lineStyle(2, 0x44446a);
boardPanel.beginFill(0x000000, 0.3);
boardPanel.drawRoundedRect(BOARD_X - 8, BOARD_Y - 8, COLS * TS + 16, ROWS * TS + 16, 14);
boardPanel.endFill();
tileLayer.addChildAt(boardPanel, 0);

// Floating combat text: rises and fades, then destroys itself.
function floatText(x, y, str, fill = 0xffffff, size = 22) {
  const t = new PIXI.Text(str, { fontFamily: 'Arial', fontSize: size, fontWeight: 'bold', fill,
    dropShadow: true, dropShadowAlpha: 0.7, dropShadowDistance: 2 });
  t.anchor.set(0.5); t.x = x; t.y = y;
  fxLayer.addChild(t);
  tw(t, { y: y - 46, alpha: 0 }, 0.8).then(() => t.destroy());
}

// ---- state ----
let board = [];            // board[r][c] = { color, sprite, r, c } | null
let markedSet = new Set(); // matched tile keys waiting for resolution
let phase = 'init';        // 'player' | 'resolving' | 'over'
let sel = null;            // selected cell { r, c }
let swapping = false;
let timeLeft = TURN_TIME; // timeBonus (declared below) is 0 at boot
let timerRunning = false;  // arms on the player's first match each turn
let charge = Array(NC).fill(0);
let playerHP = 100;
let wave = 1;
let enemies = [];          // { hp, maxHp, atk, cd, maxCd }
let pendingBlast = false;  // blast skill arms a 3x3 clear at resolution
let pendingWipe = false;   // wipe skill arms a most-common-color clear
let pendingLine = null;    // 'row' | 'col' clear at resolution (quake/bolt)
let playerShield = 0;      // absorbs incoming enemy damage
let timeBonus = 0;         // extra seconds for the next turn (Double Time)
// Player damage scales with wave so matches and skills stay relevant as
// enemy HP grows (enemy ATK grows slower, so waves stay fair).
const dmgMult = () => 1 + 0.5 * (wave - 1);

// ---- tiny tween engine (driven by the Pixi ticker) ----
const tweens = [];
function tw(target, to, dur = 0.15) {
  return new Promise(res => {
    const from = {};
    for (const k in to) from[k] = k === 'sx' ? target.scale.x : k === 'sy' ? target.scale.y : target[k];
    tweens.push({ target, to, from, t: 0, dur, res });
  });
}
app.ticker.add(dt => {
  const step = dt / 60; // seconds
  for (let i = tweens.length - 1; i >= 0; i--) {
    const w = tweens[i];
    w.t += step;
    const p = Math.min(1, w.t / w.dur);
    const e = 1 - Math.pow(1 - p, 3); // ease-out cubic
    for (const k in w.to) {
      const v = w.from[k] + (w.to[k] - w.from[k]) * e;
      if (k === 'sx') w.target.scale.x = v;
      else if (k === 'sy') w.target.scale.y = v;
      else w.target[k] = v;
    }
    if (p >= 1) { tweens.splice(i, 1); w.res(); }
  }
  if (phase === 'player' && timerRunning) {
    timeLeft -= step;
    if (timeLeft <= 0) { timeLeft = 0; endTurn(); }
  }
  drawTimer();
});

// ---- tiles ----
// Baked canvas textures: vertical gradient (light top, dark bottom), gloss
// stripe, dark rim. Marked variant adds a bright rim so locked tiles glow.
const shade = (hex, f) => {
  const c = n => Math.max(0, Math.min(255, Math.round(n * f)));
  return `rgb(${c(hex >> 16)},${c((hex >> 8) & 255)},${c(hex & 255)})`;
};
function tileTexture(hex, marked) {
  const cv = document.createElement('canvas');
  cv.width = TS; cv.height = TS;
  const ctx = cv.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, TS);
  grad.addColorStop(0, shade(hex, marked ? 1.5 : 1.25));
  grad.addColorStop(0.55, shade(hex, marked ? 1.15 : 1));
  grad.addColorStop(1, shade(hex, 0.7));
  ctx.fillStyle = grad;
  ctx.roundRect(2, 2, TS - 4, TS - 4, 12);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; // gloss
  ctx.roundRect(8, 7, TS - 16, 20, 8);
  ctx.fill();
  ctx.lineWidth = marked ? 4 : 2;
  ctx.strokeStyle = marked ? 'rgba(255,255,255,0.95)' : 'rgba(0,0,0,0.35)';
  ctx.roundRect(marked ? 4 : 2, marked ? 4 : 2, TS - (marked ? 8 : 4), TS - (marked ? 8 : 4), 12);
  ctx.stroke();
  return PIXI.Texture.from(cv);
}
const tileTextures = COLOR_HEX.map(hex => tileTexture(hex, false));
const markedTextures = COLOR_HEX.map(hex => tileTexture(hex, true));
// Locked-in match tiles glow instead of ghosting.
const markSprite = t => { t.sprite.texture = markedTextures[t.color]; };

function makeTile(color, r, c) {
  const sprite = new PIXI.Sprite(tileTextures[color]);
  sprite.eventMode = 'static';
  sprite.cursor = 'pointer';
  const tile = { color, sprite, r, c };
  sprite.tile = tile;
  sprite.on('pointerdown', e => onTileDown(tile, e));
  tileLayer.addChild(sprite);
  return tile;
}

const colAt = (r, c) => (inb(r, c) && board[r] && board[r][c] ? board[r][c].color : -1);

// Would placing `color` at (r,c) create a run of 3 through it? Empty cells
// stop the count (they get checked when filled). Used only for the initial
// board; refills are plain random because 5 colors keep cascades bounded
// (measured in sim.js).
function createsMatchAt(r, c, color) {
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (const [dr, dc] of dirs) {
    let len = 1;
    for (let i = 1; colAt(r + dr * i, c + dc * i) === color; i++) len++;
    for (let i = 1; colAt(r - dr * i, c - dc * i) === color; i++) len++;
    if (len >= 3) return true;
  }
  return false;
}

function safeColor(r, c) {
  const ok = [];
  for (let v = 0; v < NC; v++) if (!createsMatchAt(r, c, v)) ok.push(v);
  return ok.length > 0 ? ok[rnd(ok.length)] : rnd(NC); // rare: all 4 match
}

// Fill without pre-existing matches, and never start on a dead board.
function genBoard() {
  do {
    board = [];
    for (let r = 0; r < ROWS; r++) {
      board.push([]);
      for (let c = 0; c < COLS; c++) {
        board[r][c] = makeTile(safeColor(r, c), r, c);
        board[r][c].sprite.x = sx(c);
        board[r][c].sprite.y = sy(r);
      }
    }
  } while (!hasMove());
}

function swapCells(r1, c1, r2, c2) {
  const a = board[r1][c1], b = board[r2][c2];
  board[r1][c1] = b; board[r2][c2] = a;
  if (a) { a.r = r2; a.c = c2; }
  if (b) { b.r = r1; b.c = c1; }
}

// All runs of 3+ in rows, columns and both diagonals. Returns a Set of keys.
function findMatches() {
  const out = new Set();
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const t = board[r][c];
    if (!t) continue;
    for (const [dr, dc] of dirs) {
      const pr = r - dr, pc = c - dc;
      if (inb(pr, pc) && board[pr][pc] && board[pr][pc].color === t.color) continue; // mid-run
      let len = 0;
      while (inb(r + dr * len, c + dc * len) && board[r + dr * len][c + dc * len] &&
             board[r + dr * len][c + dc * len].color === t.color) len++;
      if (len >= 3) for (let i = 0; i < len; i++) out.add(KEY(r + dr * i, c + dc * i));
    }
  }
  return out;
}

function hasMove() {
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]]; // each unordered neighbor pair once
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    for (const [dr, dc] of dirs) {
      const r2 = r + dr, c2 = c + dc;
      if (!inb(r2, c2)) continue;
      swapCells(r, c, r2, c2);
      const ok = findMatches().size > 0;
      swapCells(r, c, r2, c2);
      if (ok) return true;
    }
  }
  return false;
}

// ---- player input ----
const selBox = new PIXI.Graphics();
selBox.lineStyle(3, 0xffd700);
selBox.drawRoundedRect(0, 0, TS, TS, 12);
selBox.visible = false;
uiLayer.addChild(selBox);

function onTileDown(tile, e) {
  if (phase !== 'player' || swapping) return;
  const { r, c } = tile;
  drag = { r, c, x: e.global.x, y: e.global.y, id: e.pointerId };
  if (sel && sel.r === r && sel.c === c) { sel = null; selBox.visible = false; return; }
  if (sel && Math.max(Math.abs(sel.r - r), Math.abs(sel.c - c)) === 1) {
    const a = sel;
    sel = null; selBox.visible = false;
    doSwap(a.r, a.c, r, c);
  } else {
    sel = { r, c };
    selBox.x = sx(c); selBox.y = sy(r);
    selBox.visible = true;
  }
}

// Drag = quick swap: press a tile, flick toward any of the 8 neighbors.
// Main input on touch, where click-click is clumsy.
const DIRS8 = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];
let drag = null; // { r, c, x, y, id }
app.stage.eventMode = 'static';
app.stage.hitArea = app.screen;
app.stage.on('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.global.x - drag.x, dy = e.global.y - drag.y;
  if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return; // dead zone
  const oct = ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;
  const [dr, dc] = DIRS8[oct];
  const from = drag;
  drag = null;
  sel = null; selBox.visible = false;
  if (inb(from.r + dr, from.c + dc)) doSwap(from.r, from.c, from.r + dr, from.c + dc);
});
const endDrag = () => { drag = null; };
app.stage.on('pointerup', endDrag);
app.stage.on('pointerupoutside', endDrag);

// Marks stick to tiles, not cells: a marked tile can be dragged out of its
// match (it still clears at resolution) to build matches elsewhere.
function swapMarked(k1, k2) {
  const a = markedSet.has(k1), b = markedSet.has(k2);
  if (a === b) return; // both or neither marked: marks stay put
  if (a) { markedSet.delete(k1); markedSet.add(k2); }
  else { markedSet.delete(k2); markedSet.add(k1); }
}

async function doSwap(r1, c1, r2, c2) {
  if (phase !== 'player' || swapping) return;
  swapping = true;
  swapCells(r1, c1, r2, c2);
  swapMarked(KEY(r1, c1), KEY(r2, c2));
  await Promise.all([
    tw(board[r1][c1].sprite, { x: sx(c1), y: sy(r1) }, 0.12),
    tw(board[r2][c2].sprite, { x: sx(c2), y: sy(r2) }, 0.12),
  ]);
  const fresh = [...findMatches()].filter(k => !markedSet.has(k));
  if (fresh.length === 0) {
    // No new match: swap back. Once the timer is armed this also ends the
    // turn; before the first match the turn just waits on.
    swapCells(r1, c1, r2, c2);
    swapMarked(KEY(r1, c1), KEY(r2, c2));
    await Promise.all([
      tw(board[r1][c1].sprite, { x: sx(c1), y: sy(r1) }, 0.12),
      tw(board[r2][c2].sprite, { x: sx(c2), y: sy(r2) }, 0.12),
    ]);
    swapping = false;
    if (timerRunning) endTurn();
    return;
  }
  timerRunning = true; // first match of the turn starts the 10s countdown
  for (const k of fresh) {
    markedSet.add(k);
    markSprite(board[Math.floor(k / COLS)][k % COLS]); // locked, waiting for resolution
  }
  swapping = false;
}

function endTurn() {
  if (phase !== 'player') return;
  phase = 'resolving';
  sel = null; selBox.visible = false;
  resolveBoard();
}

// ---- board resolution: clear marked -> gravity -> cascades ----
async function resolveBoard() {
  while (swapping) await wait(0.05); // let an in-flight swap settle first
  const full = Array(NC).fill(0), half = Array(NC).fill(0); // player-marked vs cascade tiles
  let rounds = 0;
  if (pendingBlast) { pendingBlast = false; markBlast(); }
  if (pendingWipe) { pendingWipe = false; markWipe(); }
  if (pendingLine) {
    const line = pendingLine;
    pendingLine = null;
    if (line === 'row') { const r = rnd(ROWS); for (let c = 0; c < COLS; c++) markedSet.add(KEY(r, c)); }
    else { const c = rnd(COLS); for (let r = 0; r < ROWS; r++) markedSet.add(KEY(r, c)); }
  }
  while (markedSet.size > 0) {
    rounds++;
    const fast = rounds > 1; // cascades run long (sim.js), so play them snappy
    if (fast) floatText(280, BOARD_Y + 30, 'Chain x' + rounds, 0xcc99ff, 26);
    const keys = [...markedSet];
    markedSet.clear();
    await Promise.all(keys.map(k => {
      const t = board[Math.floor(k / COLS)][k % COLS];
      (rounds === 1 ? full : half)[t.color]++;
      board[t.r][t.c] = null;
      return tw(t.sprite, { alpha: 0, sx: 0.2, sy: 0.2 }, fast ? 0.1 : 0.15)
        .then(() => t.sprite.destroy());
    }));
    applyGravity();
    await animateFall(fast ? 0.15 : 0.35);
    for (const k of findMatches()) {
      markedSet.add(k);
      markSprite(board[Math.floor(k / COLS)][k % COLS]);
    }
    if (markedSet.size > 0) await wait(fast ? 0.05 : 0.2); // let the player see the cascade
  }
  // Cascade tiles are mostly drop luck, so they count half (sim.js): active
  // matching should matter more than the avalanche.
  let dmg = 0;
  for (let i = 0; i < NC; i++) {
    const units = full[i] + Math.ceil(half[i] / 2);
    charge[i] = Math.min(SKILL_MAX, charge[i] + units);
    dmg += units;
  }
  dealDamage(Math.round(dmg * dmgMult()));
  checkEnemies();
  updateHUD();
  if (!hasMove()) shuffleBoard(); // dead board would soft-lock the game
  await wait(0.25);
  enemyPhase();
}

function markBlast() {
  const cr = 1 + rnd(ROWS - 2), cc = 1 + rnd(COLS - 2);
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    markedSet.add(KEY(cr + dr, cc + dc));
  }
}

function markWipe() {
  const counts = Array(NC).fill(0);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) counts[board[r][c].color]++;
  const top = counts.indexOf(Math.max(...counts));
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (board[r][c].color === top) markedSet.add(KEY(r, c));
  }
}

function applyGravity() {
  for (let c = 0; c < COLS; c++) {
    let write = ROWS - 1;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (board[r][c]) {
        if (write !== r) {
          board[write][c] = board[r][c];
          board[write][c].r = write;
          board[r][c] = null;
        }
        write--;
      }
    }
  }
  // Refill empties with random tiles (bottom empty first, so the spawn stack
  // above the board lines up with where each tile lands).
  const spawnIdx = new Array(COLS).fill(0);
  for (let r = ROWS - 1; r >= 0; r--) for (let c = 0; c < COLS; c++) {
    if (!board[r][c]) {
      const t = makeTile(rnd(NC), r, c);
      t.sprite.x = sx(c);
      t.sprite.y = BOARD_Y - ++spawnIdx[c] * TS;
      board[r][c] = t;
    }
  }
}

function animateFall(cap) {
  const jobs = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const s = board[r][c].sprite;
    const ty = sy(r);
    if (s.y !== ty) {
      const cells = Math.abs(ty - s.y) / TS;
      jobs.push(tw(s, { y: ty }, Math.min(cap, 0.08 + cells * 0.04)));
    }
  }
  return Promise.all(jobs);
}

function shuffleBoard() {
  const colors = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) colors.push(board[r][c].color);
  for (let tries = 0; tries < 200; tries++) {
    for (let i = colors.length - 1; i > 0; i--) {
      const j = rnd(i + 1);
      [colors[i], colors[j]] = [colors[j], colors[i]];
    }
    let i = 0;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      board[r][c].color = colors[i];
      board[r][c].sprite.texture = tileTextures[colors[i++]];
    }
    if (findMatches().size === 0 && hasMove()) return;
  }
}

// ---- combat ----
function dealDamage(dmg) {
  for (const e of enemies) {
    if (dmg <= 0) break;
    if (e.hp <= 0) continue;
    const hit = Math.min(e.hp, dmg);
    e.hp -= hit;
    dmg -= hit;
    if (hit > 0 && e.fx !== undefined) floatText(e.fx, e.fy, '-' + hit, 0xffaa66);
  }
}

function checkEnemies() {
  const before = enemies.length;
  enemies = enemies.filter(e => e.hp > 0);
  if (enemies.length === 0 && before > 0) {
    wave++;
    spawnWave();
  } else if (enemies.length !== before) {
    rebuildEnemyUI();
  }
}

function spawnWave() {
  // Tuned from sim.js: player dmg/turn ~40 x dmgMult; wave 1 group (~100 HP)
  // takes ~2-3 turns and that ratio roughly holds as waves scale. Enemy ATK
  // grows slowly (5+wave) since player HP/healing doesn't scale.
  const n = Math.min(2 + Math.floor((wave - 1) / 2), 5);
  enemies = [];
  for (let i = 0; i < n; i++) {
    const hp = 30 + wave * 16 + i * 8;
    enemies.push({ hp, maxHp: hp, atk: 5 + wave, cd: 2 + (i % 2), maxCd: 2 + (i % 2) });
  }
  rebuildEnemyUI();
  if (phase !== 'init') floatText(280, 400, 'Wave ' + wave, 0xffd700, 48);
}

async function enemyPhase() {
  if (phase === 'over') return;
  let hit = 0;
  for (const e of enemies) {
    e.cd--;
    if (e.cd <= 0) { hit += e.atk; e.cd = e.maxCd; }
  }
  if (hit > 0) {
    const absorbed = Math.min(playerShield, hit);
    playerShield -= absorbed;
    playerHP -= hit - absorbed;
    flash.alpha = 0.3;
    tw(flash, { alpha: 0 }, 0.4);
    if (hit - absorbed > 0) floatText(120, 26, '-' + (hit - absorbed), 0xff6666, 20);
  }
  rebuildEnemyUI();
  updateHUD();
  if (playerHP <= 0) { gameOver(); return; }
  timeLeft = TURN_TIME + timeBonus;
  timeBonus = 0;
  timerRunning = false; // next turn waits for the first match
  phase = 'player';
}

// ---- skills ----
// Skill bag: skills are not tied to colors. Each of the 5 color slots charges
// from its own tiles; the player assigns any skill to any slot (BAG button).
// needsBoard skills touch the board, so they only work during the player phase.
const strongest = () => enemies.filter(e => e.hp > 0).sort((a, b) => b.hp - a.hp)[0];
const weakest = () => enemies.filter(e => e.hp > 0).sort((a, b) => a.hp - b.hp)[0];
const sd = base => Math.round(base * dmgMult()); // scaled skill damage
// Damage balance: single-target 70 > AoE 25 x N enemies (50-125 total,
// wave-size dependent) > execute 50 (finisher on the weakest). Sacrifice
// pays 5 HP for +20 over Snipe.
const SKILLS = [
  { id: 'dmgAll', short: 'DMG', name: 'Damage All', desc: () => `${sd(25)} damage to every enemy`,
    use() { enemies.forEach(e => { e.hp -= sd(25); }); checkEnemies(); } },
  { id: 'snipe', short: 'SNIP', name: 'Snipe', desc: () => `${sd(70)} damage to the strongest enemy`,
    use() { const t = strongest(); if (t) { t.hp -= sd(70); checkEnemies(); } } },
  { id: 'execute', short: 'EXEC', name: 'Execute', desc: () => `${sd(50)} damage to the weakest enemy`,
    use() { const t = weakest(); if (t) { t.hp -= sd(50); checkEnemies(); } } },
  { id: 'drain', short: 'DRAIN', name: 'Drain', desc: () => `${sd(30)} damage to the strongest enemy, heal that much`,
    use() { const t = strongest(); if (t) { const d = Math.min(t.hp, sd(30)); t.hp -= d; playerHP = Math.min(100, playerHP + d); checkEnemies(); } } },
  { id: 'sacrifice', short: 'SACR', name: 'Sacrifice', desc: () => `Lose 5 HP, deal ${sd(90)} to the strongest enemy`,
    use() { playerHP = Math.max(1, playerHP - 5); const t = strongest(); if (t) { t.hp -= sd(90); checkEnemies(); } } },
  { id: 'meteor', short: 'METEO', name: 'Meteor', desc: () => `${sd(15)} damage to all enemies + a 3x3 blast`, needsBoard: true,
    use() { enemies.forEach(e => { e.hp -= sd(15); }); checkEnemies(); pendingBlast = true; } },
  { id: 'delay', short: 'DLY', name: 'Delay', desc: '+2 to all enemy countdowns',
    use() { enemies.forEach(e => { e.cd = Math.min(9, e.cd + 2); }); rebuildEnemyUI(); } },
  { id: 'stun', short: 'STUN', name: 'Stun', desc: '+4 to the countdown of the enemy closest to attacking',
    use() { const t = [...enemies].sort((a, b) => a.cd - b.cd)[0]; if (t) { t.cd = Math.min(9, t.cd + 4); rebuildEnemyUI(); } } },
  { id: 'weaken', short: 'WKN', name: 'Weaken', desc: 'All enemies -2 ATK (min 1)',
    use() { enemies.forEach(e => { e.atk = Math.max(1, e.atk - 2); }); rebuildEnemyUI(); } },
  { id: 'heal', short: 'HEAL', name: 'Heal', desc: 'Restore 30 HP',
    use() { playerHP = Math.min(100, playerHP + 30); floatText(120, 26, '+30', 0x66ff66, 20); } },
  { id: 'shield', short: 'SHLD', name: 'Shield', desc: 'Absorb the next 25 damage',
    use() { playerShield += 25; } },
  { id: 'charge', short: 'CHG', name: 'Overcharge', desc: '+8 charge to all other slots',
    use(i) { for (let j = 0; j < NC; j++) if (j !== i) charge[j] = Math.min(SKILL_MAX, charge[j] + 8); } },
  { id: 'timewarp', short: 'TIME', name: 'Time Warp', desc: '+5s to this turn\'s timer',
    use(i) { if (!timerRunning) { charge[i] = SKILL_MAX; return; } timeLeft = Math.min(15, timeLeft + 5); } }, // refund if timer not armed
  { id: 'doubletime', short: '2TIME', name: 'Double Time', desc: 'Next turn has +5s',
    use() { timeBonus += 5; } },
  // Board skills queue a clear that resolves with the next board resolution;
  // they no longer end the turn.
  { id: 'blast', short: '3x3', name: 'Blast 3x3', desc: 'Clear a random 3x3 area', needsBoard: true,
    use() { pendingBlast = true; } },
  { id: 'wipe', short: 'WIPE', name: 'Color Wipe', desc: 'Clear all tiles of the most common color', needsBoard: true,
    use() { pendingWipe = true; } },
  { id: 'quake', short: 'QUAKE', name: 'Earthquake', desc: 'Clear a random row', needsBoard: true,
    use() { pendingLine = 'row'; } },
  { id: 'bolt', short: 'BOLT', name: 'Lightning', desc: 'Clear a random column', needsBoard: true,
    use() { pendingLine = 'col'; } },
  { id: 'transmute', short: 'TRANS', name: 'Transmute', desc: 'Turn the least common color into the most common', needsBoard: true,
    use() { transmute(); } },
  { id: 'shuffle', short: 'SHUF', name: 'Shuffle', desc: 'Shuffle the board (only before your first match)', needsBoard: true,
    use(i) { if (markedSet.size > 0) { charge[i] = SKILL_MAX; return; } shuffleBoard(); } }, // refund if mid-turn
];

function transmute() {
  const counts = Array(NC).fill(0);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) counts[board[r][c].color]++;
  const top = counts.indexOf(Math.max(...counts));
  const bottom = counts.indexOf(Math.min(...counts));
  if (top !== bottom) {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (board[r][c].color === bottom) {
        board[r][c].color = top;
        board[r][c].sprite.texture = tileTextures[top];
      }
    }
    for (const k of findMatches()) { // matches created by the swap clear at resolution
      markedSet.add(k);
      markSprite(board[Math.floor(k / COLS)][k % COLS]);
    }
  }
}
let loadout = ['dmgAll', 'delay', 'heal', 'blast', 'snipe']; // one skill id per color slot

function useSkill(i) {
  if (phase === 'over' || phase === 'init' || charge[i] < SKILL_MAX) return;
  const skill = SKILLS.find(s => s.id === loadout[i]);
  if (skill.needsBoard && phase !== 'player') return;
  charge[i] = 0;
  skill.use(i);
  updateHUD();
}
window.addEventListener('keydown', e => {
  const i = '12345'.indexOf(e.key);
  if (i >= 0) useSkill(i);
});

// ---- autopilot: while toggled, plays a matching swap every 100ms ----
// Same acceptance rule as doSwap: the swap must create a FRESH match (not one
// already marked), otherwise doSwap would revert it and end the turn.
function findSwap() {
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]]; // each unordered pair once
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    for (const [dr, dc] of dirs) {
      const r2 = r + dr, c2 = c + dc;
      if (!inb(r2, c2)) continue;
      // Mirror doSwap exactly (marks move with tiles), else the probe can
      // accept a swap doSwap rejects -> revert would end the turn early.
      swapCells(r, c, r2, c2);
      swapMarked(KEY(r, c), KEY(r2, c2));
      const ok = [...findMatches()].some(k => !markedSet.has(k));
      swapMarked(KEY(r, c), KEY(r2, c2));
      swapCells(r, c, r2, c2);
      if (ok) return [r, c, r2, c2];
    }
  }
  return null;
}

let auto = false;
const autoBtn = document.getElementById('autoBtn');
autoBtn.onclick = () => {
  auto = !auto;
  autoBtn.textContent = `Auto: ${auto ? 'on' : 'off'}`;
};
setInterval(() => {
  if (!auto || phase !== 'player' || swapping) return;
  for (let i = 0; i < NC; i++) if (charge[i] >= SKILL_MAX) useSkill(i); // fire ready skills
  const mv = findSwap();
  if (mv) doSwap(...mv);
  else if (markedSet.size === 0) shuffleBoard(); // dead board before first match
  // mid-turn with no fresh match: leave it, the armed timer ends the turn
}, 100);

// ---- HUD ----
const hpBar = new PIXI.Graphics();
const hudStyle = { fontFamily: 'Arial', fontSize: 14, fill: 0xffffff, dropShadow: true, dropShadowAlpha: 0.6, dropShadowDistance: 1 };
const hpText = new PIXI.Text('', hudStyle);
const waveText = new PIXI.Text('', hudStyle);
const timerBar = new PIXI.Graphics();
const timeText = new PIXI.Text('', hudStyle);
const skillLayer = new PIXI.Container();
hpText.x = 12; hpText.y = 12;
waveText.anchor.set(1, 0); waveText.x = 548; waveText.y = 12;
timeText.anchor.set(1, 0); timeText.x = 548; timeText.y = 34;
uiLayer.addChild(hpBar, hpText, waveText, timerBar, timeText, skillLayer);

const flash = new PIXI.Graphics();
flash.beginFill(0xff2222).drawRect(0, 0, 560, 800).endFill();
flash.alpha = 0;
flash.eventMode = 'none'; // full-screen overlay would otherwise eat all input
app.stage.addChild(flash);

function updateHUD() {
  hpBar.clear();
  hpBar.beginFill(0x442222).drawRoundedRect(12, 34, 220, 10, 5).endFill();
  hpBar.beginFill(0x66dd66).drawRoundedRect(12, 34, 220 * Math.max(0, playerHP) / 100, 10, 5).endFill();
  hpText.text = `HP ${Math.max(0, playerHP)}${playerShield > 0 ? ` (+${playerShield})` : ''}`;
  waveText.text = `Wave ${wave}  x${Math.round(dmgMult() * 10) / 10}`;
  rebuildSkills();
}

function drawTimer() {
  timerBar.clear();
  if (phase !== 'player') { timeText.text = ''; return; }
  if (!timerRunning) {
    // Untimed planning phase: the 10s only start after the first match.
    timerBar.beginFill(0x3498db).drawRoundedRect(12, 48, 440, 8, 4).endFill();
    timeText.text = 'make a match';
    return;
  }
  timerBar.beginFill(0x333355).drawRoundedRect(12, 48, 440, 8, 4).endFill();
  timerBar.beginFill(0xf1c40f).drawRoundedRect(12, 48, 440 * Math.min(1, timeLeft / TURN_TIME), 8, 4).endFill();
  timeText.text = timeLeft.toFixed(1) + 's';
}

function rebuildSkills() {
  skillLayer.removeChildren().forEach(c => c.destroy({ children: true }));
  for (let i = 0; i < NC; i++) {
    const skill = SKILLS.find(s => s.id === loadout[i]);
    const ready = charge[i] >= SKILL_MAX;
    const g = new PIXI.Container();
    g.x = 70 + i * 105; g.y = 706;
    const bg = new PIXI.Graphics();
    bg.lineStyle(ready ? 3 : 1, ready ? 0xffffff : 0x555577);
    bg.beginFill(COLOR_HEX[i], ready ? 1 : 0.3);
    bg.drawCircle(0, 0, 26);
    bg.endFill();
    if (slotHover === i) { // drag-over target ring
      bg.lineStyle(3, 0xffd700);
      bg.drawCircle(0, 0, 33);
    }
    g.addChild(bg);
    const key = new PIXI.Text(String(i + 1), { fontFamily: 'Arial', fontSize: 20, fontWeight: 'bold', fill: 0xffffff });
    key.anchor.set(0.5);
    g.addChild(key);
    const name = new PIXI.Text(skill.short, { fontFamily: 'Arial', fontSize: 10, fontWeight: 'bold', fill: ready ? 0xffffff : 0x8888aa });
    name.anchor.set(0.5, 0); name.y = 31;
    g.addChild(name);
    const label = new PIXI.Text(ready ? 'READY' : `${charge[i]}/${SKILL_MAX}`, { fontFamily: 'Arial', fontSize: 10, fill: 0x8888aa });
    label.anchor.set(0.5, 0); label.y = 43;
    g.addChild(label);
    g.eventMode = 'static';
    g.cursor = ready ? 'pointer' : 'default';
    g.on('pointerdown', () => useSkill(i));
    skillLayer.addChild(g);
  }
}

function rebuildEnemyUI() {
  enemyLayer.removeChildren().forEach(c => c.destroy({ children: true }));
  // Rank reads at a glance, no words: gold border/heart = most HP, light =
  // least HP, red sword = hardest hitter, green sword = softest. Red border
  // always means "attacks next turn".
  const hps = enemies.map(e => e.hp), atks = enemies.map(e => e.atk);
  const maxHp = Math.max(...hps), minHp = Math.min(...hps);
  const maxAtk = Math.max(...atks), minAtk = Math.min(...atks);
  const hpSpread = maxHp !== minHp, atkSpread = maxAtk !== minAtk;
  const topHp = Math.max(...enemies.map(e => e.maxHp)); // size anchor: 0 HP -> 0.4x, this -> 1x
  const w = 96, h = 84, gap = 10;
  let x = (560 - (enemies.length * w + (enemies.length - 1) * gap)) / 2;
  for (const e of enemies) {
    const g = new PIXI.Container();
    // Card size tracks current HP: full-size at the wave's highest max HP,
    // shrinking toward 0.6x as the enemy approaches 0 HP.
    const s = 0.6 + 0.4 * Math.max(0, e.hp) / topHp;
    g.pivot.set(w / 2, h / 2); // scale around the card center, layout stays put
    g.scale.set(s);
    g.x = x + w / 2; g.y = 62 + h / 2;
    e.fx = x + w / 2; e.fy = 62 + 24; // damage floater anchor (layout coords)
    const border = e.cd <= 1 ? 0xff5555
      : hpSpread && e.hp === maxHp ? 0xffd700
      : hpSpread && e.hp === minHp ? 0xdddddd : 0x555577;
    const bg = new PIXI.Graphics();
    bg.lineStyle(2, border);
    bg.beginFill(0x2d2d44);
    bg.drawRoundedRect(0, 0, w, h, 10);
    bg.endFill();
    bg.beginFill(0xffffff, 0.07); // top gloss
    bg.drawRoundedRect(3, 3, w - 6, 26, 8);
    bg.endFill();
    bg.beginFill(0x442222).drawRoundedRect(8, h - 18, w - 16, 8, 4).endFill();
    bg.beginFill(0xee6666).drawRoundedRect(8, h - 18, (w - 16) * Math.max(0, e.hp) / e.maxHp, 8, 4).endFill();
    g.addChild(bg);
    const cd = new PIXI.Text(String(e.cd), { fontFamily: 'Arial', fontSize: 30, fontWeight: 'bold', fill: e.cd <= 1 ? 0xff6666 : 0xffffff,
      dropShadow: true, dropShadowAlpha: 0.6, dropShadowDistance: 2 });
    cd.anchor.set(0.5); cd.x = w / 2; cd.y = 26;
    g.addChild(cd);
    const hpCol = hpSpread && e.hp === maxHp ? 0xffd700 : hpSpread && e.hp === minHp ? 0xdddddd : 0xaaaacc;
    const atkCol = atkSpread && e.atk === maxAtk ? 0xff6666 : atkSpread && e.atk === minAtk ? 0x66dd66 : 0xaaaacc;
    const hpT = new PIXI.Text('♥ ' + Math.max(0, e.hp), { fontFamily: 'Arial', fontSize: 13, fontWeight: 'bold', fill: hpCol });
    hpT.anchor.set(0, 0); hpT.x = 8; hpT.y = h - 38;
    g.addChild(hpT);
    const atkT = new PIXI.Text('⚔ ' + e.atk, { fontFamily: 'Arial', fontSize: 13, fontWeight: 'bold', fill: atkCol });
    atkT.anchor.set(1, 0); atkT.x = w - 8; atkT.y = h - 38;
    g.addChild(atkT);
    enemyLayer.addChild(g);
    x += w + gap;
  }
}

function gameOver() {
  phase = 'over';
  const g = new PIXI.Container();
  const bg = new PIXI.Graphics();
  bg.beginFill(0x000000, 0.75).drawRect(0, 0, 560, 800).endFill();
  g.addChild(bg);
  const t1 = new PIXI.Text('GAME OVER', { fontFamily: 'Arial', fontSize: 42, fontWeight: 'bold', fill: 0xff5555 });
  t1.anchor.set(0.5); t1.x = 280; t1.y = 360;
  const t2 = new PIXI.Text(`You reached wave ${wave}\nClick to restart`, { fontFamily: 'Arial', fontSize: 18, fill: 0xffffff, align: 'center' });
  t2.anchor.set(0.5); t2.x = 280; t2.y = 420;
  g.addChild(t1, t2);
  g.eventMode = 'static';
  g.on('pointerdown', () => location.reload());
  app.stage.addChild(g);
}

// ---- skill bag UI (HTML panel docked at top; drag cards onto canvas slots) ----
let pickedSkill = null;
let slotHover = -1; // canvas slot highlighted as a drag target, -1 = none
const bagEl = document.getElementById('bag');
const skillListEl = document.getElementById('skillList');
const slotRowEl = document.getElementById('slotRow');

function renderBag() {
  skillListEl.innerHTML = '';
  SKILLS.forEach((s, idx) => {
    const d = document.createElement('div');
    d.className = 'skillCard' + (pickedSkill === idx ? ' picked' : '');
    const b = document.createElement('b');
    b.textContent = s.name;
    const span = document.createElement('span');
    span.textContent = typeof s.desc === 'function' ? s.desc() : s.desc;
    d.append(b, span);
    d.draggable = true;
    d.addEventListener('dragstart', e => {
      e.dataTransfer.setData('text/plain', s.id);
      e.dataTransfer.effectAllowed = 'copy';
    });
    d.addEventListener('dragend', () => { slotHover = -1; rebuildSkills(); });
    // tap-to-pick fallback (mobile / no drag)
    d.onclick = () => { pickedSkill = idx; renderBag(); renderSlotRow(); };
    skillListEl.appendChild(d);
  });
}

// Canvas slot i sits at (70 + i*105, 706); generous box covers circle + label.
function slotAt(clientX, clientY) {
  const rect = app.view.getBoundingClientRect();
  const cx = (clientX - rect.left) * 560 / rect.width;
  const cy = (clientY - rect.top) * 800 / rect.height;
  if (cy < 646 || cy > 766) return -1;
  for (let i = 0; i < NC; i++) {
    if (Math.abs(cx - (70 + i * 105)) < 52) return i;
  }
  return -1;
}

app.view.addEventListener('dragover', e => {
  e.preventDefault(); // allow drop
  const i = slotAt(e.clientX, e.clientY);
  if (i !== slotHover) { slotHover = i; rebuildSkills(); }
});
app.view.addEventListener('dragleave', () => { slotHover = -1; rebuildSkills(); });
app.view.addEventListener('drop', e => {
  e.preventDefault();
  const i = slotAt(e.clientX, e.clientY);
  const id = e.dataTransfer.getData('text/plain');
  slotHover = -1;
  if (i >= 0 && SKILLS.some(s => s.id === id)) {
    loadout[i] = id;
    if (!slotRowEl.classList.contains('hidden')) renderSlotRow();
  }
  rebuildSkills();
});

function renderSlotRow() {
  slotRowEl.classList.remove('hidden');
  slotRowEl.innerHTML = '';
  COLOR_HEX.forEach((hex, i) => {
    const btn = document.createElement('button');
    btn.style.background = '#' + hex.toString(16).padStart(6, '0');
    btn.textContent = `${i + 1}: ${SKILLS.find(s => s.id === loadout[i]).name}`;
    btn.onclick = () => {
      loadout[i] = SKILLS[pickedSkill].id;
      pickedSkill = null;
      rebuildSkills();
      closeBag();
    };
    slotRowEl.appendChild(btn);
  });
}

function closeBag() {
  bagEl.classList.add('hidden');
  pickedSkill = null;
  if (slotHover !== -1) { slotHover = -1; rebuildSkills(); }
}
document.getElementById('bagBtn').onclick = () => {
  pickedSkill = null;
  slotRowEl.classList.add('hidden');
  renderBag();
  bagEl.classList.remove('hidden');
};
document.getElementById('bagClose').onclick = closeBag;

// ---- start ----
genBoard();
spawnWave();
updateHUD();
timeLeft = TURN_TIME;
phase = 'player';
