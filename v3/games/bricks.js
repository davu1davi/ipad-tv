import { again, rnd } from './kit.js';
// Everyone on the same side: keep the ball up and clear the wall. One bat each.
const C = ['#ff5d5d', '#ff8a3c', '#ffc53d', '#3dd68c', '#4da3ff', '#a78bfa'], R = 13;
export default function bricks(host) {
  let bats, balls, wall, level, lives, score, phase, wait, best = 0, bits = [];
  const width = () => [0, 230, 180, 150, 130][Math.min(4, bats.length)] || 130, floor = () => host.H - 64, count = () => host.players.length > 2 ? 2 : 1;
  function build() {
    const cols = 12, rows = Math.min(7, 3 + level), w = (host.W - 80) / cols; wall = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (level % 3 !== 2 || (r + c) % 2 || r < 1) wall.push({ x: 40 + c * w + 4, y: 110 + r * 38, w: w - 8, h: 30, c: C[r % C.length], hard: level > 2 && r === 0 ? 2 : 1 });
    serve();
  }
  function serve() { balls = Array.from({ length: count() }, (_, i) => ({ x: host.W / 2 + (i ? 80 : 0), y: host.H * .62, vx: rnd(-160, 160), vy: -(390 + level * 35) })); wait = 1.3; phase = 'play'; }
  function pads() { host.padAll(p => ({ type: 'area', title: 'Slide left and right', color: p.color })); }
  function seats() { const was = bats || []; bats = host.players.slice(0, 4).map((who, i, a) => was.find(b => b.who.id === who.id) || { who, x: host.W * (i + 1) / (a.length + 1), tx: host.W * (i + 1) / (a.length + 1) }); }
  function start() { level = 1; lives = 3; score = 0; seats(); build(); pads(); }
  function lose() { if (--lives > 0) { host.beep(200, .4, 'sawtooth', .1, 80); return serve(); } phase = 'over'; best = Math.max(best, score); host.beep(300, .7, 'sawtooth', .1, 60); host.padAll({ ...again, title: `${score} points`, text: `You reached wall ${level}` }); }
  start();
  return {
    frame(dt) {
      const { g, W, H } = host, bw = width(), y0 = floor();
      for (const b of bats) b.x += (Math.max(bw / 2 + 20, Math.min(W - bw / 2 - 20, b.tx)) - b.x) * (1 - Math.pow(.0000001, dt * 2));
      if (phase === 'play' && bats.length) {
        if (wait > 0) wait -= dt;
        else for (let n = 0; n < 4; n++) for (const b of balls) {
          const d = dt / 4; b.x += b.vx * d; b.y += b.vy * d;
          if (b.x < 20 + R && b.vx < 0 || b.x > W - 20 - R && b.vx > 0) { b.vx *= -1; host.beep(260, .04, 'triangle', .07); } if (b.y < 88 + R && b.vy < 0) b.vy *= -1;
          for (const s of bats) if (b.vy > 0 && b.y > y0 - R && b.y < y0 + 16 && Math.abs(b.x - s.x) < bw / 2 + R) { const sp = Math.min(860, Math.hypot(b.vx, b.vy) * 1.02), a = (b.x - s.x) / (bw / 2 + R) * 1.05; b.vx = Math.sin(a) * sp; b.vy = -Math.cos(a) * sp; s.hit = .15; host.beep(440, .06, 'triangle', .12); break; }
          const k = wall.findIndex(w => b.x > w.x - R && b.x < w.x + w.w + R && b.y > w.y - R && b.y < w.y + w.h + R);
          if (k >= 0) { const w = wall[k], side = Math.min(Math.abs(b.x - w.x), Math.abs(b.x - w.x - w.w)) < Math.min(Math.abs(b.y - w.y), Math.abs(b.y - w.y - w.h)); if (side) b.vx = Math.abs(b.vx) * (b.x < w.x + w.w / 2 ? -1 : 1); else b.vy = Math.abs(b.vy) * (b.y < w.y + w.h / 2 ? -1 : 1); host.beep(560 + (400 - w.y), .05, 'square', .05); if (!--w.hard) { wall.splice(k, 1); score += 10 * level; for (let i = 0; i < 7; i++) bits.push({ x: b.x, y: b.y, vx: rnd(-220, 220), vy: rnd(-260, 60), t: .6, c: w.c }); } }
        }
        balls = balls.filter(b => b.y < H + 30); if (!balls.length) lose();
        else if (!wall.length) { level++; [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => host.beep(f, .14, 'triangle', .14), i * 80)); build(); }
      }
      host.clear('#0b0b0e'); host.text(`Wall ${level}`, 96, 46, 28, '#9a9aa3', 'left'); host.text(score, W / 2, 46, 44); for (let i = 0; i < lives; i++) host.disc(W - 52 - i * 34, 46, 10, '#ff5d5d');
      for (const w of wall) host.box(w.x, w.y, w.w, w.h, 8, w.hard > 1 ? '#f4f4f5' : w.c);
      bits = bits.filter(b => (b.t -= dt) > 0); for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 700 * dt; g.globalAlpha = b.t / .6; g.fillStyle = b.c; g.fillRect(b.x - 5, b.y - 5, 10, 10); } g.globalAlpha = 1;
      for (const s of bats) { s.hit = Math.max(0, (s.hit || 0) - dt); host.box(s.x - bw / 2, y0 + s.hit * 40, bw, 20, 10, s.who.color); if (bats.length > 1) host.text(s.who.name, s.x, y0 + 42, 18, '#9a9aa3'); }
      for (const b of balls) host.disc(b.x, b.y, R, '#ffffff');
      if (!bats.length) host.text('Connect a phone to play', W / 2, H / 2, 40);
      if (phase === 'over') { host.box(W / 2 - 330, H / 2 - 100, 660, 200, 30, '#ffc53d'); host.text(`${score} points`, W / 2, H / 2 - 22, 60, '#0b0b0e'); host.text(score >= best ? 'Best so far' : `Best so far: ${best}`, W / 2, H / 2 + 48, 28, '#0b0b0e'); }
    },
    resize() { if (phase === 'play') { const left = wall.length; build(); wall.splice(left); } },
    join(p) { if (phase === 'over') return host.pad(p.id, { ...again, title: `${score} points` }); seats(); pads(); }, left() { seats(); },
    input(p, m) { if (m.b === 'exit') return host.api.exit(); if (m.b === 'again') { if (phase === 'over') start(); return; } const b = bats.find(b => b.who.id === p.id); if (b && m.x >= 0 && m.x <= 1) b.tx = 20 + m.x * (host.W - 40); },
    key(k) { if (phase === 'over' && k === 'ok') start(); },
  };
}
