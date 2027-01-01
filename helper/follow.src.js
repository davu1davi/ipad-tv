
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
