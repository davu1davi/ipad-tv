import { again, BOT, PLAYER } from './trailbots.js';
// Push the stick where you want to go. Grass is slow. Three laps.
const LAPS = 3, HALF = 62, TRACK = [[.14, .55], [.13, .3], [.24, .2], [.4, .26], [.5, .42], [.62, .36], [.68, .2], [.84, .2], [.89, .42], [.84, .62], [.7, .66], [.62, .8], [.42, .84], [.3, .7], [.2, .74]];
export default function race(host) {
  let line, cars, phase, wait, done, clock; const top = 70;
  function road() { // a smooth closed curve through the points
    const p = TRACK.map(([x, y]) => [x * host.W, top + (y * 1.12 - .09) * (host.H - top)]), n = p.length; line = [];
    for (let i = 0; i < n; i++) { const [a, b, c, d] = [-1, 0, 1, 2].map(k => p[(i + k + n) % n]); for (let t = 0; t < 1; t += .05) line.push([0, 1].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3))); }
  }
  const at = i => line[(i % line.length + line.length) % line.length];
  function start() {
    road(); const real = host.players.slice(0, 6); cars = real.map(who => ({ who })); while (cars.length < 4) cars.push({ who: { ...BOT, id: 'bot' + cars.length, ...PLAYER[cars.length] } });
    cars.forEach((c, i) => { const [x, y] = at(-4 - i * 3), [u, v] = at(-3 - i * 3), a = Math.atan2(v - y, u - x), s = i % 2 ? 24 : -24; Object.assign(c, { x: x - Math.sin(a) * s, y: y + Math.cos(a) * s, a, v: 0, mx: 0, my: 0, i: line.length - 4 - i * 3, lap: 0, gas: 1, boost: 0, end: 0, pace: .84 + Math.random() * .1, off: s * .9 }); });
    phase = 'ready'; wait = 2.4; done = []; clock = 0; host.padAll(p => cars.some(c => c.who.id === p.id) ? { type: 'stick', title: 'Steer and boost', fire: 'Boost', color: p.color } : { type: 'wait', title: 'You drive in the next race', btn: [{ id: 'exit', l: 'Stop the game' }] });
  }
  function move(c, dt) {
    if (c.who.bot || c.end) { const t = at(c.i + 7), u = at(c.i + 8), a = Math.atan2(u[1] - t[1], u[0] - t[0]), x = t[0] - Math.sin(a) * c.off - c.x, y = t[1] + Math.cos(a) * c.off - c.y, d = Math.hypot(x, y) || 1, k = c.end ? .5 : c.pace; c.mx = x / d * k; c.my = y / d * k; if (!c.end && c.gas >= 1 && Math.random() < .006) boost(c); }
    const push = Math.min(1, Math.hypot(c.mx, c.my)); if (push > .15) { let d = Math.atan2(c.my, c.mx) - c.a; d = Math.atan2(Math.sin(d), Math.cos(d)); c.a += Math.max(-4.4 * dt, Math.min(4.4 * dt, d)); }
    let best = 0, near = 1e9; for (let k = -6; k < 14; k++) { const [x, y] = at(c.i + k), d = Math.hypot(x - c.x, y - c.y); if (d < near) { near = d; best = k; } }
    if (near < HALF * 3.2) { const was = c.i; c.i += best; if (c.i >= line.length) { c.i -= line.length; c.lap++; if (c.lap > LAPS && !c.end) finish(c); else if (c.lap > 1 && !c.who.bot) host.beep(700, .12, 'triangle', .12); } else if (c.i < 0) { c.i += line.length; c.lap--; } }
    c.boost = Math.max(0, c.boost - dt); c.gas = Math.min(1, c.gas + dt / 5); const grass = near > HALF, want = push * (grass ? 130 : 330) * (c.boost ? 1.6 : 1); c.v += (want - c.v) * Math.min(1, dt * (want > c.v ? 1.9 : grass ? 4 : 2.6));
    c.x = Math.max(16, Math.min(host.W - 16, c.x + Math.cos(c.a) * c.v * dt)); c.y = Math.max(top + 10, Math.min(host.H - 16, c.y + Math.sin(c.a) * c.v * dt));
  }
  const boost = c => { if (phase === 'go' && c.gas >= 1) { c.gas = 0; c.boost = 1.1; if (!c.who.bot) host.beep(200, .35, 'sawtooth', .07, 620); } };
  function finish(c) { c.end = clock; done.push(c); if (phase !== 'go') return; if (!c.who.bot) { [523, 659, 784].forEach((f, i) => setTimeout(() => host.beep(f, .15, 'triangle', .14), i * 90)); host.pad(c.who.id, { type: 'wait', title: ['First!', 'Second', 'Third'][done.length - 1] || `Number ${done.length}`, text: `${clock.toFixed(1)} seconds`, good: done.length === 1, btn: [{ id: 'exit', l: 'Stop the game' }] }); } if (cars.every(x => x.end || x.who.bot)) end();
  }
  function end() { phase = 'over'; const w = done[0] || rank()[0]; if (!done.length) done.push(w); host.padAll({ ...again, title: `${w.who.name} wins`, text: w.end ? `${w.end.toFixed(1)} seconds` : 'Out in front when time ran out' }); }
  const rank = () => [...cars].sort((a, b) => (a.end || 1e9) - (b.end || 1e9) || b.lap - a.lap || b.i - a.i);
  start();
  return {
    frame(dt) {
      const { g, W, H } = host; if (phase === 'ready' && (wait -= dt) <= 0) { phase = 'go'; host.beep(880, .3, 'triangle', .14); }
      if (phase !== 'ready') { clock += dt; for (const c of cars) move(c, dt); if (phase === 'go' && done.length && clock - done[0].end > 25 || phase === 'go' && clock > 150) end(); for (const a of cars) for (const b of cars) if (a !== b) { const x = b.x - a.x, y = b.y - a.y, d = Math.hypot(x, y) || 1; if (d < 30) { const k = (30 - d) / 2; a.x -= x / d * k; a.y -= y / d * k; b.x += x / d * k; b.y += y / d * k; } } }
      host.clear('#24593c'); g.lineJoin = 'round'; const draw = (w, c, dash) => { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); line.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.stroke(); g.setLineDash([]); };
      draw(HALF * 2 + 14, '#f4f4f5'); draw(HALF * 2 + 14, '#ff5d5d', [26, 26]); draw(HALF * 2, '#2a2a31'); draw(3, 'rgba(255,255,255,.25)', [20, 24]);
      const [sx, sy] = at(0), [ux, uy] = at(1), sa = Math.atan2(uy - sy, ux - sx); g.save(); g.translate(sx, sy); g.rotate(sa); for (let r = 0; r < 2; r++) for (let n = 0; n < 8; n++) { g.fillStyle = (n + r) % 2 ? '#f4f4f5' : '#0b0b0e'; g.fillRect(r * 11, -HALF + n * HALF / 4, 11, HALF / 4); } g.restore();
      for (const c of cars) { g.save(); g.translate(c.x, c.y); g.rotate(c.a); if (c.boost) { host.box(-40 - Math.random() * 14, -7, 26, 14, 7, '#ffc53d'); } host.box(-20, -13, 40, 26, 8, '#0b0b0e'); host.box(-18, -11, 36, 22, 7, c.who.color); host.box(1, -8, 9, 16, 4, '#0b0b0e'); g.restore(); if (!c.who.bot) host.text(c.who.name, c.x, c.y - 30, 17); }
      g.fillStyle = '#0b0b0e'; g.fillRect(0, 0, W, top - 8); let x = 96; rank().forEach((c, i) => { host.text(i + 1, x, 32, 24, '#9a9aa3', 'left'); host.text(c.who.name, x + 24, 32, 24, c.who.color, 'left'); x += 52 + g.measureText(c.who.name).width; });
      const lead = rank()[0]; host.text(`Lap ${Math.max(1, Math.min(LAPS, lead.lap))} of ${LAPS}`, W - 34, 32, 24, '#f4f4f5', 'right');
      if (phase === 'ready') host.text(Math.ceil(wait / .8), W / 2, H / 2 + 20, 180);
      if (phase === 'over') { const w = done[0].who; host.box(W / 2 - 330, H / 2 - 90, 660, 180, 30, w.color); host.text(`${w.name} wins`, W / 2, H / 2, 56, '#0b0b0e'); }
    },
    resize() { if (line) start(); },
    join(p) { phase === 'ready' ? start() : host.pad(p.id, { type: 'wait', title: 'You drive in the next race' }); },
    left(p) { const c = cars.find(c => c.who.id === p.id); if (c) { c.who = { ...c.who, bot: true }; if (phase === 'go' && done.length && cars.every(x => x.end || x.who.bot)) end(); } },
    input(p, m) { if (m.b === 'exit') return host.api.exit(); if (m.b === 'again') { if (phase === 'over') start(); return; } const c = cars.find(c => c.who.id === p.id); if (!c || c.end) return; if (m.f) boost(c); if (Math.abs(m.x) <= 1 && Math.abs(m.y) <= 1) { c.mx = m.x; c.my = m.y; } },
    key(k) { if (phase === 'over' && k === 'ok') start(); },
  };
}
