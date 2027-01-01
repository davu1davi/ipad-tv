// One "deck" that plays anything: live streams, files, radio, YouTube, Twitch, Vimeo.
// Outside player code is only fetched the first time it is needed.
import { $ } from './ui.js';

export const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Could not load ' + new URL(src, location).host)); document.head.append(s); });
export const once = fn => { let p; return () => p ||= fn().catch(e => { p = null; throw e; }); };
const loadYT = once(async () => { const ready = new Promise(r => (window.onYouTubeIframeAPIReady = r)); await script('https://www.youtube.com/iframe_api'); await ready; });
const loadTwitch = once(() => script('https://player.twitch.tv/js/embed/v1.js'));
const loadSp = once(async () => { const ready = new Promise(r => (window.onSpotifyIframeApiReady = api => { window.SpotifyEmbeds = api; r(); })); await script('https://open.spotify.com/embed/iframe-api/v1'); await ready; });
const AWAY = ['sp', 'radio']; // no picture worth a second copy, or no way to mute it: only the speaker plays these
const loadHls = once(() => script('vendor/hls.js'));

export class Deck {
  // on: { change, ended, error(text), tap(bool) }
  constructor(on, opt = {}) {
    this.on = on; this.mini = opt.mini; this.silent = false; // silent: the sound comes out of another device
    this.saver = true; this.item = null; this.muted = false; this.vol = 100; this.volNote = null;
    this.video = $('#vid'); this.audio = $('#aud');
    this.video.volume = .5; this.canVol = this.video.volume === .5; this.video.volume = 1; // iPads ignore this and only listen to the side buttons
    if (location.hostname === 'localhost' && /novol/.test(location.search)) this.canVol = false;
    // So on an iPad there is a second pair of players whose sound runs through a volume control of our own.
    this.loud = this.canVol ? [] : [this.video, this.audio].map(el => { const c = el.cloneNode(); c.id += '2'; c.crossOrigin = 'anonymous'; c.hidden = true; el.after(c); return c; });
    for (const el of [this.video, this.audio, ...this.loud]) {
      for (const e of ['play', 'pause', 'playing', 'waiting', 'durationchange', 'seeked']) el.addEventListener(e, () => this.el === el && this.changed(e));
      el.addEventListener('ended', () => this.el === el && this.on.ended());
      el.addEventListener('error', () => this.el === el && el.getAttribute('src') && this.fail());
    }
  }
  unlock() { // called from a real tap, so later plays may start from a phone
    for (const el of [this.video, this.audio, ...this.loud]) { el.load(); el.play().catch(() => {}); }
  }
  wire(ac) { // our own volume control, once there is an audio engine to run it
    if (this.gain || !ac || this.canVol) return;
    this.ac = ac; this.gain = ac.createGain(); this.gain.connect(ac.destination);
    for (const el of this.loud) ac.createMediaElementSource(el).connect(this.gain);
  }
  get local() { return !!(this.item && this.own && this.sdk?.live); } // Spotify really plays on this computer, so the buttons act on it directly
  get hushed() { return this.muted || this.silent; }
  hush(on) { // hand the sound to another device, or take it back
    if (this.silent === on) return; this.silent = on;
    if (this.own) return this.on.change();
    if (AWAY.includes(this.kind)) { const it = this.item; this.load(it); this.on.reload?.(it); return; }
    if (on && this.tapping) { this.tapping = false; this.on.tap(false); this.play(); }
    this.applyMute(); this.on.change();
  }
  cover({ t, s, art }) { // the big sleeve and title on the screens
    const img = $('#spbox img'), b = document.createElement('h1'), p = document.createElement('p'); b.textContent = t; p.textContent = s || '';
    img.hidden = !art; if (art && img.src !== art) img.src = art; $('#sphost').replaceChildren(b, p);
  }
  report(m) { // news from the device that is really playing it
    if (!this.away) return;
    if (this.kind === 'sp' && m.t && (m.t !== this.track?.t || m.s !== this.track?.s)) { this.track = { t: m.t, s: m.s, art: m.art }; this.cover({ ...this.track, art: m.art || this.item.art }); }
    const fresh = Date.now() - (this.told || 0); // right after a button press, older news may still be on its way
    if (!m.now && (this.own ? fresh < 500 && !!m.playing !== this.awOn : fresh < 2500)) return this.on.change();
    this.awOn = !!m.playing; this.awPos = +m.pos || 0; this.awDur = +m.dur || 0; this.awAt = Date.now(); this.on.change();
  }
  changed(e) { if (e === 'playing') { this.started = true; clearTimeout(this.watch); } this.on.change(); }
  fail(why) { if (!this.item) return; const t = this.item.t; this.stop(); this.on.error(why || `${t} is not on air right now`); }
  async load(item) {
    this.stop(true);
    const turn = this.turn = {}; this.item = item; this.started = false; this.kind = item.k; this.own = item.k === 'sp' && !!this.app; this.track = null; this.away = this.own || this.silent && AWAY.includes(item.k); // app: someone's Spotify app plays it
    document.querySelectorAll('.surface').forEach(s => (s.hidden = true));
    if (this.away) { // nothing to load here: one device plays it, this one shows it
      this.awOn = this.started = true; this.awPos = this.awDur = 0; this.awAt = this.told = Date.now();
      if (item.k === 'sp') { $('#spbox').hidden = false; $('#spbox').style.setProperty('--c', item.c); this.cover(item); }
      return this.on.change();
    }
    this.on.change();
    clearTimeout(this.watch);
    this.watch = setTimeout(() => this.turn === turn && !this.started && !this.tapping && this.fail(), 25000);
    try {
      if (item.k === 'hls') await this.stream(item.url, turn);
      else if (item.k === 'file') await this.direct(this.video, item.url, turn);
      else if (item.k === 'radio') await this.direct(this.audio, item.url, turn);
      else if (item.k === 'ia') { const url = await this.archive(item.ia); if (this.turn === turn) await this.direct(this.video, url, turn); }
      else if (item.k === 'yt') await this.youtube(item, turn);
      else if (item.k === 'tw') await this.twitch(item, turn);
      else if (item.k === 'sp') await this.spotify(item, turn);
      else if (item.k === 'vimeo') this.vimeo(item);
    } catch (e) { console.warn(e); if (this.turn === turn) this.fail(e.message); }
  }
  async direct(el, url, turn) {
    // Only servers that allow it can go through our volume control; the rest play the plain way.
    if (turn && this.gain && this.ac.state === 'running' && await open(url)) el = this.loud[el === this.video ? 0 : 1];
    if (turn && this.turn !== turn) return;
    this.el = el; if (el.tagName === 'VIDEO') el.hidden = false;
    el.src = url; el.muted = this.hushed; if (this.item?.start) el.addEventListener('loadedmetadata', () => { if (this.el === el && this.item?.start) el.currentTime = this.item.start; }, { once: true }); if (this.canVol) el.volume = this.vol / 100;
    el.play().catch(e => { if (e.name === 'NotAllowedError' && this.el === el) { this.tapping = true; this.on.tap(true); } });
  }
  async stream(url, turn) {
    if (this.video.canPlayType('application/vnd.apple.mpegurl')) {
      if (this.saver || this.mini) url = await lighter(url, this.mini ? 300 : 540);
      if (this.turn === turn) this.direct(this.video, url);
      return;
    }
    await loadHls(); if (this.turn !== turn) return;
    if (!window.Hls.isSupported()) throw new Error('This browser cannot play live TV');
    const hls = this.hls = new window.Hls({ capLevelToPlayerSize: true, maxBufferLength: 20, startLevel: 0 });
    hls.on('hlsManifestParsed', () => { if (this.saver || this.mini) { const i = hls.levels.findLastIndex(l => l.height && l.height <= (this.mini ? 300 : 540)); if (i >= 0) hls.autoLevelCapping = i; } });
    hls.on('hlsError', (_, d) => d.fatal && this.hls === hls && this.fail());
    this.el = this.video; this.video.hidden = false; this.video.muted = this.hushed;
    hls.loadSource(url); hls.attachMedia(this.video); this.video.play().catch(() => {});
  }
  async archive(id) {
    const j = await (await fetch('https://archive.org/metadata/' + encodeURIComponent(id))).json();
    let mp4 = (j.files || []).filter(f => /\.mp4$/i.test(f.name) && !f.private).sort((a, b) => a.size - b.size);
    const long = Math.max(0, ...mp4.map(f => +f.length || 0)); mp4 = mp4.filter(f => !long || (+f.length || 0) > long * .8); // full copies, not clips
    if (!mp4.length) throw new Error('No playable copy of this film');
    const pick = this.saver ? mp4[0] : mp4.findLast(f => f.size < 2.5e9) || mp4[0];
    return `https://archive.org/download/${encodeURIComponent(id)}/${pick.name.split('/').map(encodeURIComponent).join('/')}`;
  }
  async youtube(item, turn) {
    await loadYT(); if (this.turn !== turn) return;
    $('#ytbox').hidden = false; this.fitYT();
    const go = () => {
      if (this.turn !== turn) return;
      if (item.v) this.yt.loadVideoById({ videoId: item.v, startSeconds: item.start || 0 }); else this.yt.loadPlaylist({ list: item.list, listType: 'playlist', index: 0 });
      begin();
    };
    const begin = () => {
      this.skips = 0; if (this.silent) this.yt.mute(); this.yt.playVideo();
      this.hushed ? this.yt.mute() : this.yt.unMute();
      if (this.canVol) this.yt.setVolume(this.vol);
      // Browsers may refuse sound until the video itself is touched once. Start silent rather than not at all.
      clearTimeout(this.quiet);
      const check = () => {
        if (this.turn !== turn || this.started) return;
        if (this.yt.getPlayerState() === 3 && !(this.mini && ++slow > 3)) this.quiet = setTimeout(check, 1500); // only slow, not blocked
        else this.silentStart();
      };
      let slow = 0; this.quiet = setTimeout(check, this.mini ? 2200 : 4000);
    };
    this.replay = go;
    if (this.yt) { if (this.yt.loadVideoById) go(); return; } // still starting up: onReady picks up the newest choice
    this.yt = new window.YT.Player('yt', {
      width: '100%', height: '100%', ...(item.v ? { videoId: item.v } : {}), // an empty player reports an error, so start it with something
      playerVars: { ...(item.v ? {} : { listType: 'playlist', list: item.list }), ...(item.start ? { start: Math.floor(item.start) } : {}), ...(this.silent ? { mute: 1 } : {}), autoplay: 1, playsinline: 1, rel: 0, iv_load_policy: 3, fs: 0, origin: location.origin },
      events: {
        onReady: () => { if (this.kind !== 'yt') this.yt.stopVideo(); else if (this.turn === turn) begin(); else this.replay?.(); },
        onAutoplayBlocked: () => this.silentStart(),
        onStateChange: ({ data }) => {
          if (this.kind !== 'yt') return;
          if (data === 1 && this.mini && !this.hushed) setTimeout(() => { if (this.turn && this.kind === 'yt' && !this.hushed && !this.tapping && this.yt.getPlayerState() === 1 && this.yt.isMuted()) { this.started = false; this.silentStart(); } }, 800); // it gave up on sound by itself
          if (data === 1) { if (!this.started) this.again(); this.started = true; clearTimeout(this.watch); clearTimeout(this.quiet); if (this.tapping && !this.yt.isMuted()) { this.tapping = false; this.on.tap(false); } }
          const list = this.item?.list && this.yt.getPlaylist?.();
          if (data === 0 && !(list && this.yt.getPlaylistIndex() < list.length - 1)) this.on.ended(); else this.on.change();
        },
        onError: ({ data }) => {
          if (this.kind !== 'yt' || !this.item) return;
          if (this.item.list && this.yt.getPlaylist?.()?.length > 1 && ++this.skips < 5) return this.yt.nextVideo();
          console.warn('YouTube error', data);
          this.fail(data === 101 || data === 150 ? 'That video only plays inside YouTube itself' : 'YouTube could not play that');
        },
      },
    });
  }
  silentStart() {
    if (this.kind !== 'yt' || this.started) return;
    clearTimeout(this.quiet);
    if (this.mini && !this.hushed) { // a phone that should be the speaker: silence is no use. Lay the video ready, so that one real tap on it starts it with sound. After that it may go on by itself.
      const videoId = this.item.v || this.videoId; this.yt.unMute(); this.yt.cueVideoById({ videoId, startSeconds: this.item.start || 0 }); this.tapping = true; return this.on.tap(true);
    }
    this.yt.mute(); this.yt.playVideo(); if (!this.silent) { this.tapping = true; this.on.tap(true); }
  }
  heard() { // has someone turned the sound on by touching the video?
    if (this.tapping && this.ytUp && this.started && !this.yt.isMuted()) { this.tapping = false; this.on.tap(false); }
  }
  fitYT() { // YouTube picks quality from the player's size, so data saver makes it small and scales it up
    if (this.mini) return;
    const box = $('#ytbox'), w = document.body.clientWidth, s = this.saver && w > 900 ? w / 854 : 1;
    Object.assign(box.style, { width: w / s + 'px', height: document.body.clientHeight / s + 'px', transform: `scale(${s})` });
  }
  async twitch(item, turn) {
    await loadTwitch(); if (this.turn !== turn) return;
    const box = $('#twbox'); box.hidden = false; box.replaceChildren();
    const p = this.tw = new window.Twitch.Player('twbox', { ...(item.video ? { video: item.video } : { channel: item.ch }), width: '100%', height: '100%', parent: [location.hostname], muted: this.hushed, autoplay: true });
    const T = window.Twitch.Player;
    p.addEventListener(T.PLAYING, () => { if (this.tw !== p) return; this.twOn = true; this.again(); this.changed('playing'); if (this.saver || this.mini) { const q = p.getQualities?.().findLast(q => (this.mini ? /^(160|360)p|audio/ : /^(480|360)p/).test(q.name)); if (q) p.setQuality(q.group); } });
    p.addEventListener(T.PAUSE, () => { if (this.tw !== p) return; this.twOn = false; this.on.change(); });
    p.addEventListener(T.OFFLINE, () => this.tw === p && this.fail(`${item.t} is offline right now`));
    p.addEventListener(T.ENDED, () => this.tw === p && this.on.ended());
  }
  async spotify(item, turn) {
    await loadSp(); if (this.turn !== turn) return;
    const box = $('#spbox'), img = box.querySelector('img'), slot = document.createElement('div');
    box.hidden = false; box.style.setProperty('--c', item.c); img.hidden = !item.art; if (item.art) img.src = item.art;
    $('#sphost').replaceChildren(slot);
    this.spPos = this.spDur = 0; this.spOn = false; this.started = false;
    window.SpotifyEmbeds.createController(slot, { uri: 'spotify:' + item.uri.replace('/', ':'), width: '100%', height: '100%', theme: 'dark' }, c => {
      if (this.turn !== turn) return c.destroy();
      this.sp = c;
      c.addListener('ready', () => {
        clearTimeout(this.watch); c.play(); this.on.change(); $('#tune').classList.add('off');
        // Same rule as YouTube: the very first sound may need one touch on the iPad.
        this.quiet = setTimeout(() => { if (this.turn === turn && !this.started) { this.tapping = true; this.on.tap(true); } }, 4000);
      });
      c.addListener('playback_update', ({ data }) => {
        if (this.turn !== turn) return;
        this.spOn = !data.isPaused; this.spPos = data.position / 1000; this.spDur = data.duration / 1000;
        if (this.spOn && data.position > 0) { clearTimeout(this.quiet); this.started = true; if (this.tapping) { this.tapping = false; this.on.tap(false); } }
        const now = Math.floor(data.position / 4000) + this.spOn; if (now !== this.spLast) { this.spLast = now; this.on.change(); }
      });
    });
  }
  vimeo(item) {
    const box = $('#twbox'); box.hidden = false;
    const f = this.vm = document.createElement('iframe');
    f.allow = 'autoplay; fullscreen'; f.src = `https://player.vimeo.com/video/${item.v}?autoplay=1&playsinline=1${this.silent ? '&muted=1' : ''}${item.h ? '&h=' + encodeURIComponent(item.h) : ''}`;
    const send = (method, value) => f.contentWindow?.postMessage(JSON.stringify({ method, value }), 'https://player.vimeo.com');
    this.vmSend = send; this.vmPos = this.vmDur = 0; this.vmOn = false;
    this.vmHear = e => {
      if (e.source !== f.contentWindow) return;
      let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
      if (d.event === 'ready') for (const n of ['play', 'pause', 'ended', 'timeupdate']) send('addEventListener', n);
      if (d.event === 'play') { this.vmOn = true; this.changed('playing'); }
      if (d.event === 'pause') { this.vmOn = false; this.on.change(); }
      if (d.event === 'timeupdate') { this.vmPos = d.data.seconds; this.vmDur = d.data.duration; if (!this.started) { this.vmOn = true; this.changed('playing'); } }
      if (d.event === 'ended') this.on.ended();
    };
    addEventListener('message', this.vmHear);
    box.replaceChildren(f);
  }
  get ytUp() { return this.kind === 'yt' && this.yt?.getPlayerState; }
  get playing() {
    if (this.away) return this.awOn;
    if (this.ytUp) return [1, 3].includes(this.yt.getPlayerState());
    if (this.kind === 'tw') return !!this.twOn;
    if (this.kind === 'vimeo') return this.vmOn;
    if (this.kind === 'sp') return !!this.spOn;
    return !!this.el && !this.el.paused;
  }
  get pos() { return this.away ? this.awPos + (this.awOn && this.awDur ? (Date.now() - this.awAt) / 1000 : 0) : (this.ytUp ? this.yt.getCurrentTime() : this.kind === 'tw' ? this.tw?.getCurrentTime?.() : this.kind === 'vimeo' ? this.vmPos : this.kind === 'sp' ? this.spPos : this.el?.currentTime) || 0; }
  get dur() {
    const d = this.away ? this.awDur : this.ytUp ? this.yt.getDuration() : this.kind === 'tw' ? (this.item?.video ? this.tw?.getDuration?.() : 0) : this.kind === 'vimeo' ? this.vmDur : this.kind === 'sp' ? this.spDur : this.el?.duration;
    return Number.isFinite(d) ? d || 0 : 0; // 0 means live
  }
  get title() { return (this.away && this.track?.t) || (this.ytUp && this.started && this.yt.getVideoData?.()?.title) || this.item?.t || ''; }
  get date() { const d = this.hls ? this.hls.playingDate : this.el?.getStartDate?.(), t = d && d.getTime(); return t > 1e12 ? (this.hls ? t : t + this.el.currentTime * 1000) : 0; } // real-world time of a live picture
  get videoId() { return (this.ytUp && this.started && this.yt.getVideoData?.()?.video_id) || this.item?.v; }
  speed(r) { if (this.ytUp) this.yt.setPlaybackRate(r); else if (this.el && this.el.playbackRate !== r) this.el.playbackRate = r; }
  shift(by) { // small jump, also inside live TV
    if (this.dur) return this.seek(this.pos + by); const el = this.el, b = el?.seekable; if (b?.length) el.currentTime = Math.max(b.start(0), Math.min(b.end(b.length - 1) - 1, el.currentTime + by));
  }
  asked(on) { if (this.away) { this.awPos = this.pos; this.awAt = this.told = Date.now(); this.awOn = on; this.on.change(); } return this.away; }
  play() { if (this.local) this.sdk.play(); if (this.asked(true)) return; if (this.ytUp) this.yt.playVideo(); else if (this.kind === 'tw') this.tw?.play(); else if (this.kind === 'vimeo') this.vmSend('play'); else if (this.kind === 'sp') this.spPos ? this.sp?.resume() : this.sp?.play(); else this.el?.play().catch(() => {}); }
  pause() { if (this.local) this.sdk.pause(); if (this.asked(false)) return; if (this.ytUp) this.yt.pauseVideo(); else if (this.kind === 'tw') this.tw?.pause(); else if (this.kind === 'vimeo') this.vmSend('pause'); else if (this.kind === 'sp') this.sp?.pause(); else this.el?.pause(); }
  toggle() { this.playing ? this.pause() : this.play(); }
  seek(t) {
    if (!this.dur) return; t = Math.max(0, Math.min(this.dur - 1, t));
    this.jumps = (this.jumps || 0) + 1; this.jumpTo = t; if (this.local) this.sdk.seek(t); if (this.away) { this.awPos = t; this.awAt = this.told = Date.now(); return this.on.change(); }
    if (this.ytUp) this.yt.seekTo(t, true); else if (this.kind === 'tw') this.tw.seek(t); else if (this.kind === 'vimeo') this.vmSend('setCurrentTime', t); else if (this.kind === 'sp') this.sp?.seek(t); else this.el.currentTime = t;
    this.on.change();
  }
  mute(m) {
    this.muted = m; this.applyMute(); this.on.change();
  }
  applyMute() {
    const m = this.hushed; if (this.sdk && this.own) this.sdk.volume(m ? 0 : this.vol / 100);
    for (const el of [this.video, this.audio, ...this.loud]) el.muted = m;
    if (this.yt?.mute) m ? this.yt.mute() : this.yt.unMute();
    if (this.kind === 'tw') this.tw?.setMuted(m);
    if (this.kind === 'vimeo') this.vmSend('setVolume', m ? 0 : 1);
  }
  again() { if (!this.canVol && this.vol < 100) this.volume(this.vol); } // a new video starts at full volume, so set ours again
  // Inside YouTube and Twitch players only the Couch helper can reach the sound.
  ask() {
    const f = (this.kind === 'yt' ? $('#ytbox') : $('#twbox')).querySelector('iframe'); if (!f || !document.documentElement.dataset.couchHelper) return 'helper';
    return new Promise(done => {
      const hear = e => { if (e.source === f.contentWindow && e.data?.couch === 'vol') end(e.data.note || null); }, end = n => { removeEventListener('message', hear); clearTimeout(t); done(n); }, t = setTimeout(() => end('locked'), 1500);
      addEventListener('message', hear); f.contentWindow.postMessage({ couch: 'vol', v: this.vol }, new URL(f.src).origin);
    });
  }
  async volume(v) {
    this.vol = Math.max(0, Math.min(100, Math.round(v))); if (this.muted) this.mute(false);
    if (this.own) { this.volNote = this.local ? null : 'spot'; this.sdk?.volume(this.vol / 100); return this.on.change(); }
    if (!this.canVol) {
      if (this.gain) this.gain.gain.value = (this.vol / 100) ** 1.6;
      const turn = this.turn;
      const note = !this.item || this.loud.includes(this.el) ? null : ['yt', 'tw'].includes(this.kind) && !this.el ? await this.ask() : 'locked';
      if (this.turn === turn) { this.volNote = note; this.on.change(); }
      return;
    }
    this.video.volume = this.audio.volume = this.vol / 100; this.yt?.setVolume?.(this.vol);
    if (this.kind === 'tw') this.tw?.setVolume(this.vol / 100); if (this.kind === 'vimeo') this.vmSend('setVolume', this.vol / 100);
    this.on.change();
  }
  skip() { // next inside a YouTube playlist, if there is one
    const l = this.ytUp && this.item?.list && this.yt.getPlaylist?.();
    if (l && this.yt.getPlaylistIndex() < l.length - 1) { this.yt.nextVideo(); return true; }
    return false;
  }
  stop(keep) {
    clearTimeout(this.watch); clearTimeout(this.quiet); this.turn = null; this.volNote = null;
    if (this.local) this.sdk.pause(); if (this.sdk) this.sdk.live = false;
    if (this.tapping) { this.tapping = false; this.on.tap(false); }
    const el = this.el; this.el = null;
    this.hls?.destroy(); this.hls = null;
    if (el) { el.pause(); el.removeAttribute('src'); el.load(); }
    if (this.yt?.stopVideo) this.yt.stopVideo();
    if (this.vmHear) { removeEventListener('message', this.vmHear); this.vmHear = null; }
    if (this.sp) { this.sp.destroy(); this.sp = null; this.spOn = false; $('#sphost').replaceChildren(); }
    this.tw = null; this.twOn = false; $('#twbox').replaceChildren();
    this.item = null; this.kind = null; this.away = false; this.started = false;
    if (!keep) { document.querySelectorAll('.surface').forEach(s => (s.hidden = true)); this.on.change(); }
  }
}

async function open(url) { const c = new AbortController(), t = setTimeout(() => c.abort(), 2000); try { const r = await fetch(url, { signal: c.signal }); return r.ok; } catch { return false; } finally { clearTimeout(t); c.abort(); } }

// Data saver for live TV: read the stream's menu of qualities and take the best one at or under ~540p.
async function lighter(url, max = 540) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(2500) }), text = await r.text(), lines = text.split('\n');
    if (/TYPE=AUDIO[^\n]*URI=/.test(text)) return url; // sound is separate: leave it alone
    let best = null;
    lines.forEach((l, i) => {
      if (!l.startsWith('#EXT-X-STREAM-INF')) return;
      const h = +(l.match(/RESOLUTION=\d+x(\d+)/)?.[1] || 0), bw = +(l.match(/[:,]BANDWIDTH=(\d+)/)?.[1] || 0), uri = lines[i + 1]?.trim();
      if (uri && !uri.startsWith('#') && h && h <= max && (!best || bw > best.bw)) best = { bw, uri };
    });
    return best ? new URL(best.uri, r.url).href : url;
  } catch { return url; }
}
