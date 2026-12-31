import { again, BOT, PLAYER } from './trailbots.js';
const S = 10, STEP = .034, WIN = 5;
const D = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
export default function trails(host) {
  let riders, grid, cols, rows, phase, timer, acc, fresh = [], sparks = [];
  const top = 80; const score = new Map();
  function lineup() {
    const real = host.players.slice(0, 4), out = real.map(p => ({ who: p }));
    while (out.length < Math.max(3, real.length)) out.push({ who: { ...BOT, id: 'bot' + out.length, name: PLAYER[out.length].name, color: PLAYER[out.length].color } });
    return out;
  }
  function round() {
    cols = host.W / S | 0; rows = (host.H - top) / S | 0; grid = new Uint8Array(cols * rows); riders = lineup(); acc = 0; sparks = [];
    const spots = [[.18, .5, 'right'], [.82, .5, 'left'], [.5, .15, 'down'], [.5, .85, 'up']];
    riders.forEach((r, i) => { const [x, y, d] = spots[i]; Object.assign(r, { x: cols * x | 0, y: rows * y | 0, dir: d, turns: [], alive: true }); });
    phase = 'ready'; timer = 2.1; paint(true);
    host.padAll(p => riders.some(r => r.who.id === p.id) ? { type: 'swipe', title: 'Swipe to turn', color: p.color } : { type: 'wait', title: 'You ride in the next round' });
  }
  const free = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows && !grid[y * cols + x];
  const opposite = (a, b) => D[a][0] === -D[b][0] && D[a][1] === -D[b][1];
  function run(r, d) { let n = 0, [dx, dy] = D[d], x = r.x + dx, y = r.y + dy; while (n < 60 && free(x, y)) { n++; x += dx; y += dy; } return n; }
  function think(r) {
    const ahead = run(r, r.dir);
    if (ahead > 5 && Math.random() > .025) return;
    const pick = Object.keys(D).filter(d => d !== r.dir && !opposite(d, r.dir)).map(d => [run(r, d) + Math.random() * 6, d]).sort((a, b) => b[0] - a[0])[0];
    if (pick[0] > ahead) r.dir = pick[1];
  }
  function step() {
    const heads = [];
    riders.forEach((r, i) => {
      if (!r.alive) return;
      if (r.who.bot) think(r); else while (r.turns.length) { const d = r.turns.shift(); if (d !== r.dir && !opposite(d, r.dir)) { r.dir = d; break; } }
      grid[r.y * cols + r.x] = i + 1; r.x += D[r.dir][0]; r.y += D[r.dir][1]; heads.push(r);
    });
    for (const r of heads) if (!free(r.x, r.y) || heads.some(o => o !== r && o.x === r.x && o.y === r.y)) crash(r);
    for (const r of heads) if (r.alive) fresh.push(r.x, r.y, r.who.color);
    const left = riders.filter(r => r.alive);
    if (left.length <= 1) {
      const w = left[0]; if (w) score.set(w.who.id, (score.get(w.who.id) || 0) + 1);
      phase = 'won'; timer = 2.2; riders.last = w;
      if (w && score.get(w.who.id) >= WIN) { phase = 'over'; host.padAll({ ...again, title: `${w.who.name} takes it` }); }
    }
  }
  function crash(r) { r.alive = false; host.beep(260, .35, 'sawtooth', .12, 40); for (let i = 0; i < 26; i++) sparks.push({ x: r.x * S, y: r.y * S + top, a: Math.random() * 7, v: 80 + Math.random() * 300, t: .7, c: r.who.color }); }
  function paint(all) { // only the new squares are drawn, which keeps this very light
    const g = host.g;
    if (all) {
      host.clear('#0b0b0e'); host.box(0, top, host.W, host.H - top, 0, '#060608');
      g.fillStyle = '#1b1b20'; for (let x = 0; x < host.W; x += S * 8) g.fillRect(x, top, 1, host.H); for (let y = top; y < host.H; y += S * 8) g.fillRect(0, y, host.W, 1);
      grid.forEach((v, i) => { if (v) { g.fillStyle = riders[v - 1].who.color; g.fillRect((i % cols) * S, (i / cols | 0) * S + top, S, S); } });
      riders.forEach((r, i) => { const x = 96 + i * 290; host.disc(x + 8, 40, 11, r.who.color); host.text(r.who.name, x + 32, 41, 22, '#f4f4f5', 'left'); for (let n = 0; n < WIN; n++) host.disc(x + 40 + g.measureText(r.who.name).width + 14 + n * 17, 41, 6, n < (score.get(r.who.id) || 0) ? r.who.color : '#303038'); });
    }
    for (let i = 0; i < fresh.length; i += 3) { g.fillStyle = fresh[i + 2]; g.fillRect(fresh[i] * S, fresh[i + 1] * S + top, S, S); }
    fresh = [];
  }
  round();
  return {
    frame(dt) {
      if (phase === 'ready') {
        timer -= dt; paint(true);
        riders.forEach(r => { host.disc(r.x * S + 5, r.y * S + top + 5, 13, r.who.color); host.text(r.who.name, r.x * S, r.y * S + top - 32, 20, r.who.color); });
        host.text(Math.ceil(timer / .7), host.W / 2, host.H / 2 + 30, 170, '#f4f4f5');
        if (timer <= 0) { phase = 'go'; host.beep(880, .2, 'triangle', .14); paint(true); }
      } else if (phase === 'go') { acc += dt; while (acc > STEP && phase === 'go') { acc -= STEP; step(); } paint(false); if (sparks.length) { paint(true); fly(dt); } }
      else { timer -= dt; paint(true); fly(dt); const w = riders.last; host.text(w ? (phase === 'over' ? `${w.who.name} wins the match` : `${w.who.name} survives`) : 'Nobody made it', host.W / 2, host.H / 2 + 30, 60, w ? w.who.color : '#f4f4f5'); if (phase === 'won' && timer <= 0) round(); }
      function fly(dt) { sparks = sparks.filter(s => (s.t -= dt) > 0); for (const s of sparks) { s.x += Math.cos(s.a) * s.v * dt; s.y += Math.sin(s.a) * s.v * dt; host.g.globalAlpha = s.t; host.disc(s.x, s.y, 6, s.c); } host.g.globalAlpha = 1; }
    },
    resize() { round(); }, 
    join(p) { if (!riders.some(r => r.who.id === p.id)) phase === 'ready' ? round() : host.pad(p.id, { type: 'wait', title: 'You ride in the next round' }); },
    left(p) { const r = riders.find(r => r.who.id === p.id); if (r) r.who = { ...r.who, bot: true }; },
    input(p, m) {
      if (m.b === 'exit') return host.api.exit(); if (m.b === 'again') { if (phase === 'over') { score.clear(); round(); } return; }
      const r = riders.find(r => r.who.id === p.id); if (r && D[m.d] && r.turns.length < 3) r.turns.push(m.d);
    },
    key(k, p) { if (phase === 'over' && k === 'ok') { score.clear(); round(); } else this.input(p, { d: k }); },
  };
}
