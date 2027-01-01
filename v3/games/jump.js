import { again, BOT, PLAYER } from './trailbots.js';
// One button: jump. Everybody runs the same course in a lane of their own, and it keeps getting faster.
const UP = 1060, PULL = 2900, SIZE = 46, X = 210;
export default function jump(host) {
  let run, blocks, speed, far, next, phase, wait, top = 84; const wins = new Map();
  const lane = () => (host.H - top - 20) / run.length;
  function start() {
    const real = host.players.slice(0, 4); run = real.map(who => ({ who }));
    while (run.length < 3) run.push({ who: { ...BOT, id: 'bot' + run.length, ...PLAYER[run.length] } });
    for (const r of run) Object.assign(r, { y: 0, v: 0, out: 0, skill: .9 + Math.random() * .08, spin: 0 });
    blocks = []; speed = 430; far = 0; next = 900; phase = 'ready'; wait = 2.1;
    host.padAll(p => run.some(r => r.who.id === p.id) ? { type: 'tap', title: 'Jump', color: p.color } : { type: 'wait', title: 'You run in the next one', btn: [{ id: 'exit', l: 'Stop the game' }] });
  }
  const hop = r => { if (phase === 'go' && !r.out && r.y < 12) { r.v = UP; r.y = Math.max(r.y, 1); host.beep(420, .09, 'triangle', .1, 760); } };
  function over() {
    phase = 'over'; const w = [...run].sort((a, b) => (b.out || 1e9) - (a.out || 1e9))[0]; run.best = w; wins.set(w.who.id, (wins.get(w.who.id) || 0) + 1);
    [440, 554, 659, 880].forEach((f, n) => setTimeout(() => host.beep(f, .14, 'triangle', .14), n * 80));
    host.padAll({ ...again, title: `${w.who.name} wins` });
  }
  start();
  return {
    frame(dt) {
      const { g, W, H } = host; if (phase === 'ready' && (wait -= dt) <= 0) { phase = 'go'; host.beep(880, .2, 'triangle', .14); }
      if (phase === 'go') {
        speed += 11 * dt; far += speed * dt; next -= speed * dt;
        if (next <= 0) { blocks.push({ x: W + 60, w: 34 + Math.random() * 46, h: 40 + Math.random() * 34, n: Math.random() }); next = Math.max(430, speed * .86) + Math.random() * speed * .7; }
        for (const b of blocks) b.x -= speed * dt; blocks = blocks.filter(b => b.x > -140);
        for (const r of run) {
          r.v -= PULL * dt; r.y = Math.max(0, r.y + r.v * dt); if (!r.y) r.v = 0; r.spin = r.y ? r.spin + dt * 6 : 0;
          if (r.out) continue;
          const b = blocks.find(b => b.x + b.w > X - SIZE / 2);
          if (r.who.bot && b && !r.y && b.x - X < speed * .2 && b !== r.seen) { r.seen = b; if (Math.random() < r.skill) hop(r); }
          if (b && b.x < X + SIZE / 2 - 8 && b.x + b.w > X - SIZE / 2 + 8 && r.y < b.h - 8) { r.out = far; r.v = 500; r.y = 1; host.beep(180, .3, 'sawtooth', .1, 60); if (!r.who.bot) host.pad(r.who.id, { type: 'wait', title: 'Out!', text: `${Math.round(far / 50)} metres`, btn: [{ id: 'exit', l: 'Stop the game' }] }); }
        }
        const left = run.filter(r => !r.out); if (!left.length || left.length === 1 && run.length > 1 && far - Math.max(...run.map(r => r.out)) > speed * 1.2 || !left.some(r => !r.who.bot) && left.length <= 1) over();
      }
      host.clear('#0b0b0e'); const k = lane();
      run.forEach((r, i) => {
        const y0 = top + i * k, floor = y0 + k - 26; host.box(20, y0 + 4, W - 40, k - 10, 20, r.out ? '#141417' : '#1b1b20'); g.save(); g.beginPath(); g.rect(20, y0 + 4, W - 40, k - 10); g.clip();
        g.fillStyle = '#303038'; g.fillRect(20, floor, W - 40, 4); for (let x = 20 - far % 90; x < W; x += 90) g.fillRect(x, floor + 10, 36, 4);
        for (const b of blocks) host.box(b.x, floor - b.h, b.w, b.h, 8, r.out ? '#26262b' : '#f4f4f5');
        g.globalAlpha = r.out ? .25 : 1; g.translate(X, floor - SIZE / 2 - r.y); g.rotate(r.spin); host.box(-SIZE / 2, -SIZE / 2, SIZE, SIZE, 13, r.who.color); host.disc(9, -6, 5, '#0b0b0e'); host.disc(-7, -6, 5, '#0b0b0e'); g.restore(); g.globalAlpha = 1;
        host.text(r.who.name, 46, y0 + 32, 22, r.who.color, 'left'); if (r.out) host.text(`${Math.round(r.out / 50)} m`, W - 46, y0 + 32, 22, '#9a9aa3', 'right');
      });
      host.text(`${Math.round(far / 50)} m`, W / 2, 44, 38);
      if (phase === 'ready') host.text(Math.ceil(wait / .7), W / 2, H / 2 + 30, 170);
      if (phase === 'over') { const w = run.best.who; host.box(W / 2 - 330, H / 2 - 90, 660, 180, 30, w.color); host.text(`${w.name} wins`, W / 2, H / 2, 56, '#0b0b0e'); }
    },
    join(p) { phase === 'ready' ? start() : host.pad(p.id, { type: 'wait', title: 'You run in the next one' }); },
    left(p) { const r = run.find(r => r.who.id === p.id); if (r) r.who = { ...r.who, bot: true }; },
    input(p, m) { if (m.b === 'exit') return host.api.exit(); if (m.b === 'again') { if (phase === 'over') start(); return; } const r = run.find(r => r.who.id === p.id); if (r && m.tap) hop(r); },
    key(k, p) { if (phase === 'over') { if (k === 'ok') start(); } else if (k === 'ok' || k === 'up') this.input(p, { tap: 1 }); },
  };
}
