// sim.js — tuning simulator for Match-3 Tactics. Mirrors game.js board rules
// (8-dir swaps, matches in all 4 axis/diagonal directions, cascade resolution)
// with no rendering, to measure how many tiles a turn clears on average.
// Usage: node sim.js [turnsPerSetting]
'use strict';

const ROWS = 8, COLS = 8;
let NC = 4;              // tile colors, from argv
let SAFE_REFILL = true;  // match-free refill vs pure random, from argv
const inb = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS;
const rnd = n => Math.floor(Math.random() * n);
const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
const KEY = (r, c) => r * COLS + c;

function gen() {
  const b = [];
  for (let r = 0; r < ROWS; r++) {
    b.push([]);
    for (let c = 0; c < COLS; c++) {
      const banned = new Set();
      const prevs = [[[0, -1], [0, -2]], [[-1, 0], [-2, 0]], [[-1, -1], [-2, -2]], [[-1, 1], [-2, 2]]];
      for (const [[a, bb], [d, e]] of prevs) {
        const r1 = r + a, c1 = c + bb, r2 = r + d, c2 = c + e;
        if (inb(r1, c1) && inb(r2, c2) && b[r1][c1] === b[r2][c2]) banned.add(b[r1][c1]);
      }
      let v;
      do { v = rnd(NC); } while (banned.has(v));
      b[r][c] = v;
    }
  }
  return b;
}

function findMatches(b) {
  const out = new Set();
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const v = b[r][c];
    if (v < 0) continue;
    for (const [dr, dc] of DIRS) {
      const pr = r - dr, pc = c - dc;
      if (inb(pr, pc) && b[pr][pc] === v) continue; // mid-run
      let len = 0;
      while (inb(r + dr * len, c + dc * len) && b[r + dr * len][c + dc * len] === v) len++;
      if (len >= 3) for (let i = 0; i < len; i++) out.add(KEY(r + dr * i, c + dc * i));
    }
  }
  return out;
}

// A swap can only create runs through the two swapped cells, so checking
// locally is exact and much faster than a full board scan per candidate.
function matchThrough(b, r, c) {
  const v = b[r][c];
  for (const [dr, dc] of DIRS) {
    let len = 1;
    for (let i = 1; inb(r + dr * i, c + dc * i) && b[r + dr * i][c + dc * i] === v; i++) len++;
    for (let i = 1; inb(r - dr * i, c - dc * i) && b[r - dr * i][c - dc * i] === v; i++) len++;
    if (len >= 3) return true;
  }
  return false;
}

function validMoves(b, marked) {
  const out = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (marked.has(KEY(r, c))) continue;
    for (const [dr, dc] of DIRS) {
      const r2 = r + dr, c2 = c + dc;
      if (!inb(r2, c2) || marked.has(KEY(r2, c2))) continue;
      [b[r][c], b[r2][c2]] = [b[r2][c2], b[r][c]];
      const ok = matchThrough(b, r, c) || matchThrough(b, r2, c2);
      [b[r][c], b[r2][c2]] = [b[r2][c2], b[r][c]];
      if (ok) out.push([r, c, r2, c2]);
    }
  }
  return out;
}

// Would placing color v at (r,c) create a run of 3 through (r,c) in any of the
// 4 match directions? Unplaced cells (-1) stop the count; they are checked when
// filled later. Used to refill match-free tiles, which keeps cascades bounded:
// with 4 colors + diagonal matches, pure random refill self-clears ~7 boards
// per turn (measured), making damage pure luck.
function createsMatch(b, r, c, v) {
  for (const [dr, dc] of DIRS) {
    let len = 1;
    for (let i = 1; inb(r + dr * i, c + dc * i) && b[r + dr * i][c + dc * i] === v; i++) len++;
    for (let i = 1; inb(r - dr * i, c - dc * i) && b[r - dr * i][c - dc * i] === v; i++) len++;
    if (len >= 3) return true;
  }
  return false;
}

function resolveBoard(b, marked) {
  let total = 0, cascade = 0, rounds = 0, first = true;
  while (marked.size > 0) {
    rounds++;
    for (const k of marked) {
      b[Math.floor(k / COLS)][k % COLS] = -1;
      total++;
      if (!first) cascade++;
    }
    first = false;
    for (let c = 0; c < COLS; c++) {
      let write = ROWS - 1;
      for (let r = ROWS - 1; r >= 0; r--) {
        if (b[r][c] >= 0) {
          if (write !== r) { b[write][c] = b[r][c]; b[r][c] = -1; }
          write--;
        }
      }
    }
    // Refill: safe = match-free tiles (fallback: any color if all would match).
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (b[r][c] < 0) {
        if (!SAFE_REFILL) { b[r][c] = rnd(NC); continue; }
        const ok = [];
        for (let v = 0; v < NC; v++) if (!createsMatch(b, r, c, v)) ok.push(v);
        b[r][c] = ok.length > 0 ? ok[rnd(ok.length)] : rnd(NC);
      }
    }
    marked = findMatches(b);
  }
  return { total, cascade, rounds };
}

function shuffle(b) {
  const vals = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) vals.push(b[r][c]);
  for (let t = 0; t < 200; t++) {
    for (let i = vals.length - 1; i > 0; i--) {
      const j = rnd(i + 1);
      [vals[i], vals[j]] = [vals[j], vals[i]];
    }
    let i = 0;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) b[r][c] = vals[i++];
    if (findMatches(b).size === 0 && validMoves(b, new Set()).length > 0) return;
  }
}

const TURNS = +process.argv[2] || 5000;
NC = +process.argv[3] || 4;
SAFE_REFILL = (process.argv[4] || 'safe') === 'safe';
console.log(`config: ${NC} colors, ${SAFE_REFILL ? 'match-free' : 'RANDOM'} refill, ${TURNS} turns/setting (random move choice = lower bound)`);
for (const M of [1, 2, 3, 4, 5, 6]) {
  const b = gen();
  let sumT = 0, sumC = 0, sumR = 0, dead = 0, sumOpen = 0;
  const totals = [];
  for (let t = 0; t < TURNS; t++) {
    const open = validMoves(b, new Set()).length;
    if (open === 0) { shuffle(b); dead++; }
    sumOpen += open;
    const marked = new Set();
    for (let m = 0; m < M; m++) {
      const moves = validMoves(b, marked);
      if (moves.length === 0) break;
      const [r1, c1, r2, c2] = moves[rnd(moves.length)];
      [b[r1][c1], b[r2][c2]] = [b[r2][c2], b[r1][c1]];
      for (const k of findMatches(b)) marked.add(k);
    }
    const s = resolveBoard(b, marked);
    sumT += s.total; sumC += s.cascade; sumR += s.rounds;
    // Game damage model: player-marked tiles deal 1, cascade tiles deal 0.5.
    totals.push(s.total - s.cascade + Math.ceil(s.cascade / 2));
  }
  totals.sort((x, y) => x - y);
  const p = q => totals[Math.floor(q * (totals.length - 1))];
  const avg = totals.reduce((a, v) => a + v, 0) / TURNS;
  console.log(
    `moves/turn=${M}  avgTotal=${(sumT / TURNS).toFixed(1)}  avgCascade=${(sumC / TURNS).toFixed(1)}` +
    `  avgRounds=${(sumR / TURNS).toFixed(2)}  dmgAvg=${avg.toFixed(1)} dmgP50=${p(0.5)} dmgP90=${p(0.9)}` +
    `  openMoves=${(sumOpen / TURNS).toFixed(0)}  deadBoards=${dead}`);
}
