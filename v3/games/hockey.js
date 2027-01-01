import { again, BOT, Glide } from './kit.js';
const R = 46, P = 30, GOAL = 5;
export default function hockey(host) {
  let sides, score, puck, phase, wait, trail = [], burst = [];
  const M = 34, top = 96, seat = i => (i ? host.W - 260 : 260);
  const mid = () => (top + host.H - M) / 2;
  function reset() {
    const p = host.players.slice(0, 2);
    sides = [0, 1].map(i => ({ who: p[i] || BOT, x: seat(i), y: mid(), tx: seat(i), ty: mid(), vx: 0, vy: 0, aim: new Glide(seat(i), mid()) }));
    score = [0, 0]; serve(Math.random() < .5 ? 0 : 1); phase = 'play'; pads();
  }
  function pads() {
    host.padAll(p => { const i = sides.findIndex(s => s.who.id === p.id); return i < 0 ? { type: 'wait', title: 'You play the next one', text: `${sides[0].who.name} against ${sides[1].who.name}`, btn: [{ id: 'exit', l: 'Stop the game' }] } : { type: 'area', title: 'Slide your thumb to move', side: i, color: p.color }; });
  }
  function serve(to) { puck = { x: host.W / 2 + (to ? 90 : -90), y: mid(), vx: 0, vy: 0 }; wait = 1.1; trail = []; }
  function frame(dt) {
    const { g, W, H } = host, bottom = H - M;
    if (phase === 'play') {
      sides.forEach((s, i) => {
        if (s.who.bot) { // the TV plays a fair, slightly slow game
          const mine = i ? puck.x > W / 2 : puck.x < W / 2, home = seat(i) + (i ? 90 : -90);
          const speed = 560 * dt, gx = mine && Math.abs(puck.vx) < 700 ? puck.x + (i ? 24 : -24) : home, gy = mine ? puck.y : mid() + (puck.y - mid()) * .55;
          s.tx += Math.max(-speed, Math.min(speed, gx - s.tx)); s.ty += Math.max(-speed, Math.min(speed, gy - s.ty)); s.aim.put(s.tx, s.ty);
        } else { const a = s.aim.at(); s.tx = a.x; s.ty = a.y; }
        const lo = i ? W / 2 + R : M + R, hi = i ? W - M - R : W / 2 - R;
        const nx = Math.max(lo, Math.min(hi, s.tx)), ny = Math.max(top + R, Math.min(bottom - R, s.ty)), k = 1 - Math.pow(.0000001, dt * 3);
        const ox = s.x, oy = s.y; s.x += (nx - s.x) * k; s.y += (ny - s.y) * k; s.vx = (s.x - ox) / dt; s.vy = (s.y - oy) / dt;
      });
      if (wait > 0) wait -= dt;
      for (let n = 0; n < 4; n++) {
        const d = dt / 4; puck.x += puck.vx * d; puck.y += puck.vy * d;
        for (const s of sides) {
          const dx = puck.x - s.x, dy = puck.y - s.y, dist = Math.hypot(dx, dy) || 1;
          if (dist < R + P) {
            const nx = dx / dist, ny = dy / dist, rel = (puck.vx - s.vx) * nx + (puck.vy - s.vy) * ny;
            puck.x = s.x + nx * (R + P); puck.y = s.y + ny * (R + P);
            if (rel < 0) { puck.vx -= 1.75 * rel * nx; puck.vy -= 1.75 * rel * ny; if (rel < -80) host.beep(300 + Math.min(500, -rel / 3), .06, 'triangle', .16); }
          }
        }
        const sp = Math.hypot(puck.vx, puck.vy); if (sp > 1500) { puck.vx *= 1500 / sp; puck.vy *= 1500 / sp; }
        const inGoal = Math.abs(puck.y - mid()) < 120;
        if (puck.y < top + P) { puck.y = top + P; puck.vy = Math.abs(puck.vy) * .94; host.beep(190, .04); }
        if (puck.y > bottom - P) { puck.y = bottom - P; puck.vy = -Math.abs(puck.vy) * .94; host.beep(190, .04); }
        if (!inGoal && puck.x < M + P) { puck.x = M + P; puck.vx = Math.abs(puck.vx) * .94; host.beep(190, .04); }
        if (!inGoal && puck.x > W - M - P) { puck.x = W - M - P; puck.vx = -Math.abs(puck.vx) * .94; host.beep(190, .04); }
        if (puck.x < -P || puck.x > W + P) { goal(puck.x < 0 ? 1 : 0); break; }
      }
      const f = Math.pow(.72, dt); puck.vx *= f; puck.vy *= f;
      trail.push([puck.x, puck.y]); if (trail.length > 14) trail.shift();
    }
    host.clear('#0b0b0e');
    host.box(M, top, W - M * 2, bottom - top, 40, '#18181c');
    g.strokeStyle = '#34343d'; g.lineWidth = 3; g.beginPath(); g.moveTo(W / 2, top); g.lineTo(W / 2, bottom); g.moveTo(W / 2 + 105, mid()); g.arc(W / 2, mid(), 105, 0, 7); g.stroke();
    for (const x of [M, W - M]) { g.beginPath(); g.arc(x, mid(), 170, x > 99 ? Math.PI / 2 : -Math.PI / 2, x > 99 ? Math.PI * 1.5 : Math.PI / 2); g.stroke(); g.fillStyle = '#0b0b0e'; g.fillRect(x - 9, mid() - 120, 18, 240); }
    trail.forEach(([x, y], i) => { g.globalAlpha = i / 60; host.disc(x, y, P * (.4 + i / 24), '#ffffff'); }); g.globalAlpha = 1;
    host.disc(puck.x, puck.y, P, '#ffffff');
    for (const s of sides) { host.disc(s.x, s.y + 5, R, 'rgba(11,37,40,.25)'); host.disc(s.x, s.y, R, '#0b0b0e'); host.disc(s.x, s.y, R - 6, s.who.color); host.disc(s.x, s.y, R * .42, '#0b0b0e'); }
    sides.forEach((s, i) => { host.text(s.who.name, i ? W - 60 : 96, 50, 26, s.who.color, i ? 'right' : 'left'); host.text(score[i], W / 2 + (i ? 70 : -70), 52, 54); });
    burst = burst.filter(b => (b.t -= dt) > 0); for (const b of burst) { b.x += b.vx * dt; b.y += b.vy * dt; g.globalAlpha = b.t; host.disc(b.x, b.y, 9, b.c); } g.globalAlpha = 1;
    if (phase === 'over') { const w = sides[score[0] > score[1] ? 0 : 1]; host.box(W / 2 - 330, H / 2 - 90, 660, 180, 30, w.who.color); host.text(`${w.who.name} wins`, W / 2, H / 2, 56, '#0b0b0e'); }
  }
  function goal(i) {
    score[i]++; [440, 554, 659, 880].forEach((f, n) => setTimeout(() => host.beep(f, .14, 'triangle', .14), n * 80));
    for (let n = 0; n < 46; n++) burst.push({ x: i ? 20 : host.W - 20, y: mid(), vx: (i ? 1 : -1) * (100 + Math.random() * 600), vy: (Math.random() - .5) * 700, t: .5 + Math.random() * .5, c: sides[i].who.color });
    serve(1 - i);
    if (score[i] >= GOAL) { phase = 'over'; host.padAll({ ...again, title: `${sides[i].who.name} wins ${score[i]} to ${score[1 - i]}` }); }
  }
  reset();
  return {
    frame,
    join(p) { const bot = sides.find(s => s.who.bot); if (phase === 'play' && bot) { bot.who = p; score = [0, 0]; serve(0); } pads(); },
    left(p) { const s = sides.find(s => s.who.id === p.id); if (s) s.who = BOT; },
    input(p, m) {
      if (m.b === 'exit') return host.api.exit(); if (m.b === 'again') return reset();
      const i = sides.findIndex(s => s.who.id === p.id); if (i < 0 || !(m.x >= 0 && m.x <= 1 && m.y >= 0 && m.y <= 1)) return;
      sides[i].aim.to((i ? host.W / 2 : 0) + m.x * host.W / 2, top + m.y * (host.H - M - top), m.c);
    },
    key(k) { if (phase === 'over' && k === 'ok') reset(); },
  };
}
