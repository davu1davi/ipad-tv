// The person's own Spotify. This phone signs in; the music plays in the Spotify app, which this phone
// starts, pauses and follows. The sign-in stays in this browser. Only when Couch runs on a computer that plays the
// music itself does that computer get a one-hour pass, straight over the encrypted link.
import { store } from './ui.js';

const API = 'https://api.spotify.com/v1', AUTH = 'https://accounts.spotify.com';
const SCOPES = 'user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative user-library-read streaming user-read-email user-read-private';
export const HOME = new URL('../../spotify.html', import.meta.url).href; // Spotify only returns people to this exact address
export const connected = () => !!store.get('spTok', null)?.r;
export const canStream = () => /\bstreaming\b/.test(store.get('spTok', null)?.s || ''); // allowed to sound on a computer's Couch page
export const cleanId = s => (/\b[0-9a-f]{32}\b/i.exec(s || '') || [''])[0].toLowerCase();

export class SpotError extends Error { constructor(why, text, wait) { super(text); this.why = why; this.wait = wait; } }
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = n => b64(crypto.getRandomValues(new Uint8Array(n)));

// ---------- signing in ----------
export async function signIn(clientId) {
  const v = random(48), state = random(16);
  store.set('spId', clientId); store.set('spAuth', { v, state, at: Date.now() });
  const u = new URL(AUTH + '/authorize');
  u.search = new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: HOME, state, scope: SCOPES, code_challenge_method: 'S256', code_challenge: b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))) });
  location.href = u.href;
}
export async function finish(q) { // back from Spotify with a one-time code
  const a = store.get('spAuth', null); store.set('spAuth', null);
  if (q.get('error')) throw new SpotError('declined', q.get('error') === 'access_denied' ? 'Spotify was not connected, because the request was declined.' : `Spotify said: ${q.get('error').slice(0, 60)}`);
  if (!a || a.state !== q.get('state') || Date.now() - a.at > 36e5) throw new SpotError('state', 'That sign-in ran out. Try again.');
  await token({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: HOME, code_verifier: a.v }); store.set('spDev', '');
}
export function signOut() { store.set('spTok', null); }
async function token(body) {
  const r = await fetch(AUTH + '/api/token', { method: 'POST', body: new URLSearchParams({ client_id: store.get('spId', ''), ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) {
    if (r.status >= 500 || r.status === 429) throw new SpotError('busy', 'Spotify is not answering right now');
    if (body.refresh_token) signOut();
    throw new SpotError('signin', body.refresh_token ? 'Spotify needs you to connect again' : `Spotify refused the sign-in (${String(j.error_description || j.error || r.status).slice(0, 80)})`);
  }
  store.set('spTok', { a: j.access_token, r: j.refresh_token || body.refresh_token, e: Date.now() + j.expires_in * 1000, s: j.scope || store.get('spTok', null)?.s });
}
let renewing;
const renew = () => (renewing ||= token({ grant_type: 'refresh_token', refresh_token: store.get('spTok', null)?.r }).finally(() => (renewing = null)));

export async function pass(fresh) { const t = store.get('spTok', null); if (!t?.r) return null; if (fresh || Date.now() > t.e - 12e4) await renew(); return store.get('spTok', null)?.a; }

async function api(method, path, body, again) {
  let t = store.get('spTok', null); if (!t?.r) throw new SpotError('signin', 'Connect Spotify first');
  if (Date.now() > t.e - 60000) { await renew(); t = store.get('spTok', null); }
  const r = await fetch(API + path, { method, headers: { Authorization: 'Bearer ' + t.a, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
  if (r.status === 401 && !again) { await renew(); return api(method, path, body, true); }
  const j = await r.json().catch(() => null); // many replies are empty
  if (r.ok) return j;
  const why = j?.error?.reason, text = String(j?.error?.message || '');
  if (r.status === 401) { signOut(); throw new SpotError('signin', 'Spotify needs you to connect again'); }
  if (r.status === 429) throw new SpotError('busy', 'Spotify wants a short break. Try again in a moment.', Math.max(2, +r.headers.get('Retry-After') || 5) * 1000);
  if (r.status === 404 && path.startsWith('/me/player')) throw new SpotError('asleep', 'Spotify is not open');
  if (r.status === 403 && (why === 'PREMIUM_REQUIRED' || /premium/i.test(text))) throw new SpotError('premium', 'Spotify only allows this with a Premium account');
  if (r.status === 403 && path.startsWith('/me/player') && /restriction/i.test(text)) throw new SpotError('no', 'Spotify does not allow that right now');
  if (r.status === 403) throw new SpotError('refused', 'Spotify refused. Check that this account has Premium and is the one that made the Client ID.');
  throw new SpotError('other', `Spotify could not do that (${r.status})`);
}

// ---------- things to play ----------
const pic = l => { const a = (l || []).filter(i => i?.url); return (a.find(i => i.width && i.width <= 320) || a[0])?.url; };
const make = (type, x, s, images) => (x?.id ? { id: `sp:${type}/${x.id}`, k: 'sp', uri: `${type}/${x.id}`, t: x.name || 'Untitled', s, c: '#1db954', square: true, art: pic(images || x.images) } : null);
const names = l => (l || []).map(a => a.name).join(', ');
export const LIKED = { id: 'sp:collection/tracks', k: 'sp', uri: 'collection/tracks', t: 'Liked Songs', s: 'Your Spotify', c: '#5b3df5', square: true };
export async function library() {
  const j = await api('GET', '/me/playlists?limit=40');
  return [LIKED, ...(j?.items || []).map(p => make('playlist', p, 'Your playlist'))].filter(Boolean);
}
export async function find(q) {
  const j = await api('GET', '/search?type=track,artist,album,playlist&limit=5&q=' + encodeURIComponent(q));
  return [...(j.tracks?.items || []).map(t => make('track', t, names(t?.artists), t?.album?.images)), ...(j.artists?.items || []).slice(0, 2).map(a => make('artist', a, 'Artist')), ...(j.albums?.items || []).slice(0, 3).map(a => make('album', a, 'Album, ' + names(a?.artists))), ...(j.playlists?.items || []).slice(0, 3).map(p => make('playlist', p, 'Playlist'))].filter(Boolean);
}

// ---------- the player: does what the TV shows ----------
export const devices = async () => ((await api('GET', '/me/player/devices'))?.devices || []).filter(d => d.id && !d.is_restricted).map(d => ({ id: d.id, name: d.name, on: d.is_active, phone: /phone/i.test(d.type), pc: /computer/i.test(d.type) }));
// Where the music comes out: the person's own pick, else wherever Couch's sound is set to.
async function pickDevice({ tv, computer, web } = {}) {
  if (tv && web && !store.get('spDev', '')) { const id = await web(); if (id) return id; }
  const all = await devices(), want = store.get('spDev', '');
  const d = want && all.find(x => x.name === want) || tv && computer && (all.find(x => x.pc && x.on) || all.find(x => x.pc)) || all.find(x => x.phone && x.on) || all.find(x => x.phone);
  if (!d) throw new SpotError('asleep', 'Spotify is not open'); return d.id;
}
const COMMON = '?additional_types=episode';
export class Player {
  // on: { tell(report), asleep(item | null), problem(text), quiet() }
  constructor(on) { Object.assign(this, { on, cur: null, item: null, want: false, told: null, jumps: 0, job: Promise.resolve(), n: 0 }); }
  follow(m) { // m: what the TV is showing right now
    if (!m.item || m.item.k !== 'sp') { if (this.cur) this.leave(); store.set('spCur', null); this.told = null; return; }
    const was = this.told; this.told = m.playing;
    if (m.item.id !== this.cur) {
      const same = !this.cur && (store.get('spCur', null) === m.item.id || !!m.local); // this page was only reloaded, or closed and opened again: the music is already on
      this.cur = m.item.id; this.item = m.item; this.jumps = m.jumps; this.want = true; this.on.quiet();
      store.set('spCur', this.cur);
      if (same) { this.want = m.playing; return this.look(200); }
      return this.start();
    }
    const was0 = this.local; this.local = !!m.local; if (this.local) { this.jumps = m.jumps; this.want = m.playing; this.heard = true; return clearTimeout(this.timer); } // the computer does it all itself
    if (was0) this.look(300);
    if (m.jumps !== this.jumps) { this.jumps = m.jumps; this.run(() => api('PUT', `/me/player/seek?position_ms=${Math.round(m.jumpTo * 1000)}`)); }
    if (was !== null && was !== m.playing && m.playing !== this.want) { this.want = m.playing; this.run(() => api('PUT', m.playing ? '/me/player/play' : '/me/player/pause')); }
  }
  start() {
    const item = this.item, [type, id] = item.uri.split('/');
    return this.run(async () => {
      const body = type === 'collection' ? { uris: ((await api('GET', '/me/tracks?limit=50'))?.items || []).map(x => x.track?.uri).filter(Boolean) } : ['track', 'episode'].includes(type) ? { uris: [`spotify:${type}:${id}`] } : { context_uri: `spotify:${type}:${id}` };
      if (body.uris && !body.uris.length) throw new SpotError('empty', 'There are no liked songs yet');
      const dev = await pickDevice(this.on.where?.()); if (this.item !== item) return;
      for (let n = 0; ; n++) try { await api('PUT', '/me/player/play?device_id=' + encodeURIComponent(dev), body); break; } catch (e) { if (e.why !== 'asleep' || n > 2 || this.item !== item) throw e; await new Promise(r => setTimeout(r, 1200)); } // a player that just started needs a moment
      this.asleep = false; this.on.asleep(null);
    });
  }
  move() { if (this.cur && !this.asleep) this.run(async () => api('PUT', '/me/player', { device_ids: [await pickDevice(this.on.where?.())], play: this.want })); } // sound was switched to another device
  next() { this.run(() => api('POST', '/me/player/next')); }
  // One request at a time, in order; anything meant for an earlier choice is dropped.
  run(job) {
    const cur = this.cur, n = ++this.n; clearTimeout(this.timer);
    return this.job = this.job.then(() => (cur === this.cur ? job() : null)).catch(e => { if (cur === this.cur) this.trouble(e); }).then(() => { if (n === this.n && this.cur && !this.asleep && !this.local) this.look(900); });
  }
  trouble(e) {
    if (e.why === 'asleep') { this.asleep = true; this.on.tell({ playing: false, t: this.item.t, s: 'Open Spotify on the phone' }); return this.on.asleep(this.item); }
    if (e.why === 'no') return; // for example skipping past the end
    console.warn(e); if (!e.why) e.message = 'No connection to Spotify';
    if (['premium', 'refused', 'signin', 'empty', 'other'].includes(e.why) && !this.heard) { this.on.tell({ over: e.message }); this.drop(); }
    else if (!this.heard && this.cur) { const cur = this.cur; setTimeout(() => cur === this.cur && !this.heard && this.start(), e.wait || 6000); }
    this.on.problem(e.message);
  }
  async look(ms) { // the truth about what is playing, asked gently: Spotify limits how often
    clearTimeout(this.timer); this.timer = setTimeout(async () => {
      const cur = this.cur, n = this.n; if (!cur || this.local) return; let wait = 8000;
      if (document.visibilityState === 'visible') try {
        const s = await api('GET', '/me/player' + COMMON); if (cur !== this.cur || n !== this.n) return;
        if (s?.item) {
          this.heard = true; this.want = s.is_playing; const i = s.item, pos = (s.progress_ms || 0) / 1000, dur = i.duration_ms / 1000;
          this.on.tell({ playing: s.is_playing, pos, dur, t: i.name, s: names(i.artists) || i.show?.name || '', art: pic(i.album?.images || i.images) });
          if (s.is_playing) wait = Math.max(1000, Math.min(wait, (dur - pos) * 1000 + 700));
        }
      } catch (e) { wait = e.wait || 15000; if (e.why === 'signin') return this.trouble(e); }
      if (cur === this.cur && n === this.n) this.look(wait);
    }, ms);
  }
  wake() { if (!this.cur) return; if (this.asleep) this.start(); else this.look(100); } // back on this page
  drop() { this.cur = this.item = null; this.asleep = this.heard = this.local = false; this.n++; clearTimeout(this.timer); store.set('spCur', null); this.on.asleep(null); }
  leave() { const quiet = this.asleep || !this.want || this.local; this.drop(); if (!quiet) this.job = this.job.then(() => (this.cur ? null : api('PUT', '/me/player/pause'))).catch(() => {}); }
}
