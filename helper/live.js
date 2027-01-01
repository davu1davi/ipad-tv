(() => {
'use strict';
if (document.documentElement.dataset.couchExt || window.__couchLive && !document.documentElement.dataset.couchMark) return; window.__couchLive = 1; // tapped twice
const BOOKMARK = 1;
// The link between the TV and its remotes.
//
// 1. Both sides meet on public MQTT brokers (plain WebSockets, no account).
//    Everything sent there is AES-GCM encrypted with a key made from the TV code.
// 2. They use that to set up a direct WebRTC channel, so presses go straight
//    across the hotspot or Wi-Fi instead of out to the internet.
// 3. If a direct channel cannot be made, the encrypted relay simply keeps working.

const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const params = new URLSearchParams(location.search);
const BROKERS = (local && params.get('broker')?.split(',')) || [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];
const RELAY_ONLY = local && params.has('relay');
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
// Video starts at full sharpness instead of working its way up: these screens are next to each other.
const swift = d => { if (!d?.sdp) return d; const all = d.sdp.split('\r\n'), at = all.findIndex(l => l.startsWith('m=video')); if (at < 0) return d; const out = all.slice(0, at), ids = all.slice(at).map(l => /^a=rtpmap:(\d+) (VP8|VP9|H264|AV1)\//.exec(l)?.[1]).filter(Boolean), had = new Set();
  for (const l of all.slice(at)) { const f = /^a=fmtp:(\d+) /.exec(l)?.[1]; if (ids.includes(f)) { had.add(f); out.push(l + ';x-google-start-bitrate=3000;x-google-min-bitrate=800'); } else out.push(l); }
  for (const id of ids) if (!had.has(id)) out.splice(out.findIndex(l => l.startsWith(`a=rtpmap:${id} `)) + 1, 0, `a=fmtp:${id} x-google-start-bitrate=3000;x-google-min-bitrate=800`);
  return { type: d.type, sdp: out.join('\r\n') }; };
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const now = () => Date.now();
const enc = new TextEncoder(), dec = new TextDecoder();
const rid = (n = 8) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => LETTERS[b % 31]).join('');
const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

async function keysFor(code) {
  const raw = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('couch-tv-v1'), iterations: 120000 }, raw, 384));
  return {
    key: await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']),
    topic: 'couchtv1/' + [...bits.slice(32)].map(b => b.toString(16).padStart(2, '0')).join(''),
  };
}

// ---- A very small MQTT 3.1.1 client: connect, subscribe, publish (QoS 0), ping. ----
const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(type, head, body = new Uint8Array(0)) {
  let n = head.length + body.length; const len = [];
  do { let d = n % 128; n = n >> 7; if (n) d |= 128; len.push(d); } while (n);
  const out = new Uint8Array(1 + len.length + head.length + body.length);
  out.set([type, ...len, ...head]); out.set(body, 1 + len.length + head.length);
  return out;
}
class Broker {
  constructor(url, topics, onmsg, onup) {
    Object.assign(this, { url, topics, onmsg, onup, wait: 1000, up: false });
    this.timer = setInterval(() => this.tick(), 1500);
    this.open();
  }
  open() {
    if (this.dead) return;
    clearTimeout(this.again);
    this.buf = new Uint8Array(0);
    let ws;
    try { ws = this.ws = new WebSocket(this.url, 'mqtt'); } catch { return this.retry(); }
    ws.binaryType = 'arraybuffer';
    this.heard = this.began = Date.now(); this.asked = 0;
    ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('ctv' + rid(14))]));
    ws.onmessage = e => { if (ws === this.ws) this.read(new Uint8Array(e.data)); };
    ws.onclose = () => { if (ws === this.ws) this.retry(); };
  }
  retry() {
    this.up = false;
    if (this.dead) return;
    clearTimeout(this.again);
    this.again = setTimeout(() => this.open(), this.wait);
    this.wait = Math.min(this.wait * 1.5, 4000) + Math.random() * 300; // on the road the signal comes back any second
  }
  // A connection that dies on the road often says nothing. So ask now and then, and start over when no answer comes.
  tick() {
    const t = Date.now();
    if (this.ws?.readyState === 0) { if (t - this.began > 6000) this.kick(); return; }
    if (this.ws?.readyState !== 1) return;
    if (this.asked && t - this.asked > 5000) return this.kick();
    if (t - this.heard > 10000) this.probe();
  }
  probe() { if (this.ws?.readyState === 1 && !this.asked) { this.asked = Date.now(); this.ws.send(packet(0xc0, [])); } }
  kick() { // drop whatever we have and reconnect now (after the phone was asleep)
    const old = this.ws; this.ws = null; this.up = false; this.wait = 1000;
    try { old?.close(); } catch {}
    this.open();
  }
  read(chunk) {
    this.heard = Date.now(); this.asked = 0;
    let b = chunk;
    if (this.buf.length) { b = new Uint8Array(this.buf.length + chunk.length); b.set(this.buf); b.set(chunk, this.buf.length); }
    let at = 0;
    while (b.length - at >= 2) {
      let len = 0, shift = 0, p = at + 1, more = true;
      while (more && p < b.length) { len |= (b[p] & 127) << shift; shift += 7; more = b[p++] & 128; }
      if (more || p + len > b.length) break;
      const type = b[at] >> 4, body = b.subarray(p, p + len);
      if (type === 2) {
        if (body[1] !== 0) { this.ws.close(); return; }
        this.wait = 1000;
        this.ws.send(packet(0x82, [0, 1, ...this.topics.flatMap(t => [...str(t), 0])]));
      } else if (type === 9) { this.up = true; this.onup(this); }
      else if (type === 3) {
        const n = (body[0] << 8) | body[1];
        this.onmsg(body.slice(2 + n + ((b[at] & 6) ? 2 : 0)), this);
      }
      at = p + len;
    }
    this.buf = b.slice(at);
  }
  publish(topic, body) { if (this.up && this.ws.readyState === 1) this.ws.send(packet(0x30, str(topic), body)); }
  close() { this.dead = true; clearInterval(this.timer); clearTimeout(this.again); try { this.ws?.close(); } catch {} }
}

// ---- Shared base ----
class Link {
  constructor(code, id) { this.code = code; this.id = id; this.seen = new Set(); this.outQ = this.inQ = Promise.resolve(); this.fastSeq = 0; this.held = []; }
  async start(topics) {
    const { key, topic } = await keysFor(this.code);
    if (this.dead) return;
    this.key = key; this.topic = topic;
    this.brokers = (this.on?.brokers || BROKERS).map(u => new Broker(u, topics.map(t => `${topic}/${t}`), (d, b) => this.fromRelay(d, b), b => { for (const x of this.held.splice(0)) if (Date.now() - x.at < 5000) b.publish(x.to, x.out); this.onRelayUp(); }));
    this.wake = () => {
      if (document.visibilityState !== 'visible') return;
      for (const b of this.brokers) if (!b.up || Date.now() - b.heard > 25000) b.kick();
      this.onWake?.();
    };
    document.addEventListener('visibilitychange', this.wake);
    addEventListener('online', this.wake);
  }
  relay(to, msg, one) {
    // Queued so that messages leave in the order they were sent.
    this.outQ = this.outQ.then(async () => {
      if (!this.key) return;
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const body = enc.encode(JSON.stringify({ i: rid(10), f: this.id, m: msg }));
      const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, body));
      const out = new Uint8Array(12 + box.length); out.set(iv); out.set(box, 12);
      if (!this.online()) { if (!one) this.held = [...this.held, { to: `${this.topic}/${to}`, out, at: Date.now() }].slice(-20); return; } // a press in a short gap goes out the moment we are back
      const use = one && this.good?.up ? [this.good] : this.brokers;
      for (const b of use) b.publish(`${this.topic}/${to}`, out);
    }).catch(() => {});
  }
  online() { return !!this.brokers?.some(b => b.up); }
  fromRelay(data, broker) {
    this.inQ = this.inQ.then(async () => {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, this.key, data.slice(12));
      const { i, f, m } = JSON.parse(dec.decode(plain));
      if (this.seen.has(i)) return; // the same message also came through the other broker
      this.seen.add(i); this.good = broker; // the quicker of the two
      if (this.seen.size > 600) this.seen = new Set([...this.seen].slice(-300));
      this.receive(f, m, false);
    }).catch(() => {}); // not ours, or damaged: ignore
  }
  close() {
    this.dead = true; this.brokers?.forEach(b => b.close());
    document.removeEventListener('visibilitychange', this.wake); removeEventListener('online', this.wake);
    clearInterval(this.beat);
  }
}
function wire(ch, got, change) {
  ch.onmessage = e => { try { got(JSON.parse(e.data)); } catch (err) { console.error(err); } };
  ch.onopen = ch.onclose = change;
}

// ---- The TV: talks to any number of remotes ----
class TvLink extends Link {
  constructor(code, on) {
    super(code, 'tv'); this.on = on; this.peers = new Map();
    this.start(['tv']);
    this.beat = setInterval(() => {
      for (const p of this.peers.values()) if (now() - p.last > (p.direct ? 9000 : 20000)) this.drop(p.id);
    }, 2000);
  }
  onRelayUp() { this.relay('all', { t: '$up' }); }
  onWake() { this.moved = 0; for (const p of this.peers.values()) p.last = Date.now(); this.relay('all', { t: '$up' }); }
  receive(from, m, direct) {
    // This page said it is leaving. If it still answered, a phone would take it for the next page and its presses would be lost.
    if (now() - (this.moved || -1e9) < 6000) { if (m.t === 'key' && (m.k === 'home' || m.k === 'back') && this.on.late?.()) { this.moved = 0; this.relay('all', { t: '$up' }); } return; } // Home still calls it off
    let p = this.peers.get(from);
    if (m.t === '$hi') {
      const isNew = !p;
      if (!p) this.peers.set(from, p = { id: from });
      p.last = Date.now(); p.direct = false; p.screen = !!m.screen;
      this.relay('p/' + from, { t: '$yo' });
      if (m.s !== p.sess || now() - (p.asked || 0) > 4000) { p.sess = m.s; p.asked = now(); this.offer(p); }
      if (isNew) this.on.join?.(p);
      this.on.hello?.(p, m);
      const was = this.early?.[from]; if (was) { delete this.early[from]; for (const x of was) if (now() - x.at < 5000) this.receive(from, x.m, false); }
      return;
    }
    if (!p) { // pressed before we had met, for example while this page was still opening: keep it until the hello
      if (m.t[0] !== '$' && !m.q) { const e = this.early ||= {}; e[from] = [...(e[from] || []), { m, at: now() }].slice(-3); }
      this.relay('p/' + from, { t: '$up' }); return;
    }
    p.last = Date.now();
    if (m.t === '$ping') { p.direct = direct; this.send(from, { t: '$pong', n: m.n, w: Date.now() }); return; }
    if (m.t === '$bye') return this.drop(from);
    if (m.t === '$rtc') return this.offer(p);
    if (m.t === '$sdp') { if (m.n === p.n) p.pc?.setRemoteDescription(p.screen ? swift(m.d) : m.d).then(() => { p.ready = true; p.ice.splice(0).forEach(c => p.pc.addIceCandidate(c).catch(() => {})); }).catch(() => {}); return; }
    if (m.t === '$ice') { if (m.n === p.n) p.ready ? p.pc.addIceCandidate(m.c).catch(() => {}) : p.ice.push(m.c); return; }
    if (m.t[0] === '$') return;
    if (m.q) { if (m.q <= (p.q || 0)) return; p.q = m.q; }
    this.on.message(p, m);
  }
  async offer(p) {
    p.pc?.close(); p.q = 0;
    if (RELAY_ONLY || this.on.relayOnly || !window.RTCPeerConnection) return;
    const n = p.n = rid(6), pc = p.pc = new RTCPeerConnection({ iceServers: ICE });
    p.ice = []; p.ready = false;
    const film = p.screen && this.on.film?.(); // games and scenes are sent to other screens as live video
    if (film) for (const t of film.getTracks()) { t.contentHint = 'motion'; const s = pc.addTrack(t, film); try { const q = s.getParameters(); q.degradationPreference = 'maintain-framerate'; (q.encodings[0] ||= {}).maxBitrate = 5e6; s.setParameters(q).catch(() => {}); } catch {} }
    p.ch = pc.createDataChannel('main');
    p.fast = pc.createDataChannel('fast', { ordered: false, maxRetransmits: 0 });
    const got = m => { if (p.pc === pc) this.receive(p.id, m, true); };
    wire(p.ch, got, () => { this.on.path?.(p); });
    wire(p.fast, got, () => {});
    pc.onicecandidate = e => e.candidate && this.relay('p/' + p.id, { t: '$ice', n, c: e.candidate.toJSON() });
    try {
      await pc.setLocalDescription(await pc.createOffer());
      this.relay('p/' + p.id, { t: '$sdp', n, d: { type: 'offer', sdp: pc.localDescription.sdp } });
    } catch {}
  }
  drop(id) { const p = this.peers.get(id); if (!p) return; this.peers.delete(id); p.pc?.close(); this.on.leave?.(p); }
  send(id, m) {
    const p = this.peers.get(id); if (!p) return;
    // Answer on whichever path the phone last used.
    if (p.direct && p.ch?.readyState === 'open') p.ch.send(JSON.stringify(m));
    else this.relay('p/' + id, m);
  }
  all(m) { for (const id of this.peers.keys()) this.send(id, m); if (m.t === '$move') this.moved = now(); }
}

// ---- A remote: talks to one TV ----
class RemoteLink extends Link {
  constructor(code, id, hello, on) {
    super(code, id); this.hello = hello; this.on = on; this.state = 'connecting'; this.pong = 0; this.tries = 0; this.sess = rid(6);
    this.start(['p/' + id, 'all']);
    let n = 0;
    this.beat = setInterval(() => {
      n++;
      const quiet = now() - this.pong;
      if (this.direct && quiet > 6000) { this.pc?.close(); this.direct = false; this.set('relay'); this.hi(); }
      if (!this.direct && quiet > 5500) this.brokers?.forEach(b => b.probe());
      this.dark = this.direct || this.online() ? 0 : (this.dark || 0) + 1;
      if (this.dark > 1 && this.state !== 'connecting') this.set('lost'); // never say Connected when presses go nowhere
      if (!this.direct && quiet > 9500 && n % 3 === 0) { if (this.state !== 'connecting') this.set('lost'); this.hi(); }
      if (this.direct || n % 4 === 0) this.ping();
      if (this.state === 'relay' && n % 25 === 0 && this.tries++ < 6) this.relay('tv', { t: '$rtc' });
    }, 1000);
    addEventListener('pagehide', () => this.relay('tv', { t: '$bye' }));
  }
  set(s) {
    if (s === this.state) return; this.state = s; this.on.state?.(s);
    if (s === 'relay' || s === 'direct') for (const x of (this.later || []).splice(0)) if (now() - x.at < 6000) this.send(x.m);
  }
  hi() { if (document.visibilityState === 'visible') this.relay('tv', { t: '$hi', s: this.sess, ...this.hello }); }
  ping() { this.pingAt = performance.now(); this.send({ t: '$ping', n: this.pingAt }); }
  onRelayUp() { if (!this.direct) this.hi(); }
  onWake() { // was the phone just locked for a second, or is the channel really gone?
    const at = now();
    if (this.direct) { this.ping(); setTimeout(() => { if (this.pong < at) { this.direct = false; this.hi(); } }, 1200); }
    else this.hi();
  }
  receive(_, m, direct) {
    if (m.t === '$up') return this.hi();
    if (m.t === '$move') { this.pc?.close(); this.direct = false; this.set('moving'); this.pong = Date.now(); return; } // the iPad is changing page
    if (m.t === '$yo') { this.pong = Date.now(); if (!this.direct) this.set('relay'); return; }
    if (m.t === '$pong') {
      this.pong = Date.now(); const trip = performance.now() - m.n; this.rtt = Math.round(trip);
      if (m.w && trip <= (this.best || Infinity) * 1.15) { this.best = trip; this.offset = m.w + trip / 2 - Date.now(); } else if (this.best) this.best *= 1.02; // quickest answers tell the time best
      this.set(this.direct ? 'direct' : 'relay'); this.on.rtt?.(this.rtt); return;
    }
    if (m.t === '$sdp') return this.answer(m);
    if (m.t === '$ice') { if (m.n === this.n) this.ready ? this.pc.addIceCandidate(m.c).catch(() => {}) : this.ice.push(m.c); return; }
    this.pong = Date.now();
    this.on.message(m);
  }
  async answer({ n, d }) {
    if (RELAY_ONLY || !window.RTCPeerConnection) return;
    this.pc?.close(); this.n = n; this.ice = []; this.ready = false; this.direct = false;
    const pc = this.pc = new RTCPeerConnection({ iceServers: ICE });
    pc.onicecandidate = e => e.candidate && this.relay('tv', { t: '$ice', n, c: e.candidate.toJSON() });
    pc.ontrack = e => { try { e.receiver.jitterBufferTarget = 0; } catch {} this.on.film?.(e.streams[0] || new MediaStream([e.track])); };
    pc.ondatachannel = ({ channel }) => {
      const main = channel.label === 'main';
      this[main ? 'ch' : 'fast'] = channel;
      const change = () => {
        if (this.pc !== pc || !main) return;
        this.direct = channel.readyState === 'open';
        if (this.direct) { this.pong = Date.now(); this.set('direct'); this.ping(); }
        else { this.set('relay'); this.hi(); }
      };
      wire(channel, m => { if (this.pc === pc) this.receive('tv', m, true); }, change);
      if (channel.readyState === 'open') change();
    };
    try {
      await pc.setRemoteDescription(d);
      this.ready = true; this.ice.splice(0).forEach(c => pc.addIceCandidate(c).catch(() => {}));
      await pc.setLocalDescription(await pc.createAnswer());
      this.relay('tv', { t: '$sdp', n, d: { type: 'answer', sdp: pc.localDescription.sdp } });
    } catch {}
  }
  send(m) {
    if (m.t[0] !== '$' && (this.state === 'moving' || this.state === 'lost')) { this.later = [...(this.later || []), { m, at: now() }].slice(-3); return; } // pressed while the TV changes page: deliver it on arrival
    if (this.direct && this.ch?.readyState === 'open') this.ch.send(JSON.stringify(m)); else this.relay('tv', m);
  }
  // For joysticks: only the newest matters, so late or lost ones are dropped.
  quick(m) {
    m = { ...m, q: ++this.fastSeq };
    if (this.direct && this.fast?.readyState === 'open') this.fast.send(JSON.stringify(m));
    else this.relay('tv', m, true);
  }
  close() {
    this.relay('tv', { t: '$bye' });
    this.outQ.then(() => super.close());
    this.pc?.close(); this.direct = false;
  }
}


// ---- The second screen inside Netflix ----
// This iPad is signed in to Netflix itself and plays its own copy. We only press play and pause and skip, so that it stays level with the main screen.
function onFollow() {
  const el = document.createElement('div'); el.style.cssText = 'all:initial;position:fixed;left:50%;top:24px;transform:translateX(-50%);max-width:86vw;padding:12px 22px;border-radius:24px;background:#f4f4f5;color:#09090b;font:550 18px system-ui,sans-serif;text-align:center;z-index:2147483647;pointer-events:none;opacity:0;transition:opacity .2s';
  (document.body || root).append(el);
  let t; const say = (text, ms = 4000) => { el.textContent = text; el.style.opacity = 1; clearTimeout(t); if (ms) t = setTimeout(() => (el.style.opacity = 0), ms); };
  const home = COUCH.test(MARK.home) ? MARK.home : 'https://davu1davi.github.io/ipad-tv/';
  if (!/(^|\.)netflix\.com$/.test(location.hostname)) return say('This works on Netflix only. Open Couch to see everything else.', 8000);
  let id; try { id = sessionStorage.getItem('couch.fid'); if (!id) sessionStorage.setItem('couch.fid', id = rid(10)); } catch { id = rid(10); }
  let w = null, asked = '', askedAt = 0, hold = 0, off = [], quieted = null, gone = false, told = false, tapped = false, full = false;
  const path = u => { try { const x = new URL(u); return x.hostname.endsWith('netflix.com') && /^\/watch\/\d+$/.test(x.pathname) ? x.pathname : ''; } catch { return ''; } };
  const link = new RemoteLink(MARK.code, id, { name: 'iPad', screen: true, plays: 1 }, {
    brokers: MARK.brokers,
    message(m) {
      if (gone) return;
      if (m.t === 'scr' || m.t === 'state' && m.layer === 'ext' && m.ext !== 'Netflix') { gone = true; say('Back to Couch', 0); return setTimeout(() => { location.href = home; }, 300); } // the main screen left Netflix
      if (m.t !== 'state' || m.layer !== 'ext') return;
      if (!m.watch) return say('The computer needs the newest Couch add-on first. On your phone, tap More, then Update it.', 9000);
      const n = m.watch, was = w, same = was && n.u === was.u, d = same ? n.pos - target() : 0; w = n;
      if (!same) { told = false; base = []; settle = true; } else if (Math.abs(d) > 1.5) { jumped = true; base = []; } // someone skipped over there: go at once
      if (same && n.playing !== was.playing) { flip = Date.now(); base = []; }
      if (n.playing) { base.push(n.pos - n.at / 1000); if (base.length > 5) base.shift(); }
    },
  });
  let base = [], jumped = false, flip = 0, settle = true, lead = 1.6, skipAt = 0, easing = 0, easeTo = 0, was = 0, stubborn = 0; // lead: how long a skip takes to load here
  // Netflix keeps its own clock. Should the video on this iPad count from somewhere else, go by Netflix's.
  // Paused, started or skipped by hand on this iPad? Then the main screen does the same, instead of us undoing it.
  let ours = 0, touched = 0; const byHand = () => Date.now() - ours > 900 && Date.now() - touched < 1500; addEventListener('pointerup', e => { if (e.isTrusted) touched = Date.now(); }, true);
  for (const e of ['play', 'pause', 'seeked']) document.addEventListener(e, x => {
    if (gone || !w || x.target !== video() || !byHand()) return; const v = x.target;
    if (e === 'seeked') { if (Math.abs(spot(v) - target()) > 2.5) { link.send({ t: 'cmd', c: 'seek', v: Math.round(spot(v) * 10) / 10 }); hold = Date.now() + 1800; } }
    else if (w.playing === (e === 'pause')) { link.send({ t: 'cmd', c: 'toggle' }); hold = Date.now() + 1200; flip = Date.now() + 1000; }
  }, true);
  let skew = 0, skewAt = 0; const spot = v => { if (Date.now() - skewAt > 1000 && !v.seeking && v.readyState > 2) { skewAt = Date.now(); try { const k = player().getCurrentTime() / 1000 - v.currentTime; skew = Math.abs(k) > 1.2 ? k : 0; } catch { skew = 0; } } return v.currentTime + skew; };
  const clock = () => Date.now() + (link.offset || 0), mid = a => [...a].sort((x, y) => x - y)[a.length >> 1], target = () => w.playing && base.length ? mid(base) + clock() / 1000 : w.pos;
  const video = () => [...document.querySelectorAll('video')].filter(v => v.duration > 0).sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
  addEventListener('pointerup', e => { if (!e.isTrusted) return; tapped = true; if (w && video()) { const c = s => `${s / 60 | 0}:${String(Math.floor(s % 60)).padStart(2, '0')}`; say(`Main screen ${c(target())}, this iPad ${c(spot(video()))}`, 6000); } if (!document.fullscreenElement && !document.webkitFullscreenElement && !full) try { full = true; (root.requestFullscreen || root.webkitRequestFullscreen)?.call(root)?.catch?.(() => {}); } catch {} }, true);
  say('Looking for the main screen', 0);
  // Netflix's own player. It can hold several: trailers, and the next episode getting ready. We want the one for this address.
  const player = () => { try {
    const all = window.netflix.appContext.state.playerApp.getAPI().videoPlayer, ps = all.getAllPlayerSessionIds().filter(i => !/^motion|billboard|preview/i.test(i)).map(i => all.getVideoPlayerBySessionId(i)).filter(Boolean), id = location.pathname.split('/').pop();
    return ps.find(p => { try { return String(p.getMovieId()) === id; } catch {} }) || ps.at(-1) || null;
  } catch { return null; } };
  let way = 0, from = null; // ways to skip, best first; when one turns out to do nothing we go on to the next
  const skip = (v, by) => {
    ours = Date.now();
    from = { at: Date.now(), t: v.currentTime, by };
    const p = way === 0 && player(); if (way === 0 && !p) way = 1;
    if (way === 0) try { return p.seek(Math.max(0, Math.min(p.getDuration() - 1000, p.getCurrentTime() + by * 1000))); } catch { way = 1; }
    if (way === 1) { // press its own 10 second buttons
      for (const e of ['pointermove', 'mousemove']) v.dispatchEvent(new MouseEvent(e, { bubbles: true, composed: true, clientX: innerWidth / 2, clientY: innerHeight / 2 }));
      setTimeout(() => { const b = document.querySelector(by < 0 ? '[data-uia="control-back10"]' : '[data-uia="control-forward10"]'); for (let i = 0; b && i < Math.min(60, Math.round(Math.abs(by) / 10)); i++) b.click(); }, 150);
    }
  };
  const worked = v => { if (!from || Date.now() - from.at < 2000) return; const f = from; from = null; if (way < 2 && Math.abs(f.by) > 2 && Math.abs(v.currentTime - f.t - f.by) > Math.abs(f.by) * .5 + 4) way++; };
  const tick = () => {
    if (gone || !w) return;
    const now = Date.now(), want = path(w.u), here = location.pathname.replace(/\/$/, ''), v = here.startsWith('/watch/') ? video() : null;
    if (!want) { if (v && !v.paused) v.pause(); if (told !== 'wait') { told = 'wait'; say('Pick something on the main screen. It starts here too.', 6000); } return; }
    if (!here.endsWith(want) && !(asked === want && now - askedAt > 6000 && v)) {
      if (asked !== want) { asked = want; askedAt = now; say('Changing to the same show'); history.pushState(null, '', want); dispatchEvent(new PopStateEvent('popstate', { state: null })); } // without a full reload, which would need the bookmark again
      return;
    }
    if (!v) { if (asked === want && now - askedAt > (document.querySelector('.watch-video video, video[src^="blob:"]') ? 30000 : 9000)) { askedAt = now + 1e9; say('Tap Couch in Favorites once more when it opens', 0); setTimeout(() => location.reload(), 1200); } else if (!asked && told !== 'who') { told = 'who'; say("Choose who's watching, if it asks", 9000); } return; }
    if (v !== quieted) { quieted = v; v.muted = true; off = []; settle = true; easing = 0; } // one sound in the car: the main screen's
    const ready = !v.seeking && v.readyState > 2, pace = x => { if (v.playbackRate !== x) v.playbackRate = x; }, calmly = () => { easing = 0; off = []; pace(1); };
    const leap = to => { calmly(); skipAt = now; settle = true; hold = now + 400; skip(v, to - spot(v)); };
    if (jumped) { jumped = false; if (Math.abs(spot(v) - target()) > 1 && way === 0) return leap(w.playing ? target() + lead : w.pos); calmly(); }
    if (!w.playing) { // a hiccup over there is not a pause yet
      if (now - flip < 250 || now < hold) return; calmly(); settle = true;
      if (!v.paused) { ours = now; v.pause(); hold = now + 300; } else if (ready && way === 0 && Math.abs(spot(v) - w.pos) > 1.5) { hold = now + 2000; leap(w.pos); }
      return;
    }
    if (told !== 'on') { told = 'on'; say('In step with the main screen, sound comes from there' + (tapped ? '' : '. Tap once for full screen'), 5000); }
    if (now < hold) return;
    if (!ready) { if (skipAt && now - skipAt > 8000) skipAt = 0; if (v.paused && !skipAt) { hold = now + 900; (ours = Date.now(), v.play()).catch(() => say('Tap the screen once to start', 6000)); } return; }
    const d = spot(v) - target(); // above zero: we are ahead
    if (skipAt) { // it has loaded: learn how long that took, for the next skip
      if (now - skipAt < 12000 && Math.abs(d) < 8) lead = Math.max(.5, Math.min(5, d < 0 ? lead - d + .25 : lead - Math.max(0, d - .5) * .5)); skipAt = 0;
    }
    worked(v);
    if (v.paused) { // ahead: wait on a still picture for the main screen to come along, then go exactly then
      if (d > 5 || d < -3 && way === 0) return leap(target() + lead);
      hold = now + Math.max(0, d) * 1000 + 350; settle = false; off = [];
      setTimeout(() => { if (!gone && w.playing && v.paused) (ours = Date.now(), v.play()).catch(() => say('Tap the screen once to start', 6000)); }, Math.max(0, d * 1000 - 40)); return;
    }
    if (settle) { settle = false; if (way === 0 && d > .25 && d < 5) { ours = now; v.pause(); hold = now + 60; return; } }
    if (easing) { if (now < easing && (way || Math.abs(d) < 3.5)) return; calmly(); hold = now + 250; return; }
    off.push(d); if (off.length > 5) off.shift(); if (off.length < 5) return;
    const m = mid(off), big = Math.abs(m);
    if (easeTo) { stubborn = big > .3 && big > was * .7 ? stubborn + 1 : 0; easeTo = 0; } // the last change of speed did nothing?
    if (big < .05) return;
    if (way === 0 && (big > 3 || stubborn > 1 && big > .5)) { stubborn = 0; return leap(target() + lead); }
    if (way === 1 && big > 12) { hold = now + 2500; off = []; return skip(v, -m); }
    // A little faster or slower for just as long as it takes. No reloading, and with the sound off nobody notices.
    const x = way && big > 4 ? (m < 0 ? 1 : .5) : big > 1 ? .25 : big > .25 ? .12 : .06; if (way && big > 1) say(`Catching up, ${Math.round(big)} s to go`, 1500);
    was = big; easeTo = 1; off = []; easing = now + Math.min(way ? 8000 : 15000, big / x * 1000); pace(m < 0 ? 1 + x : 1 - x);
  };
  setInterval(tick, 100);
  addEventListener('pagehide', () => { gone = true; });
}

// ---- Couch helper: lets the phone remote drive the streaming sites, inside Safari on the iPad. ----
const root = document.documentElement;
const COUCH = /^(https:\/\/raw\.githack\.com\/davu1davi\/ipad-tv\/|https:\/\/davu1davi\.github\.io\/ipad-tv\/|http:\/\/localhost:\d+\/)/;
const HOSTS = ['netflix.com', 'youtube.com', 'spotify.com', 'disneyplus.com', 'hulu.com', 'primevideo.com', 'amazon.com', 'hbomax.com', 'max.com', 'peacocktv.com', 'paramountplus.com', 'apple.com', 'tubitv.com', 'espn.com', 'crunchyroll.com', 'twitch.tv', 'tiktok.com'];
const okHost = u => { try { const x = new URL(u); return (typeof EXTENSION !== 'undefined' && /^https?:$/.test(x.protocol) || x.protocol === 'https:' && (HOSTS.some(d => x.hostname === d || x.hostname.endsWith('.' + d)))) || (x.hostname === 'localhost' && location.hostname === 'localhost'); } catch { return false; } };
// Two ways in: the Userscripts extension (GM), or a Safari bookmark that loads live.js (window.__couch).
const MARK = typeof BOOKMARK !== 'undefined' && window.__couch;
const load = async () => { if (MARK) return { url: location.href, saver: true, sid: 'mark', at: Date.now(), ...NAMES.find(n => n.re.test(location.hostname)), ...MARK }; try { return JSON.parse(await GM.getValue('session', 'null')); } catch { return null; } };
const EXT = typeof EXTENSION !== 'undefined'; // the Chrome add-on: it can also keep the window full screen
const full = () => EXT && chrome.runtime.sendMessage('full').catch(() => {});
const resize = () => EXT && chrome.runtime.sendMessage('window').catch(() => {}); // full screen on or off, from the phone
// Chrome lets a page make sound only after someone has pressed something on it. The add-on can make that one press, so nobody has to reach for the computer.
const awake = () => !EXT || !!navigator.userActivation?.hasBeenActive;
let waking = null;
const wakeUp = () => awake() ? Promise.resolve(true) : waking ||= (async () => {
  try { await chrome.runtime.sendMessage('touch'); for (let i = 0; i < 20 && !awake(); i++) await new Promise(r => setTimeout(r, 50)); } catch {}
  waking = null; return awake();
})();
const NAMES = [['Netflix', '#d40914', /netflix\.com$/], ['Disney+', '#1b4fd1', /disneyplus\.com$/], ['Hulu', '#1ce783', /hulu\.com$/], ['Prime Video', '#1a98ff', /(primevideo|amazon)\.com$/], ['HBO Max', '#6a5cff', /(hbomax|max)\.com$/], ['Paramount+', '#0a5cff', /paramountplus\.com$/], ['Tubi', '#8b3dff', /tubitv\.com$/], ['ESPN', '#d11a22', /espn\.com$/], ['Crunchyroll', '#f47521', /crunchyroll\.com$/], ['This page', '#33333a', /./]].map(([name, c, re]) => ({ name, c, re }));
const save = s => MARK ? Promise.resolve() : GM.setValue('session', JSON.stringify(s));


// Volume for a page's own player. An iPad ignores the normal volume setting, so the sound goes through a control of ours.
// Never on copy-protected players: those would simply fall silent.
const OPEN = /(^|\.)(youtube\.com|twitch\.tv|tiktok\.com)$|^localhost$/;
const mixer = (() => {
  let ac; const mine = new WeakMap(), locked = new WeakSet();
  for (const e of ['encrypted', 'webkitneedkey']) document.addEventListener(e, x => locked.add(x.target), true);
  const ready = async () => {
    try { navigator.audioSession.type = 'playback'; } catch {}
    ac ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state !== 'running') await Promise.race([ac.resume(), new Promise(r => setTimeout(r, 400))]).catch(() => {});
    return ac.state === 'running';
  };
  addEventListener('pointerup', e => { if (e.isTrusted && OPEN.test(location.hostname)) ready(); }, true);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && ac?.resume());
  return async (el, v) => { // returns nothing when it worked, or why not
    if (!el) return 'locked';
    if (!mine.has(el)) {
      const want = v / 100 === 1 ? .99 : v / 100; el.volume = want; if (Math.abs(el.volume - want) < .02 && !/novol/.test(location.search)) return; // not an iPad
      if (!OPEN.test(location.hostname) || locked.has(el) || el.mediaKeys || el.webkitKeys || !(el.srcObject || /^(blob:|$)/.test(el.currentSrc) || el.currentSrc.startsWith(location.origin))) return 'locked';
      if (!await ready()) return 'tap';
      try { const g = ac.createGain(); ac.createMediaElementSource(el).connect(g).connect(ac.destination); mine.set(el, g); } catch { return 'locked'; }
    }
    if (ac.state !== 'running' && !await ready()) return 'tap';
    mine.get(el).gain.value = (v / 100) ** 1.6;
  };
})();
// Inside the YouTube or Twitch player on the Couch page: only listens for the volume.
function onFrame() {
  if (!OPEN.test(location.hostname)) return;
  addEventListener('message', async e => {
    if (e.data?.couch !== 'vol' || e.data.v == null || !/^(https:\/\/raw\.githack\.com|https:\/\/davu1davi\.github\.io|http:\/\/localhost:\d+)$/.test(e.origin)) return;
    const v = [...document.querySelectorAll('video')].sort((a, b) => b.clientWidth - a.clientWidth)[0];
    e.source.postMessage({ couch: 'vol', note: await mixer(v, Math.max(0, Math.min(100, +e.data.v || 0))) }, e.origin);
  });
}

// On the Couch page itself: say we are here, carry a request over to the site, hand back what the phone asked for.
function onCouch() {
  if (!EXT) root.dataset.couchHelper = '1';
  else {
    // The first add-on (1.1) could end up installed twice. It writes '1' here; we write '2', so its presence shows.
    const older = () => { if (root.dataset.couchHelper === '1') { root.dataset.couchOld = '1'; dispatchEvent(new Event('couch-old')); } };
    older(); root.dataset.couchHelper = '2'; setTimeout(older, 1200);
    root.dataset.couchFull = '2'; root.dataset.couchVersion = chrome.runtime.getManifest().version; addEventListener('couch-full', full); addEventListener('couch-window', resize); addEventListener('couch-touch', wakeUp); dispatchEvent(new Event('couch-here'));
  }
  addEventListener('couch-go', async () => {
    let d; try { d = JSON.parse(root.dataset.couchGo); } catch { return; }
    if (!okHost(d.url) || !COUCH.test(d.home)) return;
    await save({ ...d, sid: rid(8), at: Date.now() });
    if (EXT) await chrome.runtime.sendMessage({ site: 1 }).catch(() => {}); // the add-on may now work in this tab, and in no other
    full(); location.href = d.url;
  });
  if (EXT) { const stay = () => chrome.runtime.sendMessage({ home: 1 }).catch(() => {}); stay(); addEventListener('couch-stay', stay); }
  const ready = async () => {
    const s = await load(); if (!s) return;
    await save(null);
    if (s.failed) { root.dataset.couchFailed = String(s.failed).slice(0, 60); dispatchEvent(new Event('couch-failed')); }
    if (s.pending) { root.dataset.couchPending = JSON.stringify(s.pending); dispatchEvent(new Event('couch-pending')); }
  };
  root.dataset.couchReady ? ready() : addEventListener('couch-ready', ready, { once: true });
}

// ---------- websites people added themselves ----------
const KNOWN = HOSTS.some(d => location.hostname === d || location.hostname.endsWith('.' + d)), ANY = EXT && !KNOWN; // ANY: a site we know nothing about
const guarded = new WeakSet(); if (EXT) document.addEventListener('encrypted', e => guarded.add(e.target), true); // copy-protected: those are left alone
// Sends the picture of one video to the second screens, live. The sound stays here.
class Caster {
  constructor(tell) { this.tell = tell; this.to = new Map(); }
  start(id, v, page) {
    this.stop(id); let track = page;
    if (!page) try { if (v.mediaKeys || guarded.has(v)) return this.tell({ id, no: 'locked' }); if (this.v !== v || this.src !== v.currentSrc || this.track?.readyState !== 'live') { this.track = v.captureStream().getVideoTracks()[0]; this.v = v; this.src = v.currentSrc; } track = this.track; }
    catch (e) { return this.tell({ id, no: e.name === 'SecurityError' ? 'refused' : 'locked' }); }
    if (!track) return this.tell({ id, no: 'wait' });
    const wide = page ? 1 : Math.max(1, (v.videoWidth || 1280) / 1280);
    const n = rid(6), pc = new RTCPeerConnection({ iceServers: ICE }), x = { n, pc, ice: [], v }; this.to.set(id, x); track.contentHint = page ? 'detail' : 'motion';
    const s = pc.addTrack(track, new MediaStream([track])); pc.onicecandidate = e => e.candidate && this.tell({ id, n, c: e.candidate.toJSON() });
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'connected' && this.to.get(id) === x) this.tell({ id, up: 1 }); if (/failed|closed/.test(pc.connectionState) && this.to.get(id) === x) { this.stop(id); this.tell({ id, lost: 1 }); } };
    try { const q = s.getParameters(); q.degradationPreference = 'maintain-framerate'; Object.assign(q.encodings[0] ||= {}, { maxBitrate: 4e6, scaleResolutionDownBy: wide }); s.setParameters(q).catch(() => {}); } catch {}
    pc.createOffer().then(d => pc.setLocalDescription(d)).then(() => this.tell({ id, n, d: { type: 'offer', sdp: pc.localDescription.sdp } })).catch(() => this.stop(id));
  }
  got(id, m) { const x = this.to.get(id); if (!x || m.n !== x.n) return; if (m.d) x.pc.setRemoteDescription(swift(m.d)).then(() => { x.ok = true; x.ice.splice(0).forEach(c => x.pc.addIceCandidate(c).catch(() => {})); }).catch(() => {}); else if (m.c) x.ok ? x.pc.addIceCandidate(m.c).catch(() => {}) : x.ice.push(m.c); }
  stop(id) { const x = this.to.get(id); this.to.delete(id); x?.pc.close(); }
  end() { for (const id of [...this.to.keys()]) this.stop(id); }
}
// Inside a frame on such a site, where the player often is: tell the page around it what plays, and do what it asks.
async function onInner() {
  if (!EXT || !await chrome.runtime.sendMessage({ mine: 1 }).catch(() => false)) return;
  const up = m => chrome.runtime.sendMessage({ up: m }).catch(() => {}), area = v => v.clientWidth * v.clientHeight + (v.paused ? 0 : 1e4);
  const vid = () => [...document.querySelectorAll('video')].filter(v => v.clientWidth > 120).sort((a, b) => area(b) - area(a))[0];
  const cast = new Caster(m => up({ cast: m }));
  const report = () => { const v = vid(); up({ iw: innerWidth, ih: innerHeight, v: v && { paused: v.paused, t: v.currentTime, d: v.duration === Infinity ? -1 : v.duration || 0, muted: v.muted, vol: v.volume, w: v.clientWidth, h: v.clientHeight, rs: v.readyState, lock: !!v.mediaKeys || guarded.has(v), src: v.currentSrc.slice(-60) } }); };
  for (const e of ['play', 'playing', 'pause', 'seeked', 'loadedmetadata', 'volumechange']) document.addEventListener(e, report, true);
  chrome.runtime.onMessage.addListener(({ down: m }) => {
    if (!m) return; const v = vid();
    if (m.cast) m.cast.go ? v && cast.start(m.cast.id, v) : m.cast.stop ? cast.stop(m.cast.id) : cast.got(m.cast.id, m.cast);
    else if (!v) return; else if (m.play) v.play().then(() => up({ done: m.play }), e => up({ done: m.play, err: e.name }));
    else if (m.pause) v.pause(); else if (m.to != null) v.currentTime = m.to; else if (m.muted != null) v.muted = m.muted; else if (m.vol != null) v.volume = m.vol;
    setTimeout(report, 120);
  });
  report(); setInterval(report, 1000);
}
// What the page around it sees of that video: it answers like a video of its own.
class Inner {
  constructor(f) { this.f = f; this.tagName = 'VIDEO'; this.far = true; this.waits = new Map(); this.parentElement = null; }
  down(m) { chrome.runtime.sendMessage({ down: m, f: this.f }).catch(() => {}); }
  take(m) { this.at = Date.now(); this.iw = m.iw; this.ih = m.ih; this.m = m.v; }
  get fresh() { return !!this.m && Date.now() - this.at < 3500; }
  get frame() { const d = e => { const r = e.getBoundingClientRect(); return Math.abs(r.width - this.iw) + Math.abs(r.height - this.ih); }; return [...document.querySelectorAll('iframe')].filter(e => e.clientWidth > 120).sort((a, b) => d(a) - d(b))[0]; }
  get isConnected() { return this.fresh; }
  get currentSrc() { return this.m.src || 'x'; } get srcObject() { return null; } get readyState() { return this.m.rs; } get seeking() { return false; }
  get paused() { return this.m.paused; } get duration() { return this.m.d < 0 ? Infinity : this.m.d || NaN; }
  get currentTime() { return this.m.t + (this.m.paused ? 0 : (Date.now() - this.at) / 1000); } set currentTime(t) { this.m.t = t; this.at = Date.now(); this.down({ to: t }); }
  get muted() { return this.m.muted; } set muted(x) { this.m.muted = x; this.down({ muted: x }); }
  get volume() { return this.m.vol; } set volume(x) { this.m.vol = x; this.down({ vol: x }); }
  pause() { this.m.paused = true; this.down({ pause: 1 }); }
  play() { const k = rid(4); return new Promise((ok, no) => { this.waits.set(k, e => e ? no(Object.assign(new Error(e), { name: e })) : (this.m.paused = false, ok())); this.down({ play: k }); setTimeout(() => { if (this.waits.delete(k)) no(new Error('quiet')); }, 2500); }); }
  done(k, err) { const f = this.waits.get(k); this.waits.delete(k); f?.(err); }
  getBoundingClientRect() { return this.frame?.getBoundingClientRect() || new DOMRect(); }
  dispatchEvent() {}
}

// Netflix breaks if anyone moves its video directly, so skipping goes through Netflix's own player. Runs in the page itself.
function netflixSeek({ by, to }) {
  try {
    const all = window.netflix.appContext.state.playerApp.getAPI().videoPlayer, p = all.getVideoPlayerBySessionId(all.getAllPlayerSessionIds().find(i => i.startsWith('watch-')));
    if (by != null || to != null) p.seek(Math.max(0, Math.min(p.getDuration() - 1000, to != null ? to * 1000 : p.getCurrentTime() + by * 1000)));
    return !!p;
  } catch { return false; }
}

async function onSite() {
  const s = await load(); // below: Back and then Home pressed quickly can land here on the way home. Finish the trip.
  if (EXT && s && !s.code && s.home && COUCH.test(s.home) && Date.now() - s.at < 12000 && await chrome.runtime.sendMessage({ mine: 1 }).catch(() => false)) { location.href = s.home; return; }
  if (!s?.code) return; // opened by hand, not from Couch: leave the page alone
  let mineTab; try { mineTab = sessionStorage.getItem('couch.sid') === s.sid; } catch {}
  if (!mineTab && Date.now() - s.at > (EXT ? 18e5 : 120000)) return;
  try { sessionStorage.setItem('couch.sid', s.sid); } catch {}
  s.start ||= location.pathname;
  if (EXT) root.dataset.couchExt = '1';
  const beat = () => { s.at = Date.now(); save(s); }; beat();
  let gone = false; const timer = setInterval(() => !gone && document.visibilityState === 'visible' && beat(), 15000);

  // ---------- what we draw: a ring around the choice, short messages, reactions ----------
  const hostEl = document.createElement('div'); hostEl.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none';
  const ui = hostEl.attachShadow({ mode: 'open' });
  const css = document.createElement('style');
  css.textContent = '#r{position:fixed;left:0;top:0;border-radius:10px;box-shadow:0 0 0 3px #fff,0 0 0 6px rgba(0,0,0,.55),0 0 34px rgba(255,255,255,.35);opacity:0;transition:transform .14s ease-out,width .14s,height .14s,opacity .2s}#r.on{opacity:1}#p{position:fixed;left:0;top:0;width:26px;height:26px;margin:-3px 0 0 -3px;opacity:0;transition:opacity .25s,transform .05s linear;filter:drop-shadow(0 1px 3px rgba(0,0,0,.7))}#p.on{opacity:1}#m{position:fixed;left:50%;top:24px;transform:translateX(-50%);padding:11px 20px;border-radius:22px;background:#f4f4f5;color:#09090b;font:550 17px system-ui,sans-serif;opacity:0;transition:opacity .2s;white-space:nowrap}#m.on{opacity:1}.f{position:fixed;bottom:-80px;font-size:60px;animation:f 3.2s ease-out forwards}@keyframes f{70%{opacity:1}to{transform:translateY(-88vh);opacity:0}}';
  const ring = document.createElement('div'); ring.id = 'r'; const msg = document.createElement('div'); msg.id = 'm';
  const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), tip = document.createElementNS(arrow.namespaceURI, 'path'); arrow.id = 'p'; arrow.setAttribute('viewBox', '0 0 24 24'); tip.setAttribute('d', 'M3 3l7 18 2.6-7.4L20 11z'); tip.setAttribute('fill', '#fff'); tip.setAttribute('stroke', '#09090b'); tip.setAttribute('stroke-width', '1.6'); tip.setAttribute('stroke-linejoin', 'round'); arrow.append(tip);
  ui.append(css, ring, msg, arrow); const settleIn = () => { const top = document.fullscreenElement && !/^(IFRAME|VIDEO)$/.test(document.fullscreenElement.tagName) ? document.fullscreenElement : document.body || root; if (!hostEl.isConnected || EXT && hostEl.parentNode !== top) top.append(hostEl); }; settleIn(); if (EXT) setInterval(settleIn, 1000); // some sites rebuild the whole page
  let msgTimer; const say = (t, ms = 2600) => { msg.textContent = t; msg.classList.add('on'); clearTimeout(msgTimer); if (ms) msgTimer = setTimeout(() => msg.classList.remove('on'), ms); };
  const react = e => { const f = document.createElement('div'); f.className = 'f'; f.textContent = e; f.style.left = 8 + Math.random() * 80 + '%'; ui.append(f); setTimeout(() => f.remove(), 3300); };

  // ---------- what is special about Netflix and Prime Video ----------
  const netflix = /(^|\.)netflix\.com$/.test(location.hostname), prime = /(^|\.)(primevideo|amazon)\.com$/.test(location.hostname);
  const calm = netflix || prime; // resting on a title there opens a preview that gets in the way, so we don't pretend to be a mouse
  const HOP = { left: '[data-testid="left-arrow"],.handlePrev,button[aria-label*="previous" i]', right: '[data-testid="right-arrow"],.handleNext,button[aria-label*="next" i],button[aria-label*="see more" i]' };
  const PLAY = '[data-uia="play-button"],[data-uia*="play-button"],[data-testid="dp-atf-play-button"],[data-testid="dp-atf-play-button"] a,[data-testid="play"]';
  const SKIPS = '[data-uia^="player-skip-"],[data-uia^="next-episode-seamless-button"],[data-uia="interrupt-autoplay-continue"],button[class*="skipelement"],[class*="nextupcard-button"]';
  const NEXT = '[data-uia="control-next"],[class*="next-episode-button"],[class*="nexttitle-button"]';
  const NAMED = '[data-uia="video-title"],[class*="atvwebplayersdk-title-text"]';
  const nf = m => { // ask the page's own Netflix player
    if (!netflix) return false; if (!EXT) return netflixSeek(m);
    delete root.dataset.couchNf; dispatchEvent(new CustomEvent('couch-nf', { detail: JSON.stringify(m) })); return root.dataset.couchNf === '1';
  };

  // ---------- finding things on the page ----------
  let hidden = [], scanned = -1e9; // hosts of shadow roots. Finding them reads the whole page, so one look serves for a moment
  const hosts = node => { const out = []; for (const el of node.querySelectorAll('*')) if (el.shadowRoot && el !== hostEl) out.push(el, ...hosts(el.shadowRoot)); return out; };
  const deep = function* (node, sel) { // some players hide their buttons inside shadow roots
    yield* node.querySelectorAll(sel);
    if (performance.now() - scanned > 400) { hidden = hosts(document); scanned = performance.now(); }
    for (const el of hidden) if (el.isConnected) yield* el.shadowRoot.querySelectorAll(sel);
  };
  const box = el => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height, x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  const EPISODE = '[data-testid="episodes-playbutton"]'; // Prime hides these until a mouse is over the picture
  const shown = el => { const r = box(el); if (r.w < 14 || r.h < 14) return false; if (prime && el.matches(EPISODE)) return true; const c = getComputedStyle(el); return c.visibility !== 'hidden' && c.display !== 'none' && c.pointerEvents !== 'none' && !el.disabled && el.getAttribute('aria-hidden') !== 'true'; };
  const PICK = 'a[href],button,input:not([type=hidden]),textarea,select,summary,[role=button],[role=link],[role=menuitem],[role=menuitemradio],[role=tab],[role=option],[role=switch],[role=checkbox],[tabindex="0"],[data-uia="dropdown-menu-item"],[data-uia="dropdown-menu"] li,[data-uia^="subtitle-item"],[data-uia^="audio-item"]';
  // Prime puts a button and a link on top of each other for every title, and arrows at the ends of rows: only the link counts.
  const doubled = el => { if (!calm) return false; if (el.matches(HOP.left + ',' + HOP.right) && !el.closest('#dv-web-player,.watch-video')) return true; const c = prime && el.closest('[data-testid="card"],[data-testid="super-carousel-card"]'), a = c && c.querySelector('a[href*="/detail/"]'); return !!a && a !== el; };
  const dialogOpen = () => [...deep(document, '[role=dialog],[aria-modal=true],dialog[open]')].filter(d => shown(d) && !d.closest('.mini-modal') && !d.querySelector('.mini-modal')).at(-1);
  const choices = () => {
    // A menu can be a tick box tucked out of sight, with only its label to see: then the label is what we choose.
    const H = innerHeight, face = el => { if (!/^(checkbox|radio)$/.test(el.type) || shown(el)) return el; const l = el.labels?.[0]; return l && box(l).w >= 14 && box(l).h >= 14 && getComputedStyle(l).visibility !== 'hidden' && !l.querySelector(PICK) ? l : el; };
    const all = [...deep(document, PICK)].map(face).filter(el => { const r = box(el); return r.t < H * 2 && r.t + r.h > -H && r.w < innerWidth * .98 && (el.tagName === 'LABEL' || shown(el)) && !doubled(el); });
    const dialog = dialogOpen();
    if (ANY) { let n = 0; for (const el of document.querySelectorAll('div,span,img,li,svg,article,figure,i,p')) { if (++n > 6000) break; const r = el.getBoundingClientRect(); if (r.width < 24 || r.height < 18 || r.width > innerWidth * .98 || r.top > H * 1.6 || r.bottom < -H * .6) continue; if (getComputedStyle(el).cursor !== 'pointer' || el.parentElement && getComputedStyle(el.parentElement).cursor === 'pointer' || el.closest(PICK) || !shown(el)) continue; if (!el.querySelector(PICK)) all.push(el); } }
    if (ANY) all.push(...[...document.querySelectorAll('iframe,video')].filter(el => box(el).w > 200 && box(el).h > 110 && shown(el))); // a player can be a frame
    const inside = dialog && all.filter(el => dialog.contains(el));
    return inside?.length ? inside : all.filter(el => !(all.includes(el.parentElement) && box(el.parentElement).w - box(el).w < 8));
  };
  const inner = new Map(); // players inside frames, on websites people added
  const video = () => { let best = null, size = 0; for (const v of deep(document, 'video,audio')) { const r = box(v), n = r.w * r.h + (v.paused ? 0 : 1e4) + (v.duration ? 1 : 0); if (n > size) { best = v; size = n; } } for (const v of inner.values()) if (v.fresh && v.m.w * v.m.h + (v.paused ? 0 : 1e4) + 1 > size) { best = v; size = v.m.w * v.m.h + (v.paused ? 0 : 1e4) + 1; } return best; };
  // A real show, not the silent trailer behind a browse page: go by the address first, then by length and sound.
  const showing = () => !!document.querySelector('.dv-player-fullscreen') || /(^|\/)(watch|play|playback|player|shorts|live|video|videos|site-watch\.html)(\/|$)/i.test(location.pathname) && !/\/(home|browse|hub)(\/|$)/i.test(location.pathname);
  const watching = v => {
    if (!v || v.tagName !== 'VIDEO' || !(v.currentSrc || v.srcObject || v.duration)) return false;
    if (ANY) { const r = box(v); return r.w > innerWidth * .3 && r.h > innerHeight * .25 && !v.muted && (v.duration > 60 || v.duration === Infinity) && (!v.paused || v.currentTime > 0); }
    const r = box(v), known = showing(); if (r.w < innerWidth * (known ? .4 : .8) || r.h < innerHeight * (known ? .25 : .45)) return false;
    return known || (!v.muted && (v.duration > 600 || v.duration === Infinity));
  };
  const label = el => (el.getAttribute('aria-label') || el.dataset.uia || el.textContent || '').trim().slice(0, 60);
  const button = re => [...deep(document, 'button,[role=button],a[href]')].find(el => (re.test(label(el)) || re.test(el.textContent.trim())) && shown(el));
  const first = sel => [...deep(document, sel)].find(shown);

  // ---------- moving and pressing ----------
  let at = null, browse = false, ringLoop;
  const place = () => { if (!at?.isConnected) return ring.classList.remove('on'); const r = box(at); ring.style.transform = `translate(${r.l - 3}px,${r.t - 3}px)`; ring.style.width = r.w + 6 + 'px'; ring.style.height = r.h + 6 + 'px'; ring.classList.add('on'); };
  const follow = () => { cancelAnimationFrame(ringLoop); const end = performance.now() + 900, go = () => { place(); if (performance.now() < end) ringLoop = requestAnimationFrame(go); }; go(); };
  const mouse = (el, type, C = MouseEvent) => { const r = box(el); el.dispatchEvent(new C(type, { bubbles: true, cancelable: true, composed: true, clientX: r.x, clientY: r.y, pointerId: 1, isPrimary: true })); };
  let looking = 0;
  function choose(el) {
    if (at?.isConnected) { mouse(at, 'mouseout'); mouse(at, 'mouseleave'); }
    at = el; el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' }); const quietly = calm && !browse;
    try { if (!/^(INPUT|TEXTAREA)$/.test(el.tagName)) el.focus({ preventScroll: true }); } catch {}
    if (!quietly) { mouse(el, 'pointerover', PointerEvent); mouse(el, 'mouseover'); mouse(el, 'mousemove'); } follow();
    clearTimeout(looking); looking = setTimeout(() => { // a turned row can hide the title we went back to: take the nearest one in sight
      if (gone || turning || at !== el || !el.isConnected) return; const a = box(el); if (!a.w || a.x > 0 && a.x < innerWidth) return;
      const near = choices().filter(e => { const b = box(e); return e !== el && b.x > 0 && b.x < innerWidth && Math.abs(b.y - a.y) < a.h * .6; }).sort((p, q) => Math.abs(box(p).x - a.x) - Math.abs(box(q).x - a.x))[0];
      if (near) choose(near);
    }, 700);
  }
  // Rows on Netflix and Prime turn like pages. Press their own arrow, then carry on from the title that comes into view.
  let turning = false;
  function turn(dir, target) {
    let row = at, arrow; for (let i = 0; i < 12 && row && !arrow; i++) { row = row.parentElement; if (!row || row === document.body || box(row).h > innerHeight * .9) return false; arrow = [...row.querySelectorAll(HOP[dir])].find(a => a !== at && !a.disabled && a.getAttribute('aria-disabled') !== 'true' && a.dataset.disabled !== 'true'); }
    if (!arrow) return false;
    const y0 = box(at).y, h = box(at).h, from = at, href = target?.getAttribute('href'); turning = true; arrow.click();
    setTimeout(() => {
      turning = false;
      // The page may have been scrolling when the key came, so look where the row is now, not where it was.
      const still = e => e?.isConnected && box(e).h, y = still(from) ? box(from).y : still(row) ? box(row).y : y0;
      const near = choices().filter(el => { const b = box(el); return Math.abs(b.y - y) < h * .6 && b.l >= -4 && b.l + b.w <= innerWidth + 4; }).sort((a, b) => box(a).l - box(b).l);
      const el = near.find(e => href && e.getAttribute('href') === href) || (from.isConnected && near.includes(from) ? near[near.indexOf(from) + (dir === 'right' ? 1 : -1)] : dir === 'right' ? near[0] : near.at(-1));
      if (el && el !== from) choose(el); else if (target?.isConnected) choose(target); else if (!still(from) || box(from).l + box(from).w < 0 || box(from).l > innerWidth) { at = null; ring.classList.remove('on'); } // never leave the choice out of sight
    }, 850);
    return true;
  }
  const glued = el => { for (let e = el, i = 0; e && e !== document.body && i < 14; e = e.parentElement, i++) if (/fixed|sticky/.test(getComputedStyle(e).position)) return true; return false; }; // a bar that stays on screen while the page moves
  const pane = el => { for (let e = el.parentElement; e && e !== document.body && e !== root; e = e.parentElement) if (e.clientHeight > innerHeight * .5 && e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return e; }; // some sites scroll inside a frame of their own
  // The next row may only load once it is near: scroll on, then look again.
  function further(dir) {
    const p = pane(at) || document.scrollingElement || root, down = dir === 'down'; if (down ? p.scrollHeight - p.clientHeight - p.scrollTop < 8 : p.scrollTop < 8) return false;
    turning = true; p.scrollBy({ top: innerHeight * (down ? .6 : -.6), behavior: 'smooth' }); setTimeout(() => { turning = false; if (!gone) move(dir, true); }, 480); return true;
  }
  function move(dir, second) {
    if (turning) return;
    const list = choices(); if (!list.length) return scrollBy({ top: dir === 'down' ? innerHeight * .7 : dir === 'up' ? -innerHeight * .7 : 0, behavior: 'smooth' });
    if (!at?.isConnected || !(at.tagName === 'LABEL' ? box(at).w : shown(at))) { // where we were before, or the first thing in the middle of the screen
      if (results(list)) return; const was = again(); if (was) return choose(was);
      const main = list.filter(el => { const r = box(el); return r.t >= 0 && r.t + r.h <= innerHeight; });
      const loose = main.filter(el => !glued(el));
      return choose((loose.length ? loose : main.length ? main : list).sort((a, b) => { const p = box(a), q = box(b); return Math.hypot(p.x - innerWidth * .2, p.y - innerHeight * .45) - Math.hypot(q.x - innerWidth * .2, q.y - innerHeight * .45); })[0]);
    }
    const a = box(at), flat = dir === 'left' || dir === 'right', sign = dir === 'left' || dir === 'up' ? -1 : 1; let best; const ways = [];
    for (const el of list) {
      if (el === at || at.contains(el) || el.contains(at)) continue;
      const b = box(el), along = (flat ? b.x - a.x : b.y - a.y) * sign; if (along < 6) continue;
      // gap across the direction of travel: zero when the two overlap
      const cross = flat ? Math.max(0, Math.max(a.t, b.t) - Math.min(a.t + a.h, b.t + b.h)) : Math.max(0, Math.max(a.l, b.l) - Math.min(a.l + a.w, b.l + b.w));
      if (flat && cross > 0 && (b.x < 0 || b.x > innerWidth)) continue; // another row's titles, turned out of sight
      const off = flat ? Math.abs(b.y - a.y) : Math.abs(b.l - a.l), n = along + cross * (flat ? 9 : 4) + off * (flat ? .3 : .15);
      if (flat ? cross > Math.min(a.h, b.h) * .8 : along < a.h * .4 && cross > 0) continue; // beside it is not below it
      ways.push([n, el]);
    }
    ways.sort((p, q) => p[0] - q[0]); best = ways[0]?.[1];
    if (!flat && best) { const p = pane(at), off = glued(at) ? () => false : el => !!p && !p.contains(el) || glued(el); if (off(best)) { const b = ways.find(w => !off(w[1]))?.[1]; if (!b && !second && further(dir)) return; best = b || best; } } // only when nothing else is left that way
    if (calm && flat && !browse && (!best || box(best).l < -4 || box(best).l + box(best).w > innerWidth + 4) && turn(dir, best)) return;
    if (best) choose(best); else if (!flat && !second) further(dir);
  }
  // After a search: the first title under the search box.
  const TITLE = 'a[href*="/detail/"],a[href*="/watch"],a[href*="/title/"],a[href*="/movie"],a[href*="/series"],a[href*="/show"],a[href*="/video"]'; let asked = null;
  function results(list, sure) {
    if (!asked) return; const y = asked.t + asked.h - 6, under = list.filter(e => box(e).t >= y && box(e).t < innerHeight && !/^(INPUT|TEXTAREA)$/.test(e.tagName)), titles = under.filter(e => e.matches(TITLE));
    const el = (titles.length || sure ? titles : under).sort((a, b) => Math.round((box(a).t - box(b).t) / 40) || box(a).l - box(b).l)[0]; if (!el) return;
    asked = null; choose(el); return true;
  }
  // Where we have been, so that coming back from a show lands on that show again.
  let trail = []; try { trail = JSON.parse(sessionStorage.getItem('couch.trail')) || []; } catch {}
  const nameOf = el => el.getAttribute('href')?.split('?')[0] || label(el);
  const again = () => { if (!trail.length) return; const list = choices(); for (let i = trail.length - 1; i >= 0; i--) { const same = list.filter(e => nameOf(e) === trail[i].n), far = e => Math.abs(box(e).y + scrollY - trail[i].y); if (same.length) return same.sort((a, b) => far(a) - far(b))[0]; } }; // the same show can sit in several rows
  // Pages shift as pictures load, and Netflix redraws its rows now and then: keep the outline on the same title through both.
  let held = null;
  setInterval(() => {
    if (!at || turning || gone) return;
    if (at.isConnected) { const r = box(at); if (!r.w) return; if (!held || held.el !== at || held.x !== r.x || held.y !== r.y || held.w !== r.w) { if (held?.el === at) place(); held = { el: at, n: nameOf(at), x: r.x, y: r.y, w: r.w, left: 10 }; } return; }
    if (!held?.n || held.left-- < 1) return;
    const near = e => Math.hypot(box(e).x - held.x, box(e).y - held.y), el = choices().filter(e => nameOf(e) === held.n && near(e) < 220).sort((a, b) => near(a) - near(b))[0];
    if (el) { at = el; held = null; try { if (!/^(INPUT|TEXTAREA)$/.test(el.tagName)) el.focus({ preventScroll: true }); } catch {} follow(); }
  }, 300);
  const starts = el => !!el.closest(PLAY) || !!el.closest(EPISODE) || !!el.closest(SKIPS) || /\/watch\//.test(el.closest('a')?.href || '') || /\b(play|resume|watch|episode|continue)\b/i.test(label(el));
  function press(el) {
    if (trail.at(-1)?.n !== nameOf(el)) trail = [...trail, { n: nameOf(el), y: box(el).y + scrollY }].slice(-8); halted = false; try { sessionStorage.setItem('couch.trail', JSON.stringify(trail)); } catch {}
    if (/^(INPUT|TEXTAREA)$/.test(el.tagName)) { el.focus(); return push(); }
    if (ANY) { const a = el.closest('a'); if (a?.target) a.target = '_self'; filled = ''; } // stay in this tab, the only one the phone can reach
    if (ANY && /^(IFRAME|VIDEO)$/.test(el.tagName)) { const v = el.tagName === 'VIDEO' ? el : [...inner.values()].find(x => x.fresh && x.frame === el); return v ? v.paused ? start(v) : v.pause() : tapAt(el); }
    if (ANY) chrome.runtime.sendMessage({ press: 1 }).catch(() => {});
    if (ANY) { // did anything happen? If not, press for real: some sites take nothing less
      let moved = false; const was = location.href, seen = new MutationObserver(list => { if (list.some(x => x.target !== hostEl && ![...x.addedNodes].includes(hostEl))) moved = true; }); setTimeout(() => seen.observe(root, { subtree: true, childList: true, attributes: true }), 60);
      const v = video(), p = v && v.paused; addEventListener('beforeunload', () => (moved = true), { once: true });
      setTimeout(() => { seen.disconnect(); if (!moved && !gone && location.href === was && el.isConnected && (!v || v.paused === p) && document.activeElement?.tagName !== 'INPUT' && !el.closest('a[href]')) tapAt(el); }, 900);
    }
    const go = () => { mouse(el, 'pointerdown', PointerEvent); mouse(el, 'mousedown'); mouse(el, 'pointerup', PointerEvent); mouse(el, 'mouseup'); el.click(); setTimeout(settle, 900); setTimeout(settle, 3000); };
    awake() || calm && !starts(el) ? go() : wakeUp().then(go); // a show is about to start: make sure it may have sound
  }
  // A title's own page or pop-up just opened: put the choice on Play, so OK twice starts it.
  let place0 = '', seen = null, lookBack = 0;
  setInterval(() => {
    if (gone || !calm || !here.size) return;
    const now = location.pathname + location.search, d = dialogOpen() || null;
    if (now !== place0 || d !== seen) lookBack = Date.now() + 5000;
    if (now === place0 && d === seen) { if (Date.now() < lookBack && !at?.isConnected && !watching(video())) { const was = again(); if (was) { lookBack = 0; choose(was); } } return; }
    if (watching(video())) { place0 = now; seen = d; return; }
    const p = (d || /\/(detail|title)\//.test(now)) && [...(d || document).querySelectorAll(PLAY)].find(shown);
    if (p) { place0 = now; seen = d; choose(p.closest('a,button') || p.querySelector('a,button') || p); } else if (!d) { seen = d; if (!/\/(detail|title)\//.test(now)) place0 = now; }
  }, 500);
  // Safari lets a page make sound only after one touch. If a video was refused, say so once, plainly.
  let touched = false, wanted = false, halted = false; // halted: someone paused on purpose, so leave it be
  addEventListener('pointerup', e => { if (!e.isTrusted) return; touched = true; // the phone's presses come through here too, and don't count
    msg.classList.remove('on'); const v = video(); if (watching(v)) { if (v.paused && wanted) v.play().catch(() => {}); if (!EXT) try { (root.requestFullscreen || root.webkitRequestFullscreen)?.call(root)?.catch?.(() => {}); } catch {} } wanted = false; push(); }, true);
  function settle() { const v = video(); if (watching(v) && v.paused && !touched && !halted) start(v); else if (ANY && v && here.size) fill(v); push(); }
  // A real press at that spot, made by the add-on: the only way into a player in a frame that has not been touched yet.
  const tapAt = async el => { const r = box(el); await chrome.runtime.sendMessage({ click: [Math.round(r.x), Math.round(r.y)] }).catch(() => {}); for (const ms of [900, 2500]) setTimeout(settle, ms); };
  let filled = ''; // a video started from the phone fills the screen, once; Back makes it small again
  async function fill(v) {
    if (!ANY || gone || document.fullscreenElement || filled === location.href || !watching(v) || v.paused) return; filled = location.href;
    try { if (!navigator.userActivation.isActive) await chrome.runtime.sendMessage('touch'); await (v.far ? v.frame : v).requestFullscreen(); } catch {}
  }
  function start(v, tried) { v.play().then(() => { wanted = false; setTimeout(fill, 300, v); push(); }, async e => { if (v.far && !tried) return tapAt(v); if (e.name === 'NotAllowedError') { if (EXT && !tried && await wakeUp()) return start(v, true); wanted = true; say(EXT ? 'Click once to start. The phone does the rest.' : 'Tap the iPad once to start. The phone does the rest.', 9000); push(); } }); }

  for (const ms of [1500, 4000]) setTimeout(() => {
    settle(); // the page we just arrived on may be a show that Safari held back
    if (/(^|\.)youtube\.com$/.test(location.hostname) && !document.querySelector('ytd-watch-flexy[theater]')) document.querySelector('.ytp-size-button')?.click(); // the big layout
  }, ms);

  // ---------- playback ----------
  function jump(v, by) {
    if (nf({ by })) return;
    if (netflix) { // the older way in: press its own buttons
      wiggle(); const again = Math.max(1, Math.round(Math.abs(by) / 10)), re = by < 0 ? '[data-uia="control-back10"]' : '[data-uia="control-forward10"]';
      setTimeout(() => { const b = document.querySelector(re); for (let i = 0; b && i < again; i++) b.click(); }, 120); return;
    }
    const n = prime ? null : by < 0 ? button(/(rewind|back|skip back).{0,12}10|10.{0,10}(back|rewind)/i) : button(/(forward|ahead).{0,12}10|10.{0,10}forward/i);
    if (n && Math.abs(by) === 10) n.click(); else if (isFinite(v.duration)) v.currentTime = Math.max(0, Math.min(v.duration - 1, v.currentTime + by));
  }
  if (EXT) addEventListener('beforeunload', e => e.stopImmediatePropagation(), true); // "Leave this site?" would hang there with nobody at the computer to answer
  const wiggle = () => { const v = video(); if (v) for (const el of [v, v.parentElement]) if (el) { mouse(el, 'pointermove', PointerEvent); mouse(el, 'mousemove'); } };
  const toggle = () => { const v = video(); if (!v) return; halted = !v.paused; v.paused ? start(v) : v.pause(); setTimeout(push, 200); };
  const SKIP = /^(skip( (the )?(intro|recap|credits|ads?|opening|song))?|(watch |play )?next( episode)?( in .*| \d+.*)?|(yes,? )?(continue|keep|resume) (watching|playing)|(yes,? )?i.?m (still )?(watching|here)|play next.*)$/i;
  // Skip Intro, Next Episode, Still watching? But not the small Next icon that sits among the controls: OK after a pause must only resume.
  const offer = () => first(SKIPS) || [...deep(document, 'button,[role=button],a[href]')].find(el => { const l = label(el); return (SKIP.test(el.textContent.trim()) || SKIP.test(l) && !/next/i.test(l)) && !el.closest(NEXT) && shown(el); });
  let offered = false;
  setInterval(() => { // show that OK will press it
    if (gone || !here.size) return; const b = !browse && watching(video()) && offer();
    if (b) { const r = box(b); offered = true; ring.style.transform = `translate(${r.l - 3}px,${r.t - 3}px)`; ring.style.width = r.w + 6 + 'px'; ring.style.height = r.h + 6 + 'px'; ring.classList.add('on'); }
    else if (offered) { offered = false; if (watching(video()) && !browse) ring.classList.remove('on'); }
  }, 700);

  async function leave(pending) { if (gone) return; gone = true; clearInterval(timer); link.all({ t: '$move' }); try { sessionStorage.removeItem('couch.sid'); } catch {} const home = COUCH.test(s.home) ? s.home : 'https://davu1davi.github.io/ipad-tv/v3/index.html?tv'; await save({ pending, home, at: Date.now() }); const off = () => { location.href = home + (MARK ? '#from=' + encodeURIComponent(JSON.stringify(pending || 0)) : ''); }; setTimeout(off, 80); setTimeout(off, 3000); }
  function back() {
    if (ANY && document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
    if (browse && watching(video())) { browse = false; at = null; ring.classList.remove('on'); return; }
    if (prime && watching(video())) { // close the player, not the page
      wiggle(); const x = first('[class*="closebutton"] button,button[class*="closebutton"],[class*="close-button"]') || button(/^(close|close player|exit player|exit)$/i); if (x) x.click();
      setTimeout(() => { if (watching(video())) history.back(); push(); }, x ? 1500 : 0); return;
    }
    const menu = calm && [...document.querySelectorAll('[aria-expanded="true"]')].find(e => e.matches('[data-testid$="dropdown-trigger"],[aria-haspopup="listbox"],[data-uia="dropdown-toggle"]')); // close an open menu first
    if (menu) { menu.click(); choose(menu.type === 'checkbox' && menu.labels?.[0] || menu); return; }
    if (netflix && dialogOpen()) { const x = first('[data-uia="previewModal-closebtn"],[data-uia*="close"]') || button(/^close$/i); if (x) { at = null; x.click(); return; } }
    if (location.pathname === s.start) return leave();
    at = null; ring.classList.remove('on'); history.back(); setTimeout(push, 800);
  }
  let pressed = 0; // when the last key came
  setInterval(() => { // the player's buttons have faded: left and right skip again, OK pauses again
    if (!browse || gone || !watching(video())) return; const idle = Date.now() - pressed;
    if (idle > 7000 || idle > 2500 && !(at?.isConnected && box(at).w)) { browse = false; at = null; ring.classList.remove('on'); }
  }, 500);
  function key(k) {
    pressed = Date.now();
    if (k === 'home') return leave();
    if (k === 'back') return back();
    const v = video();
    if (watching(v) && !browse) {
      if (k === 'ok') { const b = offer(); return b ? press(b) : toggle(); }
      if (k === 'left' || k === 'right') return jump(v, k === 'left' ? -10 : 10);
      browse = true; wiggle(); setTimeout(() => { at = null; move('down'); }, 250); return; // up or down: reach the player's own buttons
    }
    if (browse) wiggle();
    if (k === 'ok') return at?.isConnected ? press(at) : move('down');
    move(k);
  }
  let vol = 100, volNote;
  function command(m, sure) {
    if (m.c === 'window') return resize();
    if (!sure && !awake() && /^(toggle|mute|vol)$/.test(m.c)) return wakeUp().then(() => command(m, true));
    const v = video();
    if (m.c === 'toggle') toggle();
    else if (m.c === 'rel' && v) jump(v, +m.v || 0);
    else if (m.c === 'seek' && netflix) nf({ to: Math.max(0, +m.v || 0) });
    else if (m.c === 'seek' && v && isFinite(v.duration)) v.currentTime = Math.max(0, Math.min(v.duration - 1, +m.v || 0));
    else if (m.c === 'mute' && v) v.muted = !v.muted;
    else if (m.c === 'vol') { vol = Math.max(0, Math.min(100, m.to != null ? +m.to || 0 : vol + (+m.v || 0))); heard = v; mixer(v, vol).then(n => { volNote = n; if (!n) say(`Volume ${vol}%`, 1200); push(); }); }
    else if (m.c === 'next' && !watching(v) && (calm || !v || v.paused)) { if (!turning && !(calm && at?.isConnected && turn('right'))) move('right'); } // nothing is playing: turn the row
    else if (m.c === 'next') {
      wiggle(); const go = n => { const b = first(SKIPS) || document.querySelector(NEXT) || button(/^(next|next episode|next video|skip (intro|recap|credits))\b/i); if (b) press(b); else if (n) setTimeout(go, 250, n - 1); else say('No next episode here'); }; go(4); // the player's buttons take a moment to appear
    }
    else if (m.c === 'stop') return leave();
    setTimeout(push, 250);
  }
  // Typing from the phone, for search boxes. Passwords are left to the iPad's own keyboard on purpose.
  const field = () => { let el = document.activeElement; while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement; return el && /^(INPUT|TEXTAREA)$/.test(el.tagName) ? el : null; };
  const pin = el => !!el && el.tagName === 'INPUT' && (/\bpin\b|pin-/i.test(`${el.className} ${el.name} ${el.id} ${el.dataset.uia || ''} ${el.getAttribute('aria-label') || ''}`) || el.maxLength === 1); // a locked profile: one little box per number
  const typable = () => { const el = field(); return el && !pin(el) && !/^(password|email|tel|checkbox|radio|range|submit|button)$/.test(el.type) ? el : null; };
  function type(m) {
    const el = typable(); if (!el) return;
    Object.getOwnPropertyDescriptor(el.tagName === 'INPUT' ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype, 'value').set.call(el, String(m.v || '').slice(0, 120));
    el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
    if (m.done) { for (const t of ['keydown', 'keypress', 'keyup']) el.dispatchEvent(new KeyboardEvent(t, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true, composed: true })); if (/youtube|tiktok|twitch/.test(location.hostname)) el.form?.requestSubmit?.(); asked = box(el); trail = []; el.blur(); at = null; setTimeout(push, 300); for (const ms of [1800, 3500]) setTimeout(() => { if (asked && !at && !gone) results(choices(), true); }, ms); }
  }

  // ---------- the same link the TV uses ----------
  const COLORS = ['#ff5d5d', '#4da3ff', '#ffc53d', '#3dd68c', '#f076c0', '#a78bfa', '#5ad7d7', '#f4f4f5'];
  const people = new Map((s.people || []).map(p => [p.id, p])), here = new Set(), screens = new Set(), casts = new Map(), SHARE = EXT && (ANY || OPEN.test(location.hostname)); let castNo = '';
  let named = ['', '']; // the show's name is only on screen now and then: remember it
  const title = () => { const box0 = calm && document.querySelector(NAMED), bits = box0 ? [...box0.querySelectorAll('h4,span')].filter(x => !x.children.length) : [], n = box0 && (bits.length ? bits : [box0]).map(x => x.textContent.trim()).filter(Boolean).join(', '); if (n) named = [location.pathname, n]; if (named[0] === location.pathname) return named[1].slice(0, 120); let t; try { t = navigator.mediaSession?.metadata?.title; } catch {} t ||= document.title.replace(/\s*[|•–-]\s*(Netflix|YouTube|Disney\+|Hulu|Prime Video|HBO Max|Max|Peacock|Paramount\+|Apple TV|Tubi|ESPN|Crunchyroll|Twitch|Spotify|TikTok).*$/i, '').trim(); return t && t !== s.name ? t.slice(0, 120) : s.name; };
  function state() {
    const v = video(), on = v && (watching(v) || v.tagName === 'AUDIO' || !v.paused) && !(v.muted && !watching(v)), n = x => (isFinite(x) ? x || 0 : 0), pw = field();
    return { t: 'state', layer: 'ext', ext: s.name, now: { id: 'ext:' + s.name, k: 'ext', t: on ? title() : s.name, s: s.name, c: s.c, playing: !!on && !v.paused, pos: on ? n(v.currentTime) : 0, dur: on ? n(v.duration) : 0, seek: !netflix || !!on && nf({}) },
      typing: typable() ? { v: typable().value, ph: typable().placeholder || 'Type here' } : undefined, secret: pin(pw) ? 'pin' : pw && !typable() && /^(password|email|tel)$/.test(pw.type) || undefined, tap: wanted || undefined,
      watch: netflix ? { u: on && /^\/(\w\w(-\w\w)?\/)?watch\/\d+/.test(location.pathname) ? 'https://www.netflix.com/watch/' + location.pathname.match(/watch\/(\d+)/)[1] : '', playing: !!on && !v.paused && !v.seeking && v.readyState > 2, pos: on ? n(v.currentTime) : 0, at: Date.now() } : undefined, // for a second screen that plays its own copy
      any: SHARE || undefined, pad: EXT ? ANY ? 2 : 1 : undefined, cast: SHARE && screens.size ? castNo || 'on' : undefined, helper: true, canFull: EXT || undefined, tvName: EXT ? 'Computer' : 'iPad', saver: s.saver, city: s.city, key: s.key, muted: !!v?.muted, vol, volNote, queue: [], people: [...here].map(id => people.get(id)) };
  }
  let last = '', heard = null; // the last player we set the volume on
  const push = () => { const m = state(); last = JSON.stringify([m.now.t, m.now.playing, m.typing?.ph, m.secret, m.tap, m.now.dur | 0]); link.all(m); };
  const link = new TvLink(s.code, {
    brokers: location.hostname === 'localhost' ? s.brokers : undefined, relayOnly: location.hostname === 'localhost' && !!s.brokers,
    hello(p, m) {
      if (m.screen) { screens.add(p.id); if (m.plays) plays.add(p.id); return link.send(p.id, state()); }
      let who = people.get(p.id); if (!who) people.set(p.id, who = { id: p.id, color: COLORS.find(c => ![...people.values()].some(x => x.color === c)) || COLORS[0] });
      who.name = String(m.name || 'Phone').slice(0, 14); here.add(p.id);
      link.send(p.id, { t: 'you', color: who.color, name: who.name }); link.send(p.id, { t: 'pad', pad: null }); link.send(p.id, state());
    },
    leave(p) { here.delete(p.id); screens.delete(p.id); casts.delete(p.id); },
    message(p, m) {
      if (!gone && m.t === 'cast' && screens.has(p.id)) return castTo(p.id, m);
      if (gone) return; stirred(); if (screens.has(p.id) && !/^(key|cmd|mouse)$/.test(m.t)) return; // the second screen can be tapped too
      if (m.t === 'mouse') return EXT && point(m);
      if (m.t === 'key') { arrow.classList.remove('on'); key(m.k); } else if (m.t === 'cmd') command(m); else if (m.t === 'type') type(m); else if (m.t === 'react') react(String(m.e).slice(0, 8));
      else if (m.t === 'play' && m.item) leave(m.item);
      else if (['queue', 'save', 'm3u', 'photo', 'set'].includes(m.t)) say('Press Home first, then do that');
    },
  });
  setInterval(() => { const v = video(); if (vol < 100 && v && v !== heard) { heard = v; mixer(v, vol); } if (gone || !here.size) return; const m = state(), sig = JSON.stringify([m.now.t, m.now.playing, m.typing?.ph, m.secret, m.tap, m.now.dur | 0]); if (sig !== last) push(); }, 1000);
  setInterval(() => { if (!gone && here.size) push(); }, 10000);
  // ---------- a touchpad on the phone: works on any page ----------
  let stirred = () => {}; // something on the page changed: the second screen wants a new picture
  let px = innerWidth / 2, py = innerHeight / 2, hover, rest;
  async function point(m) {
    if (m.fx != null) { px = Math.max(1, Math.min(innerWidth - 2, m.fx * innerWidth)); py = Math.max(1, Math.min(innerHeight - 2, m.fy * innerHeight)); }
    stirred(); clearTimeout(rest); rest = setTimeout(() => arrow.classList.remove('on'), 6000); arrow.classList.add('on'); ring.classList.remove('on'); at = null;
    if (m.x || m.y) { const x = +m.x || 0, y = +m.y || 0, k = 1.5 + Math.min(2.2, Math.hypot(x, y) / 14); px = Math.max(1, Math.min(innerWidth - 2, px + x * k)); py = Math.max(1, Math.min(innerHeight - 2, py + y * k)); }
    arrow.style.transform = `translate(${px}px,${py}px)`; const el = document.elementFromPoint(px, py);
    const now = type => el?.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: px, clientY: py }));
    if (m.s) { let p = el; while (p && p !== document.body && p !== root && !(p.scrollHeight > p.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement; (!p || p === document.body ? document.scrollingElement || root : p).scrollBy({ top: -m.s * (m.fx != null ? 1 : 2.6), behavior: 'instant' }); return; }
    if (m.tap) {
      halted = false; filled = ''; const a = el?.closest?.('a[target]'); if (a && ANY) a.target = '_self'; chrome.runtime.sendMessage({ press: 1 }).catch(() => {});
      if (await chrome.runtime.sendMessage({ click: [Math.round(px), Math.round(py)] }).catch(() => false) === false && el) { mouse(el, 'mousedown'); mouse(el, 'mouseup'); el.click?.(); }
      for (const ms of [250, 900]) setTimeout(push, ms); return;
    }
    if (el !== hover) { hover = el; now('mouseover'); } now('mousemove');
  }
  // ---------- the second screen sees the page, and the video that plays on it ----------
  // Pages go over as pictures, two a second; a playing video goes over as live video. Copy-protected video is never sent: it is blacked out here first.
  const PAGE = { page: true, currentSrc: 'page' }, plays = new Set(), cv = document.createElement('canvas'), pen = cv.getContext('2d', { alpha: false }); let reel = null, busy = false, still = '', stillAt = 0, shotAt = 0, soon = 0, paging = false;
  const own = EXT && new Caster(m => castFrom(m));
  const secretNow = () => !!document.querySelector('input[type=password]') && [...document.querySelectorAll('input[type=password]')].some(shown) || pin(field());
  const covered = () => { const out = []; for (const v of document.querySelectorAll('video')) if (!SHARE || v.mediaKeys || guarded.has(v)) out.push(box(v)); for (const v of inner.values()) if (v.fresh && v.m.lock && v.frame) out.push(box(v.frame)); return out.filter(r => r.w > 8 && r.h > 8); };
  const source = () => { // what to send right now
    const v = video(), busyOn = v && [...casts.values()].some(c => c.v === v); if (v && v.tagName === 'VIDEO' && watching(v) && !SHARE) return null;
    if (SHARE && v && v.tagName === 'VIDEO' && v.readyState > 1 && box(v).w > innerWidth * .3 && (busyOn || !v.paused && (watching(v) || document.fullscreenElement || box(v).w > innerWidth * .5 && v.duration > 600))) return castNo === 'locked' && denied === v.currentSrc ? null : denied === v.currentSrc ? PAGE : v;
    return PAGE;
  };
  let denied = '';
  function castTo(id, m) { const c = casts.get(id); if (!c) return; if (c.v.far) c.v.down({ cast: { ...m, t: undefined, id } }); else own.got(id, m); }
  function castFrom(m, v = null) {
    const c = casts.get(m.id); if (!c || (c.v.far ? c.v : null) !== v) return;
    if (m.up) c.up = true; else if (m.no || m.lost) { c.up = false; c.again = Date.now() + 1500; if (m.no && m.no !== 'wait') { castNo = m.no; denied = c.src; tellScreens(); } c.src = ''; } else link.send(m.id, { t: 'cast', n: m.n, d: m.d, c: m.c, k: c.v === PAGE ? 'page' : 'film' });
  }
  const halt = (id, c) => c?.v && (c.v.far ? c.v.down({ cast: { id, stop: 1 } }) : own.stop(id));
  let again2 = false; // it changed once more while the picture was being taken
  if (EXT) {
    // Chrome allows two pictures a second. So don't spend them while nothing moves, and take one at once when something does.
    stirred = () => { again2 = true; if (!paging || soon) return; soon = setTimeout(() => { soon = 0; if (paging && again2) snap(); }, Math.max(12, 510 - (performance.now() - shotAt))); };
    addEventListener('scroll', () => stirred(), { capture: true, passive: true }); for (const e of ['transitionend', 'animationend', 'load']) document.addEventListener(e, () => stirred(), true);
    new MutationObserver(() => stirred()).observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style', 'src', 'hidden', 'open'], characterData: true });
  }
  async function snap() { // a picture of this tab
    if (busy) return stirred(); if (secretNow()) return; busy = true; shotAt = performance.now(); again2 = false;
    try {
      const a = covered(), url = await chrome.runtime.sendMessage({ pic: 1 }); if (typeof url !== 'string') return; const img = new Image(); img.src = url; await img.decode();
      const w = Math.min(1280, img.width) & ~1, k = w / innerWidth, hh = Math.round(innerHeight * k) & ~1; if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; }
      pen.drawImage(img, 0, 0, w, hh); pen.fillStyle = '#000'; for (const r of [...a, ...covered()]) pen.fillRect(r.l * k - 2, r.t * k - 2, r.w * k + 4, r.h * k + 4);
      for (const ms of [30, 70, 130, 220, 400]) setTimeout(() => { pen.fillStyle = `rgba(0,0,0,${.002 + ms % 3 * .001})`; pen.fillRect(0, 0, 1, 1); }, ms); // a few more of the same, so it comes through at once and sharp
      if (Date.now() - stillAt < 1000) return; const wait = [...casts].filter(([, c]) => !c.up && (c.v === PAGE || Date.now() - c.at > 4000)); if (!wait.length) return; // no direct way across yet: send a small picture the slow way
      const t = document.createElement('canvas'); t.width = 720; t.height = Math.round(720 * hh / w); t.getContext('2d').drawImage(cv, 0, 0, t.width, t.height); const d = t.toDataURL('image/jpeg', .45); stillAt = Date.now(); if (d === still && wait.every(([, c]) => c.shown)) return; still = d;
      for (const [id, c] of wait) { c.shown = true; link.send(id, { t: 'shot', d, k: c.v === PAGE ? 'page' : 'film' }); }
    } catch {} finally { busy = false; if (again2) { again2 = false; stirred(); } }
  }
  if (EXT) setInterval(() => {
    if (gone) return; for (const id of casts.keys()) if (!screens.has(id)) { halt(id, casts.get(id)); casts.delete(id); } if (!screens.size) return;
    const v = source(), src = v?.currentSrc; if (v && v !== PAGE && src !== denied) castNo = '';
    for (const id of screens) {
      if (plays.has(id)) continue; const c = casts.get(id); // that one plays Netflix by itself
      if (!v) { if (c) { halt(id, c); casts.delete(id); link.send(id, { t: 'cast', off: 1 }); } continue; }
      if (c && c.v === v && c.src === src || c?.again > Date.now() && c.v === v) continue;
      halt(id, c); casts.set(id, { v, src, at: Date.now() });
      if (v === PAGE) { if (!cv.width || cv.width === 300) { cv.width = 1280; cv.height = Math.round(1280 * innerHeight / innerWidth) & ~1; } reel ||= cv.captureStream(); own.start(id, v, reel.getVideoTracks()[0]); } else if (v.far) v.down({ cast: { id, go: 1 } }); else own.start(id, v);
    }
    paging = [...casts.values()].some(c => c.v === PAGE || !c.up && Date.now() - c.at > 4000); if (paging && performance.now() - shotAt > (again2 || !shotAt ? 500 : 1600)) snap();
  }, 550);
  if (ANY) chrome.runtime.onMessage.addListener(({ up: m, f }) => {
    if (!m || !f) return; let v = inner.get(f); if (!v) inner.set(f, v = new Inner(f));
    if (m.cast) return castFrom(m.cast, v); if (m.done) return v.done(m.done, m.err);
    v.take(m); if (v === video()) tellScreens();
  });
  const tellScreens = () => { if (!gone && screens.size) { const m = state(); for (const id of screens) link.send(id, m); } };
  setInterval(tellScreens, 1200); for (const e of ['play', 'playing', 'pause', 'seeking', 'seeked', 'waiting']) document.addEventListener(e, x => x.target === video() && tellScreens(), true);
  if (MARK) say('Your phone is in control', 3500);
  addEventListener('focusin', () => setTimeout(push, 50), true);
  addEventListener('scroll', () => at && place(), true); addEventListener('resize', () => at && place());
}

if (MARK && COUCH.test(location.href) && !/^\/_t\//.test(location.pathname)) { root.dataset.couchMark = '1'; dispatchEvent(new Event('couch-mark')); } // tried out on the setup page
else if (window.top !== window) { onFrame(); onInner(); } else if (MARK && MARK.follow) onFollow(); else if (COUCH.test(location.href) && !/^\/_t\//.test(location.pathname)) onCouch(); else onSite();

})();
