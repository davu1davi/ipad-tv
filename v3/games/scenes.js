import { rnd } from './kit.js';
import { sky, painter, sunNote, WORDS } from '../js/sky.js';
const STRIPES = ['#ff5d5d', '#ffc53d', '#3dd68c', '#4da3ff'];
const watchPad = { type: 'wait', title: 'On the TV', btn: [{ id: 'exit', l: 'Turn it off' }] };
const base = host => ({ join() { host.padAll(this.p || watchPad); }, input(p, m) { if (m.b === 'exit') host.api.exit(); } });

export function clock(host) {
  host.padAll(watchPad);
  return { ...base(host), frame(dt, t) {
    const { W, H, g } = host, d = new Date(); host.clear('#0b0b0e');
    const a = t * .05, glow = g.createRadialGradient(W * (.5 + Math.sin(a) * .35), H * 1.05, 0, W * (.5 + Math.sin(a) * .35), H * 1.05, W * .62);
    glow.addColorStop(0, `hsl(${230 + Math.sin(a * 1.7) * 60},55%,38%)`); glow.addColorStop(1, 'transparent'); g.fillStyle = glow; g.fillRect(0, 0, W, H);
    host.text(d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), W / 2, H * .44, 230); host.text(d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }), W / 2, H * .44 + 160, 34, '#9a9aa3', 'center', 'Geist', 600);
  } };
}
export function fire(host) {
  host.padAll(watchPad); const hush = host.noise(420, .07); let bits = [], pop = 1;
  return { ...base(host), stop: hush, frame(dt, t) {
    const { W, H, g } = host, x0 = W / 2, y0 = H * .8; host.clear('#1b0d08');
    const glow = g.createRadialGradient(x0, y0 - 60, 30, x0, y0 - 60, 620 + Math.sin(t * 7) * 14); glow.addColorStop(0, '#b4460f'); glow.addColorStop(.45, '#5a1d09'); glow.addColorStop(1, '#1b0d08'); g.fillStyle = glow; g.fillRect(0, 0, W, H);
    g.fillStyle = '#120805'; g.fillRect(0, y0 + 46, W, H);
    if ((pop -= dt) < 0) { pop = rnd(.15, 1.600); host.beep(rnd(500, 1900), .025, 'square', .03); for (let i = 0; i < 5; i++) bits.push({ x: x0 + rnd(-90, 90), y: y0 - 60, vx: rnd(-50, 50), vy: rnd(-330, -160), r: rnd(1.500, 3.500), l: rnd(.8, 2), k: 1 }); }
    if (bits.length < 130) for (let i = 0; i < 3; i++) { const o = rnd(-1, 1); bits.push({ x: x0 + o * 170, y: y0, vx: -o * 38, vy: rnd(-300, -150) * (1.100 - Math.abs(o) * .55), r: rnd(30, 66) * (1.100 - Math.abs(o) * .5), l: rnd(.7, 1.350) }); }
    g.globalCompositeOperation = 'lighter';
    bits = bits.filter(b => (b.l -= dt) > 0);
    for (const b of bits) { b.x += (b.vx + Math.sin(t * 4 + b.y / 50) * 26) * dt; b.y += b.vy * dt; if (b.k) { g.globalAlpha = Math.min(1, b.l); host.disc(b.x, b.y, b.r, '#ffc06a'); } else { g.globalAlpha = Math.min(.34, b.l * .4); host.disc(b.x, b.y, Math.max(1, b.r * Math.min(1, b.l * 1.300)), b.l > .75 ? '#e8851a' : b.l > .4 ? '#c23d0a' : '#6d1a05'); } }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    for (const [a, dx, dy] of [[-.16, -20, 30], [.15, 25, 26], [.02, 0, 4]]) { g.save(); g.translate(x0 + dx, y0 + dy); g.rotate(a); host.box(-230, -24, 460, 48, 24, '#3a1b0d'); host.box(-215, -18, 430, 12, 6, '#5d2c13'); host.disc(222, 0, 22, '#8a4a22'); host.disc(222, 0, 12, '#5d2c13'); g.restore(); }
  } };
}
export function rain(host) {
  host.padAll(watchPad); const hush = host.noise(1500, .05), C = ['#ff5d5d', '#ffc53d', '#3dd68c', '#4da3ff', '#f4f4f5'];
  const lights = Array.from({ length: 46 }, () => ({ x: rnd(0, 1280), y: rnd(.42, .92), r: rnd(14, 58), c: C[Math.random() * 5 | 0], p: rnd(0, 6) }));
  const drops = Array.from({ length: 75 }, () => ({ x: rnd(0, 1280), y: rnd(0, 960), r: rnd(3, 8), v: 0, w: rnd(0, 6) }));
  return { ...base(host), stop: hush, frame(dt, t) {
    const { W, H, g } = host; const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0a1a26'); sky.addColorStop(1, '#1b3a48'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (const l of lights) { g.globalAlpha = .15 + Math.sin(t * .6 + l.p) * .05; host.disc(l.x, l.y * H, l.r, l.c); host.disc(l.x, l.y * H, l.r * .72, l.c); }
    g.globalAlpha = 1; g.lineCap = 'round';
    for (const d of drops) {
      if ((d.w -= dt) < 0) d.v = Math.min(420, d.v + 500 * dt); d.y += d.v * dt; if (d.v && Math.random() < dt * .8) { d.v = 0; d.w = rnd(.2, 2); }
      if (d.y > H + 20) Object.assign(d, { x: rnd(0, W), y: -10, r: rnd(3, 8), v: 0, w: rnd(0, 1) });
      if (d.v) { g.strokeStyle = 'rgba(200,225,235,.13)'; g.lineWidth = d.r * 1.300; g.beginPath(); g.moveTo(d.x, d.y - 60); g.lineTo(d.x, d.y); g.stroke(); }
      host.disc(d.x, d.y, d.r, 'rgba(190,220,232,.36)'); host.disc(d.x - d.r * .3, d.y - d.r * .3, d.r * .35, 'rgba(255,255,255,.75)');
    }
  } };
}
export function photos(host) {
  host.padAll({ type: 'wait', title: 'Photos are on the TV', text: 'Send more from the More tab', btn: [{ id: 'exit', l: 'Turn it off' }] }); let i = 0, t = 0;
  return { ...base(host), poke() { i = 0; t = 0; }, key(k) { if (k === 'left') { i--; t = 0; } if (k === 'right' || k === 'ok') { i++; t = 0; } }, frame(dt) {
    const { W, H, g } = host, list = host.api.photos(); host.clear('#0b0b0e');
    if (!list.length) { host.text('No photos yet', W / 2, H / 2 - 20, 48); host.text('On your phone, open More and choose Send a photo', W / 2, H / 2 + 42, 24, '#9a9aa3', 'center', 'Geist', 600); return; }
    if ((t += dt) > 8 && list.length > 1) { t = 0; i++; }
    const im = list[((i % list.length) + list.length) % list.length], k = Math.min(W / im.width, H / im.height), z = 1 + Math.min(t, 8) * .004; g.globalAlpha = Math.min(1, t * 2.500 + .05); g.drawImage(im, W / 2 - im.width * k * z / 2, H / 2 - im.height * k * z / 2, im.width * k * z, im.height * k * z); g.globalAlpha = 1;
  } };
}
export function newyear(host) {
  const pad = { type: 'tap', title: 'Tap for fireworks', color: '#ffc53d' }; host.padAll(pad);
  let sparks = [], rockets = [], party = 0, auto = 0;
  const target = () => new Date(new Date().getFullYear() + 1, 0, 1).getTime(); let goal = target();
  const launch = (c, x = rnd(120, host.W - 120)) => { if (rockets.length < 14) rockets.push({ x, y: host.H, ty: rnd(host.H * .1, host.H * .42), c }); };
  function burst(r) { host.beep(rnd(90, 150), .5, 'sawtooth', .09, 40); const n = Math.min(64, 420 - sparks.length), v0 = rnd(150, 330); for (let i = 0; i < n; i++) { const a = i / n * 6.283, v = v0 * (i % 2 ? 1 : .6); sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: rnd(.8, 1.600), c: i % 5 ? r.c : '#f4f4f5' }); } }
  return { ...base(host), p: pad, input(p, m) { if (m.b === 'exit') return host.api.exit(); if (m.tap) launch(p.color, 100 + (m.x || Math.random()) * (host.W - 200)); }, key(k, p) { if (k === 'ok') launch(p.color || '#ffc53d'); }, frame(dt) {
    const { W, H, g } = host, left = goal - Date.now(); host.clear('#0b0b0e');
    const glow = g.createLinearGradient(0, H * .55, 0, H); glow.addColorStop(0, 'transparent'); glow.addColorStop(1, '#2a2450'); g.fillStyle = glow; g.fillRect(0, H * .55, W, H);
    if (left <= 0) { goal = target(); party = 180; }
    if (party > 0) { party -= dt; if ((auto -= dt) < 0) { auto = rnd(.12, .6); launch(STRIPES[Math.random() * 4 | 0]); } }
    for (const r of rockets) { r.y -= 620 * dt; host.disc(r.x, r.y, 5, r.c); g.globalAlpha = .4; g.fillStyle = r.c; g.fillRect(r.x - 2, r.y, 4, 46); g.globalAlpha = 1; if (r.y < r.ty) { r.dead = 1; burst(r); } } rockets = rockets.filter(r => !r.dead);
    sparks = sparks.filter(s => (s.l -= dt) > 0); for (const s of sparks) { s.vy += 150 * dt; s.vx *= 1 - dt; s.x += s.vx * dt; s.y += s.vy * dt; g.globalAlpha = Math.min(1, s.l); g.fillStyle = s.c; g.fillRect(s.x - 3, s.y - 3, 6, 6); } g.globalAlpha = 1;
    if (party > 0) { host.text('Happy New Year', W / 2, H * .36, 92); host.text(new Date().getFullYear(), W / 2, H * .36 + 130, 130, '#ffc53d'); return; }
    const s = Math.ceil(left / 1000), d = s / 86400 | 0, f = n => String(n).padStart(2, '0');
    host.text(`${new Date(goal).getFullYear()} starts in`, W / 2, H * .24, 40, '#9a9aa3');
    if (s <= 10) host.text(s, W / 2, H * .5, 380, '#ffc53d'); else { host.text(`${f((s / 3600 | 0) % 24)}:${f((s / 60 | 0) % 60)}:${f(s % 60)}`, W / 2, H * .45, 170); if (d) host.text(d === 1 ? 'and 1 day' : `and ${d} days`, W / 2, H * .45 + 130, 40, '#ffc53d'); }
  } };
}

// The sky outside, live: colour from the real sunrise and sunset, rain, snow, stars or lightning from the real weather.
export function outside(host) {
  host.padAll(watchPad); const paint = painter(), wet = sky && sky.code > 50 && !(sky.code >= 70 && sky.code < 80), hush = wet ? host.noise(1300, .05) : () => {};
  return { ...base(host), stop: hush, frame(dt, t) {
    const { W, H, g } = host, L = 70; if (!sky) { host.clear('#0b0b0e'); host.text('Waiting for the iPad\'s location', W / 2, H / 2 - 22, 46); return host.text('Allow location when Safari asks, or type a city under More on your phone', W / 2, H / 2 + 40, 24, '#c9c9cf', 'center', 'Geist', 450); }
    paint(g, W, H, dt, t, false);
    const shade = g.createLinearGradient(0, H * .45, 0, H); shade.addColorStop(0, 'rgba(6,8,16,0)'); shade.addColorStop(1, 'rgba(6,8,16,.42)'); g.fillStyle = shade; g.fillRect(0, H * .45, W, H * .55);
    host.text(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), W - L, 78, 34, '#fff', 'right', 'Geist', 550);
    host.text(sky.place, L, 78, 34, '#fff', 'left', 'Geist', 550);
    host.text(`${sky.temp}°`, L - 8, H - 372, 210, '#fff', 'left', 'Geist', 600);
    host.text([WORDS(sky.code, sky.day), `feels like ${sky.feels}°`].join(', '), L, H - 250, 36, '#fff', 'left', 'Geist', 550);
    host.text([sunNote(), `Wind ${sky.wind} ${sky.us ? 'mph' : 'km/h'}`].filter(Boolean).join('      '), L, H - 203, 24, 'rgba(255,255,255,.82)', 'left', 'Geist', 450);
    sky.hours.forEach((h, i) => { const x = L + i * (W - L * 2) / sky.hours.length; host.text(new Date(h.t).toLocaleTimeString([], { hour: 'numeric', timeZone: sky.zone }), x, H - 122, 21, 'rgba(255,255,255,.78)', 'left', 'Geist', 450); host.text(`${h.d}°`, x, H - 87, 32, '#fff', 'left', 'Geist', 600); host.text(WORDS(h.c, h.day), x, H - 53, 18, 'rgba(255,255,255,.78)', 'left', 'Geist', 450); });
  } };
}
