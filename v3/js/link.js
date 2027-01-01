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
export const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
// Video starts at full sharpness instead of working its way up: these screens are next to each other.
export const swift = d => { if (!d?.sdp) return d; const all = d.sdp.split('\r\n'), at = all.findIndex(l => l.startsWith('m=video')); if (at < 0) return d; const out = all.slice(0, at), ids = all.slice(at).map(l => /^a=rtpmap:(\d+) (VP8|VP9|H264|AV1)\//.exec(l)?.[1]).filter(Boolean), had = new Set();
  for (const l of all.slice(at)) { const f = /^a=fmtp:(\d+) /.exec(l)?.[1]; if (ids.includes(f)) { had.add(f); out.push(l + ';x-google-start-bitrate=3000;x-google-min-bitrate=800'); } else out.push(l); }
  for (const id of ids) if (!had.has(id)) out.splice(out.findIndex(l => l.startsWith(`a=rtpmap:${id} `)) + 1, 0, `a=fmtp:${id} x-google-start-bitrate=3000;x-google-min-bitrate=800`);
  return { type: d.type, sdp: out.join('\r\n') }; };
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const now = () => Date.now();
const enc = new TextEncoder(), dec = new TextDecoder();
export const rid = (n = 8) => [...crypto.getRandomValues(new Uint8Array(n))].map(b => LETTERS[b % 31]).join('');
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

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
export class TvLink extends Link {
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
export class RemoteLink extends Link {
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
