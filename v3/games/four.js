import { again, BOT } from './kit.js';
// Four in a row: two players, or one against the TV. Everybody else plays the winner.
const COLS = 7, ROWS = 6;
const line = (b, who) => { for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) for (const [x, y] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { const s = [0, 1, 2, 3].map(k => [c + x * k, r + y * k]); if (s.every(([i, j]) => i < COLS && j >= 0 && j < ROWS && b[i][j] === who)) return s; } return null; };
export default function four(host) {
  let seats, board, turn, phase, won, drops, think, first = 0, stay = null; const wins = new Map();
  const open = (b = board) => [3, 2, 4, 1, 5, 0, 6].filter(c => b[c].length < ROWS);
  function start() {
    const p = host.players, keep = p.find(x => x.id === stay), rest = p.filter(x => x !== keep); // the winner stays, the next person gets a go
    if (rest.length > 1 && start.last) rest.sort((a, b) => (a.id === start.last) - (b.id === start.last));
    seats = [keep || rest.shift() || BOT, rest.shift() || BOT]; if (seats[0].color === seats[1].color) seats[1] = { ...seats[1], color: '#f4f4f5' };
    board = Array.from({ length: COLS }, () => []); turn = first = 1 - first; phase = 'play'; won = null; drops = []; think = 1; pads();
  }
  const pads = () => host.padAll(p => { const i = seats.findIndex(s => s.id === p.id); return i < 0 ? { type: 'wait', title: 'You play the next one', text: `${seats[0].name} against ${seats[1].name}`, btn: [{ id: 'exit', l: 'Stop the game' }] } : { type: 'cols', title: turn === i ? 'Your turn' : `${seats[turn].name} is thinking`, on: turn === i, full: board.map(c => c.length >= ROWS), color: p.color, move: board.flat().length }; });
  function drop(c) {
    if (phase !== 'play' || !(c >= 0 && c < COLS) || board[c].length >= ROWS) return; board[c].push(turn); drops.push({ c, r: board[c].length - 1, y: -1.2, v: 0 }); host.beep(330 - board[c].length * 20, .1, 'triangle', .14);
    won = line(board, turn); if (won || !open().length) { phase = 'over'; const w = won && seats[turn]; if (w) { wins.set(w.id, (wins.get(w.id) || 0) + 1); stay = w.bot ? null : w.id; start.last = seats[1 - turn].id; [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => host.beep(f, .15, 'triangle', .14), 300 + i * 90)); } host.padAll({ ...again, title: w ? `${w.name} wins` : 'A draw' }); return; }
    turn = 1 - turn; think = .9 + Math.random() * .5; pads();
  }
  function choose() { // win if possible, block if needed, and never hand over the square above
    const me = turn, you = 1 - turn, tryit = (c, w) => { board[c].push(w); const ok = !!line(board, w); board[c].pop(); return ok; }, all = open(); let c = all.find(c => tryit(c, me)) ?? all.find(c => tryit(c, you)); if (c != null) return c;
    const safe = all.filter(c => { board[c].push(me); const bad = board[c].length < ROWS && tryit(c, you); board[c].pop(); return !bad; }), from = safe.length ? safe : all; return from[Math.min(from.length - 1, Math.random() * 2.4 | 0)];
  }
  start();
  return {
    frame(dt) {
      const { g, W, H } = host; if (phase === 'play' && seats[turn].bot && (think -= dt) <= 0) drop(choose());
      const k = Math.min((H - 190) / ROWS, 116), x0 = W / 2 - k * COLS / 2, y0 = 118; host.clear('#0b0b0e');
      seats.forEach((s, i) => { const on = phase === 'play' && turn === i, x = i ? W - 40 : 96; host.disc(i ? x - 16 : x + 16, 54, on ? 18 : 12, s.color); host.text(s.name, i ? x - 50 : x + 50, 55, 32, on ? '#f4f4f5' : '#9a9aa3', i ? 'right' : 'left'); host.text(wins.get(s.id) || 0, W / 2 + (i ? 50 : -50), 55, 44, s.color); });
      g.save(); g.beginPath(); g.rect(x0, y0, k * COLS, k * ROWS); g.clip(); host.box(x0, y0, k * COLS, k * ROWS, 26, '#1f4fb8');
      for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) { const cx = x0 + (c + .5) * k, ry = ROWS - 1 - r, who = board[c][r]; host.disc(cx, y0 + (ry + .5) * k, k * .4, '#0b0b0e'); if (who == null) continue; const d = drops.find(d => d.c === c && d.r === r); let y = ry; if (d) { d.v += 42 * dt; d.y = Math.min(ry, d.y + d.v * dt); y = d.y; if (d.y >= ry) drops.splice(drops.indexOf(d), 1); } const hit = won?.some(([i, j]) => i === c && j === r); g.globalAlpha = won && !hit ? .35 : 1; host.disc(cx, y0 + (y + .5) * k, k * .4, seats[who].color); if (hit) host.disc(cx, y0 + (y + .5) * k, k * .16, '#0b0b0e'); g.globalAlpha = 1; }
      g.restore(); for (let c = 0; c < COLS; c++) host.text(c + 1, x0 + (c + .5) * k, y0 + k * ROWS + 26, 24, '#9a9aa3');
      if (phase === 'over') host.text(won ? `${seats[turn].name} wins` : 'A draw', W / 2, 100, 30, won ? seats[turn].color : '#f4f4f5');
    },
    join(p) { const i = seats.findIndex(s => s.bot); if (phase === 'play' && i >= 0 && !seats.some(s => s.id === p.id)) { seats[i] = p; } phase === 'play' ? pads() : host.pad(p.id, { ...again, title: 'Ready for the next one' }); },
    left(p) { const i = seats.findIndex(s => s.id === p.id); if (i >= 0) { seats[i] = { ...BOT, color: seats[i].color }; if (phase === 'play') pads(); } },
    input(p, m) { if (m.b === 'exit') return host.api.exit(); if (m.b === 'again') { if (phase === 'over') start(); return; } if (seats[turn].id === p.id && m.move === board.flat().length) drop(m.col); },
    key(k) { if (phase === 'over' && k === 'ok') start(); },
  };
}
