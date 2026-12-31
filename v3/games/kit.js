// Sound effects made on the spot, on the TV or on whichever phone is the speaker.
export class Synth {
  unlock() { try { this.ac = new (window.AudioContext || window.webkitAudioContext)(); this.ac.resume(); try { navigator.audioSession.type = 'playback'; } catch {} this.out = this.ac.createGain(); this.out.connect(this.ac.destination); [330, 440, 660].forEach((f, i) => setTimeout(() => this.beep(f, .16, 'sine', .12), i * 90)); } catch {} }
  rest(on) { if (!this.ac || this.resting === on) return; this.resting = on; try { navigator.audioSession.type = on ? 'auto' : 'playback'; } catch {} on ? this.ac.suspend() : this.ac.resume(); } // step aside, or iOS would pause the Spotify app
  level(v) { if (this.out) this.out.gain.value = (v / 100) ** 1.6; }
  beep(f, len = .08, type = 'square', vol = .06, slide = 0) {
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
// Runs one game or scene at a time on the TV's canvas, 1280 units wide.
export class GameHost extends Synth {
  constructor(canvas, api) { super(); this.cv = canvas; this.api = api; this.g = canvas.getContext('2d', { alpha: false }); this.pads = new Map(); this.W = 1280; }
  resize() {
    const k = Math.min(devicePixelRatio || 1, 1.5);
    this.cv.width = Math.round(innerWidth * k); this.cv.height = Math.round(innerHeight * k);
    this.scale = this.cv.width / this.W; this.H = this.cv.height / this.scale;
    this.g.setTransform(this.scale, 0, 0, this.scale, 0, 0); this.game?.resize?.();
  }
  async start(item) {
    const turn = this.turn = {}; this.on = true;
    const mod = item.k === 'scene' ? (await import('./scenes.js'))[item.g] : (await import(`./${item.g}.js`)).default;
    if (this.turn !== turn) return;
    this.resize(); this.pads.clear();
    this.game = mod(this);
    let last = performance.now();
    const loop = t => { if (this.turn !== turn) return; this.raf = requestAnimationFrame(loop); const dt = Math.min(.04, (t - last) / 1000); last = t; this.game.frame?.(dt, t / 1000); };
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
