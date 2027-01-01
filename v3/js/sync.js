// Keeps a second player in step with the main screen: another screen (picture) or a phone (sound).
// The main screen says "this item, at this second, at this moment"; everyone shares one clock, measured over the link.
const mid = a => [...a].sort((x, y) => x - y)[a.length >> 1];

export class Follower {
  constructor(deck, clock, opt = {}) { // clock(): the main screen's time in ms. opt.trim(): seconds to run ahead. opt.tell(msg): report back
    Object.assign(this, { deck, clock, opt, s: null, key: '', drift: [], lag: .25, hold: 0, misses: 0 });
    this.timer = setInterval(() => this.tick(), 200);
  }
  target() { const s = this.s; return s.pos + (s.playing ? (this.clock() - s.at) / 1000 : 0) + (this.opt.trim?.() || 0); }
  set(s) {
    const d = this.deck; this.s = s.item ? s : null;
    if (!s.item) { this.key = ''; if (d.item) d.stop(); return; }
    if (d.muted !== !!s.muted) d.mute(!!s.muted);
    d.app = !!s.app;
    if (s.item.k === 'yt' && !s.v) return; // the main screen has not picked its video yet
    const key = s.item.id + '|' + (s.v || '');
    if (key !== this.key) {
      if (this.failedAt && Date.now() - this.failedAt < 4000) return;
      this.key = key; this.drift = []; this.hold = 0; this.quick = true; this.jumps = s.jumps; clearTimeout(this.back);
      const it = s.v ? { ...s.item, v: s.v, list: undefined } : { ...s.item };
      if (s.dur) it.start = Math.max(0, this.target());
      this.opt.load?.(s.item); d.load(it);
    } else if (s.jumps !== this.jumps) { // someone skipped: go there right away. Not our own error, so there is nothing to learn from it.
      this.jumps = s.jumps; this.drift = []; this.quick = true; this.jumped = false; d.speed?.(1); clearTimeout(this.back);
      if (d.kind === 'sp') d.seek(s.jumpTo);
      else if (s.dur && d.started) { const on = s.playing ? this.lag : 0; d.seek(Math.max(0, (Math.abs(s.pos - s.jumpTo) > 3 ? s.jumpTo + (this.target() - s.pos) : this.target()) + on)); this.jumped = true; this.hold = Date.now() + 900; }
    }
  }
  mirror(s) { // a screen that only shows the song: keep its title and clock right
    if (s.item && this.deck.away && this.deck.item) this.deck.report({ now: true, playing: s.playing, pos: s.dur ? this.target() : 0, dur: s.dur, ...s.track });
  }
  failed() { this.failedAt = Date.now(); if (++this.misses < 4) this.key = ''; }
  tick() {
    const { deck: d, s } = this, now = Date.now(); if (!s || !d.item || !d.started || d.away) return;
    if (s.playing !== d.playing) { if (now > (this.nudge || 0)) { this.nudge = now + 1500; s.playing ? d.play() : d.pause(); } this.drift = []; this.quick = true; return; }
    if (!s.playing) { if (s.dur && Math.abs(d.pos - s.pos) > .6 && now > this.hold) { this.hold = now + 1500; d.seek(s.pos); } return; }
    if (['sp', 'radio', 'tw', 'vimeo'].includes(d.kind) || now < this.hold) return;
    let off; // how far ahead we are, in seconds
    if (s.dur) off = d.pos - this.target();
    else if (s.date && d.date) off = (d.date - s.date - (this.clock() - s.at)) / 1000 - (this.opt.trim?.() || 0);
    else return;
    this.drift.push(off); if (this.drift.length > 5) this.drift.shift(); if (this.drift.length < (this.quick ? 2 : 5)) return; this.quick = false; // act at once after a skip or a start, calmly otherwise
    const m = this.off = mid(this.drift), big = Math.abs(m);
    if (big > (d.kind === 'yt' ? 1.6 : .3)) { // jump, and learn how long a jump takes here
      if (this.jumped) this.lag = Math.max(0, Math.min(3, this.lag - m * .6));
      this.jumped = big < 8; d.shift(-m + this.lag); this.hold = now + 900; this.drift = [];
    } else if (d.kind === 'yt') { // YouTube only offers coarse speeds, so use one for exactly as long as it takes
      if (big < .09) return; const t = Math.min(4000, big / .25 * 1000);
      d.speed(m > 0 ? .75 : 1.25); this.hold = now + t + 700; this.drift = []; clearTimeout(this.back); this.back = setTimeout(() => d.speed(1), t);
    } else d.speed(big < .025 ? 1 : 1 - Math.max(-.12, Math.min(.12, m * .8)));
  }
}
export const device = () => (/iPhone/.test(navigator.userAgent) ? 'Phone' : /iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? 'iPad' : 'Computer');
