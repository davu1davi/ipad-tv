// Spotify's own web player: makes this computer the speaker for a phone's Spotify (Premium).
// It gets a one-hour pass from that phone over the encrypted link, and keeps it only in memory.
import { once, script } from './players.js';

const load = once(() => new Promise((ok, no) => { window.onSpotifyWebPlaybackSDKReady = ok; script('https://sdk.scdn.co/spotify-player.js').catch(no); }));

export class Speaker {
  // on: { token(), ready(id), state(report), ended(), tap(bool), problem(text) }; live: it is really playing here, so buttons can act directly
  constructor(on) { Object.assign(this, { on, live: false, id: null, owner: null, waiting: [], vol: 1 }); }
  async start(owner) {
    if (this.owner === owner) { if (this.id) this.on.ready(this.id); if (this.waiting.length) this.on.token(this.stale); return; } // the phone may have been asleep when we asked for a pass
    this.close(); this.owner = owner;
    try { await load(); } catch { this.owner = null; return this.on.problem("Spotify's player did not load. Check the connection."); }
    if (this.owner !== owner || this.p) return;
    const p = this.p = new window.Spotify.Player({ name: 'Couch', volume: this.vol, getOAuthToken: cb => { this.waiting.push(cb); this.on.token(this.stale); } });
    const mine = f => x => this.p === p && f(x || {});
    p.addListener('ready', mine(({ device_id }) => { this.stale = false; this.id = device_id; this.on.ready(device_id); }));
    p.addListener('not_ready', mine(() => { this.id = null; this.live = false; this.on.ready(null); }));
    p.addListener('player_state_changed', x => this.p === p && this.heard(x));
    p.addListener('autoplay_failed', mine(() => { this.stuck = true; this.on.tap(true); }));
    p.addListener('initialization_error', mine(() => this.fail('This browser cannot play Spotify itself. Chrome can.')));
    p.addListener('account_error', mine(() => this.fail('Spotify only plays here with a Premium account')));
    p.addListener('authentication_error', mine(e => { console.warn(e.message); if (!this.stale) { const o = this.owner; this.close(); this.stale = true; return this.start(o); } this.stale = false; this.fail('Spotify did not accept the sign-in. Connect it again on the phone.'); }));
    p.addListener('playback_error', mine(e => console.warn(e.message)));
    p.connect();
  }
  give(token) { for (const cb of this.waiting.splice(0)) cb(token); }
  want(uri) { this.uri = uri && !/^(track|episode|collection)/.test(uri) ? 'spotify:' + uri.replace('/', ':') : null; this.live = false; this.on_ = false; } // what Couch asked for: older news about something else is ignored
  heard(s) {
    if (!s) { this.live = false; return this.on.state(null); }
    const i = s.track_window?.current_track; if (!i || this.uri && s.context?.uri && s.context.uri !== this.uri) return;
    if (!s.paused) { this.live = this.on_ = true; if (this.stuck) { this.stuck = false; this.on.tap(false); } }
    if (!this.live) return;
    if (s.paused && !s.position && this.on_ && s.track_window.previous_tracks?.some(x => x.id === i.id)) { this.on_ = false; return this.on.ended(); }
    this.on.state({ playing: !s.paused, pos: s.position / 1000, dur: s.duration / 1000, t: i.name, s: (i.artists || []).map(a => a.name).join(', '), art: i.album?.images?.[0]?.url });
  }
  touch() { this.p?.activateElement?.(); if (this.stuck) { this.stuck = false; this.on.tap(false); this.p.resume(); } } // from a real click
  play() { this.p?.resume(); } pause() { this.p?.pause(); } next() { this.p?.nextTrack(); } seek(t) { this.p?.seek(Math.round(t * 1000)); }
  volume(v) { this.vol = v; this.p?.setVolume(v); }
  fail(text) { const had = this.owner; this.close(); this.owner = had; this.failed = true; this.on.ready(null); this.on.problem(text); }
  close() { this.p?.disconnect(); this.p = this.id = this.owner = null; this.live = this.stuck = this.failed = false; this.waiting = []; }
}
