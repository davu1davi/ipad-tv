// Sound effects made on the spot, on the TV or on whichever phone is the speaker.
export class Synth {
  unlock() { try { this.ac = new (window.AudioContext || window.webkitAudioContext)(); this.ac.resume(); try { navigator.audioSession.type = 'playback'; } catch {} this.out = this.ac.createGain(); this.out.connect(this.ac.destination); [330, 440, 660].forEach((f, i) => setTimeout(() => this.beep(f, .16, 'sine', .12), i * 90)); } catch {} }
  rest(on) { if (!this.ac || this.resting === on) return; this.resting = on; try { navigator.audioSession.type = on ? 'auto' : 'playback'; } catch {} on ? this.ac.suspend() : this.ac.resume(); } // step aside, or iOS would pause the Spotify app
  level(v) { if (this.out) this.out.gain.value = (v / 100) ** 1.6; }
  beep(f, len = .08, type = 'square', vol = .06, slide = 0) {
    // A puck held against a wall once asked for 500 of these a second. The same note needs a little room, and there is a limit to all of them.
    const t0 = performance.now(), k = type + f, old = this.rung ||= []; while (old.length && t0 - old[0].t > 1000) old.shift();
    if (old.length >= 30 || old.some(x => x.k === k && t0 - x.t < 55)) return; old.push({ t: t0, k });
    if (this.away) return this.away({ t: 'beep', a: [f, len, type, vol, slide] });
    const a = this.ac; if (!a) return; if (a.state !== 'running') a.resume();
    const o = a.createOscillator(), v = a.createGain(), t = a.currentTime;
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len);
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(v).connect(this.out); o.start(); o.stop(t + len);
  }
  hiss({ n, a }) { this.hums ||= new Map(); if (a) this.hums.set(n, this.noise(...a)); else { this.hums.get(n)?.(); this.hums.delete(n); } } // the TV asks this device to start or stop one
  calm() { this.hums?.forEach(f => f()); this.hums?.clear(); }
  noise(filter = 800, vol = .05) { // steady hiss for rain and fire; returns a stop function
    if (this.away) { const n = Math.random(), send = this.away; send({ t: 'noise', n, a: [filter, vol] }); return () => send({ t: 'noise', n }); }
    const a = this.ac; if (!a) return () => {};
    const b = a.createBuffer(1, a.sampleRate * 3, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = a.createBufferSource(), f = a.createBiquadFilter(), v = a.createGain(); s.buffer = b; s.loop = true; f.type = 'lowpass'; f.frequency.value = filter; v.gain.value = vol;
    s.connect(f).connect(v).connect(this.out); s.start(); return () => { try { s.stop(); } catch {} };
  }
}
// Where a thumb is heading. Moves arrive in steps, unevenly on a slow link, so between two of them this carries on the way the thumb was going.
// Each move says when it was made (c, the phone's own clock), so one that was held up on the way does not look like a jump.
export class Glide {
  constructor(x, y) { this.put(x, y); }
  put(x, y) { this.x = x; this.y = y; this.vx = this.vy = 0; this.gap = 30; this.made = -1e9; this.off = null; }
  to(x, y, c, now = performance.now()) {
    const made = Number.isFinite(c) ? c : now, late = now - made, d = made - this.made;
    this.off = this.off == null || Math.abs(late - this.off) > 1500 ? late : Math.min(late, this.off + .4); // the quickest trip lately; slower ones were held up
    if (d <= 0 && d > -1500) return;
    if (d > 260 || d < 0) this.vx = this.vy = 0;
    else if (d >= 4) { const k = .7; this.vx += ((x - this.x) / d - this.vx) * k; this.vy += ((y - this.y) / d - this.vy) * k; this.gap += (Math.min(d, 120) - this.gap) * .25; }
    this.x = x; this.y = y; this.made = made;
  }
  at(now = performance.now()) {
    const age = now - this.off - this.made, most = 130; if (this.off == null || age > most * 1.6) return this;
    const more = Math.min(20, this.gap * .5), lead = age < most ? Math.max(0, age) + more : (most + more) * (1.6 - age / most) / .6; // heard nothing new: ease back to the last known place
    return { x: this.x + this.vx * lead, y: this.y + this.vy * lead };
  }
}
// Runs one game or scene at a time on the TV's canvas, 1280 units wide.
export class GameHost extends Synth {
  constructor(canvas, api) { super(); this.cv = canvas; this.api = api; this.g = canvas.getContext('2d', { alpha: false }); this.pads = new Map(); this.W = 1280; }
  resize(soft) { // soft: only how finely it is drawn changes, the game goes on
    const k = Math.min(devicePixelRatio || 1, 1.5, this.api.filmed?.() ? Math.max(.8, 1280 / innerWidth) : 9) * (this.ease || 1); // a second screen gets this as video: fewer dots, less work
    this.cv.width = Math.round(innerWidth * k); this.cv.height = Math.round(innerHeight * k);
    this.scale = this.cv.width / this.W; if (!soft) this.H = this.cv.height / this.scale;
    this.g.setTransform(this.scale, 0, 0, this.scale, 0, 0); soft ? this.game?.redraw?.() : this.game?.resize?.();
  }
  async start(item) {
    const turn = this.turn = {}; this.on = true; this.ease = 1;
    const mod = item.k === 'scene' ? (await import('./scenes.js'))[item.g] : (await import(`./${item.g}.js`)).default;
    if (this.turn !== turn) return;
    this.resize(); this.pads.clear();
    this.game = mod(this);
    let last = performance.now(), slow = 0, n = 0;
    const loop = t => { if (this.turn !== turn) return; this.raf = requestAnimationFrame(loop); const dt = Math.min(.04, (t - last) / 1000);
      if (t - last > 24 && t - last < 200) slow++; if (++n === 120) { if (slow > 40 && this.ease > .6) { this.ease -= .2; this.resize(true); } n = slow = 0; } // this computer is struggling: draw a little coarser
      last = t; this.game.frame?.(dt, t / 1000); };
    this.raf = requestAnimationFrame(loop);
  }
  stop() { cancelAnimationFrame(this.raf); this.turn = null; this.on = false; this.game?.stop?.(); this.game = null; this.pads.clear(); }
  get players() { return this.api.players(); }
  pad(id, pad) { const s = JSON.stringify(pad); if (this.pads.get(id) === s) return; this.pads.set(id, s); this.api.pad(id, pad); }
  padAll(pad) { for (const p of this.players) this.pad(p.id, typeof pad === 'function' ? pad(p) : pad); }
  resend(id) { const s = this.pads.get(id); if (s) this.api.pad(id, JSON.parse(s)); }
  join(p) { this.game?.join?.(p); }
  left(p) { this.game?.left?.(p); }
  input(p, m) { this.game?.input?.(p, m); }
  key(k, p) { this.game?.key?.(k, p); }
  poke() { this.game?.poke?.(); }
  // drawing helpers
  clear(c) { this.g.fillStyle = c; this.g.fillRect(0, 0, this.W, this.H); }
  text(s, x, y, size, c = '#f4f4f5', align = 'center', font = 'Geist', weight = 620) { const g = this.g; g.fillStyle = c; g.font = `${weight} ${size}px ${font}, sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y); }
  wrap(s, x, y, size, width, c, align = 'center', font = 'Geist') {
    const g = this.g; g.font = `620 ${size}px ${font}, sans-serif`; const lines = []; let line = '';
    for (const w of s.split(' ')) { if (g.measureText(line + w).width > width && line) { lines.push(line.trim()); line = ''; } line += w + ' '; } lines.push(line.trim());
    lines.forEach((l, i) => this.text(l, x, y + (i - (lines.length - 1) / 2) * size * 1.2, size, c, align, font)); return lines.length;
  }
  disc(x, y, r, c) { const g = this.g; g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  box(x, y, w, h, r, c) { const g = this.g; g.fillStyle = c; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.fill(); }
}
export const again = { type: 'wait', title: 'Good game', btn: [{ id: 'again', l: 'Play again' }, { id: 'exit', l: 'Back to TV' }] };
export const rnd = (a, b) => a + Math.random() * (b - a);
export const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const BOT = { id: 'bot', name: 'TV', color: '#9a9aa3', bot: true };
