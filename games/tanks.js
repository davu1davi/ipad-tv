import { again, BOT, PLAYER } from './trailbots.js';
const R = 25, WIN = 7;
export default function tanks(host) {
  let tanks, shots, walls, booms, phase, winner; const top = 76;
  const h = () => host.H - top;
  function map() {
    const W = host.W, H = h(), u = 40;
    return [[W * .5 - u / 2, H * .3, u, H * .4], [W * .2, H * .22, u * 4, u], [W * .8 - u * 4, H * .78 - u, u * 4, u], [W * .2, H * .78 - u, u, u * 3 > H * .2 ? H * .18 : u * 3], [W * .8 - u, H * .22 - u, u, u * 3], [W * .32, H * .48, u * 2.500, u], [W * .68 - u * 2.500, H * .48, u * 2.500, u]].map(([x, y, w, k]) => ({ x, y: y + top, w, h: k }));
  }
  const hit = (x, y, r) => x < r || y < top + r || x > host.W - r || y > host.H - r || walls.some(w => x > w.x - r && x < w.x + w.w + r && y > w.y - r && y < w.y + w.h + r);
  function spot() { let best = null; for (let i = 0; i < 40; i++) { const x = 60 + Math.random() * (host.W - 120), y = top + 60 + Math.random() * (h() - 120); if (hit(x, y, R + 8)) continue; const d = Math.min(9999, ...(tanks || []).filter(t => t.alive).map(t => Math.hypot(t.x - x, t.y - y))); if (!best || d > best.d) best = { x, y, d }; } return best || { x: 80, y: top + 80 }; }
  const make = who => ({ who, ...spot(), a: Math.random() * 6, mx: 0, my: 0, cool: 0, alive: true, safe: 1.500, kills: 0, plan: 0, tread: 0 });
  function reset() {
    walls = map(); shots = []; booms = []; tanks = []; phase = 'play'; winner = null;
    for (const p of host.players.slice(0, 6)) tanks.push(make(p));
    for (let i = tanks.length; i < 3; i++) tanks.push(make({ ...BOT, id: 'bot' + i, ...PLAYER[i] }));
    pads();
  }
  const pads = () => host.padAll(p => ({ type: 'stick', title: 'Drive and fire', fire: 'Fire', color: p.color }));
  function fire(t) { if (!t.alive || t.cool > 0 || phase !== 'play') return; t.cool = .42; t.safe = 0; shots.push({ x: t.x + Math.cos(t.a) * (R + 10), y: t.y + Math.sin(t.a) * (R + 10), vx: Math.cos(t.a) * 560, vy: Math.sin(t.a) * 560, by: t, left: 2, t: 2.400 }); host.beep(520, .1, 'square', .07, 120); }
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 18); for (let i = 1; i < n; i++) if (hit(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, 7)) return false; return true; };
  function drive(t, dt) {
    t.plan -= dt; const foe = tanks.filter(o => o !== t && o.alive).sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0];
    if (foe && clear(t, foe)) { const a = Math.atan2(foe.y - t.y, foe.x - t.x), far = Math.hypot(foe.x - t.x, foe.y - t.y) > 230; t.mx = Math.cos(a) * (far ? .6 : .12); t.my = Math.sin(a) * (far ? .6 : .12); if (Math.random() < dt * 1.300) { t.a = a + (Math.random() - .5) * .3; fire(t); } }
    else if (t.plan <= 0 || hit(t.x + t.mx * 40, t.y + t.my * 40, R)) { const a = Math.random() * 7; t.mx = Math.cos(a) * .75; t.my = Math.sin(a) * .75; t.plan = .6 + Math.random() * 1.400; }
  }
  function boom(t, by) {
    t.alive = false; t.back = 1.600; if (by !== t) by.kills++; else by.kills = Math.max(0, by.kills - 1);
    host.beep(150, .45, 'sawtooth', .16, 35); for (let i = 0; i < 26; i++) booms.push({ x: t.x, y: t.y, a: Math.random() * 7, v: 60 + Math.random() * 330, t: .8, c: i % 3 ? t.who.color : '#ffb930' });
    if (by.kills >= WIN) { phase = 'over'; winner = by; host.padAll({ ...again, title: `${by.who.name} rules the yard` }); }
  }
  reset();
  return {
    frame(dt) {
      const g = host.g;
      if (phase === 'play') {
        for (const t of tanks) {
          if (!t.alive) { if ((t.back -= dt) <= 0) Object.assign(t, spot(), { alive: true, safe: 1.500, mx: 0, my: 0 }); continue; }
          t.cool -= dt; t.safe -= dt; if (t.who.bot) drive(t, dt);
          const m = Math.hypot(t.mx, t.my);
          if (m > .12) { const want = Math.atan2(t.my, t.mx), diff = Math.atan2(Math.sin(want - t.a), Math.cos(want - t.a)); t.a += diff * Math.min(1, dt * 13); const v = Math.min(1, m) * 215 * dt; t.tread += v; const nx = t.x + t.mx / m * v, ny = t.y + t.my / m * v; if (!hit(nx, t.y, R)) t.x = nx; if (!hit(t.x, ny, R)) t.y = ny; }
          if (t.holding) fire(t);
        }
        for (const s of shots) {
          s.t -= dt; s.x += s.vx * dt; if (hit(s.x, s.y, 5)) { s.x -= s.vx * dt; s.vx *= -1; s.left--; }
          s.y += s.vy * dt; if (hit(s.x, s.y, 5)) { s.y -= s.vy * dt; s.vy *= -1; s.left--; }
          for (const t of tanks) if (phase === 'play' && t.alive && t.safe <= 0 && (t !== s.by || s.left < 2) && Math.hypot(t.x - s.x, t.y - s.y) < R + 5) { s.t = 0; boom(t, s.by); }
        }
        shots = shots.filter(s => s.t > 0 && s.left > 0);
      }
      host.clear('#0b2528'); g.fillStyle = '#d8c79c'; g.fillRect(0, top, host.W, h());
      g.fillStyle = '#cdbb8d'; for (let y = top, n = 0; y < host.H; y += 80, n++) for (let x = n % 2 * 80; x < host.W; x += 160) g.fillRect(x, y, 80, 80);
      for (const w of walls) { host.box(w.x, w.y + 9, w.w, w.h, 8, '#8f7c52'); host.box(w.x, w.y, w.w, w.h, 8, '#ff5a3c'); g.fillStyle = '#ffb930'; g.fillRect(w.x + 6, w.y + 6, w.w - 12, 7); }
      for (const t of tanks) {
        if (!t.alive) continue; g.save(); g.translate(t.x, t.y); if (t.safe > 0) g.globalAlpha = .55 + Math.sin(t.safe * 22) * .3; g.rotate(t.a);
        host.box(-R, -R, R * 2, R * 2, 7, '#0b2528'); g.fillStyle = '#3b5a5c'; for (let i = 0; i < 5; i++) { const x = -R + ((i * 11 + t.tread) % 50); g.fillRect(x, -R, 4, 9); g.fillRect(x, R - 9, 4, 9); }
        host.box(-R + 3, -R + 10, R * 2 - 6, R * 2 - 20, 5, t.who.color); host.box(0, -6, R + 15, 12, 4, '#0b2528'); host.disc(0, 0, 12, '#0b2528'); host.disc(0, 0, 7, t.who.color); g.restore(); g.globalAlpha = 1;
        host.text(t.who.name, t.x, t.y - R - 17, 17, '#0b2528', 'center', 'Figtree', 800);
      }
      for (const s of shots) { host.disc(s.x, s.y, 8, '#0b2528'); host.disc(s.x, s.y, 4, '#ffb930'); }
      booms = booms.filter(b => (b.t -= dt) > 0); for (const b of booms) { b.x += Math.cos(b.a) * b.v * dt; b.y += Math.sin(b.a) * b.v * dt; g.globalAlpha = b.t; host.disc(b.x, b.y, 11 * b.t + 2, b.c); } g.globalAlpha = 1;
      tanks.forEach((t, i) => { const x = 96 + i * Math.min(290, 1150 / tanks.length); host.text(t.kills, x, 40, 34, t.who.color, 'left'); host.text(t.who.name, x + 44, 41, 20, '#fbeed3', 'left'); });
      if (phase === 'over') { host.box(host.W / 2 - 380, host.H / 2 - 90, 760, 180, 30, winner.who.color); host.text(`${winner.who.name} wins`, host.W / 2, host.H / 2, 56, '#0b2528'); }
    },
    resize() { walls = map(); for (const t of tanks) if (hit(t.x, t.y, R)) Object.assign(t, spot()); },
    join(p) { if (phase !== 'play') return; const old = tanks.find(t => t.who.id === p.id), i = tanks.findIndex(t => t.who.bot); if (old) old.who = p; else if (i >= 0) tanks[i] = make(p); else if (tanks.length < 6) tanks.push(make(p)); pads(); },
    left(p) { tanks = tanks.filter(t => t.who.id !== p.id); while (tanks.length < 2) tanks.push(make({ ...BOT, id: 'bot' + Math.random(), ...PLAYER[tanks.length] })); },
    input(p, m) {
      if (m.b === 'exit') return host.api.exit(); if (m.b === 'again') { if (phase === 'over') reset(); return; }
      const t = tanks.find(t => t.who.id === p.id); if (!t) return;
      if (Number.isFinite(m.x) && Number.isFinite(m.y)) { t.mx = Math.max(-1, Math.min(1, m.x)); t.my = Math.max(-1, Math.min(1, m.y)); }
      if ('f' in m) { t.holding = !!m.f; if (m.f) fire(t); }
    },
    key(k) { if (phase === 'over' && k === 'ok') reset(); },
  };
}
