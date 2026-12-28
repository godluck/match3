// Match-3 Tactics — turn-based match-3 vs enemy waves.
// Rendering: PixiJS on WebGL. No build step: open index.html.
//
// Turn flow: player gets 10s to chain matches (8-direction swaps, matches in
// any direction). Matched tiles stay locked on the board until the turn ends
// (timeout or a swap with no new match), then the board resolves: clear ->
// gravity -> cascade clears. Cleared tiles deal damage and charge 4 skills.
'use strict';

const ROWS = 8, COLS = 8, TS = 64, NC = 4;
const BOARD_X = 24, BOARD_Y = 160;
const TURN_TIME = 10;
const COLOR_HEX = [0xe74c3c, 0x3498db, 0x2ecc71, 0xf1c40f]; // red blue green yellow
const SKILL_MAX = 12; // tiles of a color needed to charge its skill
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
app.stage.addChild(tileLayer, enemyLayer, uiLayer);

// ---- state ----
let board = [];            // board[r][c] = { color, sprite, r, c } | null
let markedSet = new Set(); // matched tile keys waiting for resolution
let phase = 'init';        // 'player' | 'resolving' | 'over'
let sel = null;            // selected cell { r, c }
let swapping = false;
let timeLeft = TURN_TIME;
let charge = [0, 0, 0, 0];
let playerHP = 100;
let wave = 1;
let enemies = [];          // { hp, maxHp, atk, cd, maxCd }
let pendingBlast = false;  // yellow skill arms a 3x3 clear at resolution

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
  if (phase === 'player') {
    timeLeft -= step;
    if (timeLeft <= 0) { timeLeft = 0; endTurn(); }
    drawTimer();
  }
});

// ---- tiles ----
const tileTextures = COLOR_HEX.map(hex => {
  const g = new PIXI.Graphics();
  g.beginFill(hex);
  g.drawRoundedRect(2, 2, TS - 4, TS - 4, 12);
  g.endFill();
  g.beginFill(0xffffff, 0.18);
  g.drawRoundedRect(8, 8, TS - 16, 22, 8);
  g.endFill();
  return app.renderer.generateTexture(g);
});

function makeTile(color, r, c) {
  const sprite = new PIXI.Sprite(tileTextures[color]);
  sprite.eventMode = 'static';
  sprite.cursor = 'pointer';
  const tile = { color, sprite, r, c };
  sprite.tile = tile;
  sprite.on('pointerdown', () => onTileDown(tile));
  tileLayer.addChild(sprite);
  return tile;
}

// Fill without pre-existing matches (ban colors that would complete a run of 3).
function genBoard() {
  do {
    board = [];
    for (let r = 0; r < ROWS; r++) {
      board.push([]);
      for (let c = 0; c < COLS; c++) {
        const banned = new Set();
        const prevs = [[[0, -1], [0, -2]], [[-1, 0], [-2, 0]], [[-1, -1], [-2, -2]], [[-1, 1], [-2, 2]]];
        for (const [[a, b], [d, e]] of prevs) {
          const r1 = r + a, c1 = c + b, r2 = r + d, c2 = c + e;
          if (inb(r1, c1) && inb(r2, c2) && board[r1][c1] && board[r2][c2] &&
              board[r1][c1].color === board[r2][c2].color) banned.add(board[r1][c1].color);
        }
        let color;
        do { color = rnd(NC); } while (banned.has(color));
        board[r][c] = makeTile(color, r, c);
        board[r][c].sprite.x = sx(c);
        board[r][c].sprite.y = sy(r);
      }
    }
  } while (!hasMove()); // never start on a dead board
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
selBox.lineStyle(3, 0xffffff);
selBox.drawRoundedRect(0, 0, TS, TS, 12);
selBox.visible = false;
uiLayer.addChild(selBox);

function onTileDown(tile) {
  if (phase !== 'player' || swapping) return;
  const { r, c } = tile;
  if (markedSet.has(KEY(r, c))) return; // matched tiles are locked until resolution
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

async function doSwap(r1, c1, r2, c2) {
  swapping = true;
  swapCells(r1, c1, r2, c2);
  await Promise.all([
    tw(board[r1][c1].sprite, { x: sx(c1), y: sy(r1) }, 0.12),
    tw(board[r2][c2].sprite, { x: sx(c2), y: sy(r2) }, 0.12),
  ]);
  const fresh = [...findMatches()].filter(k => !markedSet.has(k));
  if (fresh.length === 0) {
    // No new match: swap back and the turn ends.
    swapCells(r1, c1, r2, c2);
    await Promise.all([
      tw(board[r1][c1].sprite, { x: sx(c1), y: sy(r1) }, 0.12),
      tw(board[r2][c2].sprite, { x: sx(c2), y: sy(r2) }, 0.12),
    ]);
    swapping = false;
    endTurn();
    return;
  }
  for (const k of fresh) {
    markedSet.add(k);
    const t = board[Math.floor(k / COLS)][k % COLS];
    t.sprite.alpha = 0.55; // locked, waiting for resolution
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
  const gained = [0, 0, 0, 0];
  if (pendingBlast) { pendingBlast = false; markBlast(); }
  while (markedSet.size > 0) {
    const keys = [...markedSet];
    markedSet.clear();
    await Promise.all(keys.map(k => {
      const t = board[Math.floor(k / COLS)][k % COLS];
      gained[t.color]++;
      board[t.r][t.c] = null;
      return tw(t.sprite, { alpha: 0, sx: 0.2, sy: 0.2 }, 0.15)
        .then(() => t.sprite.destroy());
    }));
    applyGravity();
    await animateFall();
    for (const k of findMatches()) {
      markedSet.add(k);
      board[Math.floor(k / COLS)][k % COLS].sprite.alpha = 0.55;
    }
    if (markedSet.size > 0) await wait(0.2); // let the player see the cascade
  }
  for (let i = 0; i < NC; i++) charge[i] = Math.min(SKILL_MAX, charge[i] + gained[i]);
  dealDamage(gained.reduce((a, b) => a + b, 0));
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
    let spawn = 0;
    for (let r = write; r >= 0; r--) {
      const t = makeTile(rnd(NC), r, c);
      t.sprite.x = sx(c);
      t.sprite.y = BOARD_Y - ++spawn * TS; // drop in from above
      board[r][c] = t;
    }
  }
}

function animateFall() {
  const jobs = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const s = board[r][c].sprite;
    const ty = sy(r);
    if (s.y !== ty) {
      const cells = Math.abs(ty - s.y) / TS;
      jobs.push(tw(s, { y: ty }, Math.min(0.35, 0.08 + cells * 0.04)));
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
  const n = Math.min(2 + Math.floor((wave - 1) / 2), 5);
  enemies = [];
  for (let i = 0; i < n; i++) {
    const hp = 16 + wave * 6 + i * 4;
    enemies.push({ hp, maxHp: hp, atk: 4 + wave, cd: 2 + (i % 2), maxCd: 2 + (i % 2) });
  }
  rebuildEnemyUI();
}

async function enemyPhase() {
  if (phase === 'over') return;
  let hit = 0;
  for (const e of enemies) {
    e.cd--;
    if (e.cd <= 0) { hit += e.atk; e.cd = e.maxCd; }
  }
  if (hit > 0) {
    playerHP -= hit;
    flash.alpha = 0.3;
    tw(flash, { alpha: 0 }, 0.4);
  }
  rebuildEnemyUI();
  updateHUD();
  if (playerHP <= 0) { gameOver(); return; }
  timeLeft = TURN_TIME;
  phase = 'player';
}

// ---- skills (keys 1-4, charged by clearing tiles of that color) ----
function useSkill(i) {
  if (charge[i] < SKILL_MAX || phase === 'over' || phase === 'init') return;
  if (i === 3 && phase !== 'player') return; // blast needs a live board turn
  charge[i] = 0;
  if (i === 0) { enemies.forEach(e => { e.hp -= 15; }); checkEnemies(); }
  if (i === 1) { enemies.forEach(e => { e.cd = Math.min(9, e.cd + 2); }); rebuildEnemyUI(); }
  if (i === 2) { playerHP = Math.min(100, playerHP + 25); }
  if (i === 3) { pendingBlast = true; endTurn(); }
  updateHUD();
}
window.addEventListener('keydown', e => {
  const i = '1234'.indexOf(e.key);
  if (i >= 0) useSkill(i);
});

// ---- HUD ----
const hpBar = new PIXI.Graphics();
const hpText = new PIXI.Text('', { fontFamily: 'Arial', fontSize: 14, fill: 0xffffff });
const waveText = new PIXI.Text('', { fontFamily: 'Arial', fontSize: 14, fill: 0xffffff });
const timerBar = new PIXI.Graphics();
const timeText = new PIXI.Text('', { fontFamily: 'Arial', fontSize: 14, fill: 0xffffff });
const skillLayer = new PIXI.Container();
hpText.x = 12; hpText.y = 12;
waveText.anchor.set(1, 0); waveText.x = 548; waveText.y = 12;
timeText.x = 470; timeText.y = 34;
uiLayer.addChild(hpBar, hpText, waveText, timerBar, timeText, skillLayer);

const flash = new PIXI.Graphics();
flash.beginFill(0xff2222).drawRect(0, 0, 560, 800).endFill();
flash.alpha = 0;
app.stage.addChild(flash);

function updateHUD() {
  hpBar.clear();
  hpBar.beginFill(0x442222).drawRect(12, 34, 220, 10).endFill();
  hpBar.beginFill(0x66dd66).drawRect(12, 34, 220 * Math.max(0, playerHP) / 100, 10).endFill();
  hpText.text = `HP ${Math.max(0, playerHP)}`;
  waveText.text = `Wave ${wave}`;
  rebuildSkills();
}

function drawTimer() {
  timerBar.clear();
  timerBar.beginFill(0x333355).drawRect(12, 48, 440, 8).endFill();
  timerBar.beginFill(0xf1c40f).drawRect(12, 48, 440 * timeLeft / TURN_TIME, 8).endFill();
  timeText.text = phase === 'player' ? timeLeft.toFixed(1) + 's' : '';
}

const SKILL_NAMES = ['DMG', 'DLY', 'HEAL', '3x3'];
function rebuildSkills() {
  skillLayer.removeChildren().forEach(c => c.destroy({ children: true }));
  for (let i = 0; i < NC; i++) {
    const ready = charge[i] >= SKILL_MAX;
    const g = new PIXI.Container();
    g.x = 80 + i * 140; g.y = 716;
    const bg = new PIXI.Graphics();
    bg.lineStyle(ready ? 3 : 1, ready ? 0xffffff : 0x555577);
    bg.beginFill(COLOR_HEX[i], ready ? 1 : 0.3);
    bg.drawCircle(0, 0, 26);
    bg.endFill();
    g.addChild(bg);
    const key = new PIXI.Text(String(i + 1), { fontFamily: 'Arial', fontSize: 20, fontWeight: 'bold', fill: 0xffffff });
    key.anchor.set(0.5);
    g.addChild(key);
    const label = new PIXI.Text(
      ready ? SKILL_NAMES[i] : `${charge[i]}/${SKILL_MAX}`,
      { fontFamily: 'Arial', fontSize: 11, fill: ready ? 0xffffff : 0x8888aa });
    label.anchor.set(0.5, 0); label.y = 32;
    g.addChild(label);
    g.eventMode = 'static';
    g.cursor = ready ? 'pointer' : 'default';
    g.on('pointerdown', () => useSkill(i));
    skillLayer.addChild(g);
  }
}

function rebuildEnemyUI() {
  enemyLayer.removeChildren().forEach(c => c.destroy({ children: true }));
  const w = 96, h = 84, gap = 10;
  let x = (560 - (enemies.length * w + (enemies.length - 1) * gap)) / 2;
  for (const e of enemies) {
    const g = new PIXI.Container();
    g.x = x; g.y = 62;
    const bg = new PIXI.Graphics();
    bg.lineStyle(2, e.cd <= 1 ? 0xff5555 : 0x555577);
    bg.beginFill(0x2d2d44);
    bg.drawRoundedRect(0, 0, w, h, 10);
    bg.endFill();
    bg.beginFill(0x442222).drawRect(8, h - 18, w - 16, 8).endFill();
    bg.beginFill(0xee6666).drawRect(8, h - 18, (w - 16) * Math.max(0, e.hp) / e.maxHp, 8).endFill();
    g.addChild(bg);
    const cd = new PIXI.Text(String(e.cd), { fontFamily: 'Arial', fontSize: 30, fontWeight: 'bold', fill: e.cd <= 1 ? 0xff6666 : 0xffffff });
    cd.anchor.set(0.5); cd.x = w / 2; cd.y = 26;
    g.addChild(cd);
    const info = new PIXI.Text(`HP ${Math.max(0, e.hp)}  ATK ${e.atk}`, { fontFamily: 'Arial', fontSize: 11, fill: 0xaaaacc });
    info.anchor.set(0.5, 0); info.x = w / 2; info.y = 48;
    g.addChild(info);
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

// ---- start ----
genBoard();
spawnWave();
updateHUD();
timeLeft = TURN_TIME;
phase = 'player';
