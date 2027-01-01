
// ---- The second screen inside Netflix ----
// This iPad is signed in to Netflix itself and plays its own copy. We only press play and pause and skip, so that it stays level with the main screen.
function onFollow() {
  const el = document.createElement('div'); el.style.cssText = 'all:initial;position:fixed;left:50%;top:24px;transform:translateX(-50%);max-width:86vw;padding:12px 22px;border-radius:24px;background:#f4f4f5;color:#09090b;font:550 18px system-ui,sans-serif;text-align:center;z-index:2147483647;pointer-events:none;opacity:0;transition:opacity .2s';
  (document.body || root).append(el);
  let t; const say = (text, ms = 4000) => { el.textContent = text; el.style.opacity = 1; clearTimeout(t); if (ms) t = setTimeout(() => (el.style.opacity = 0), ms); };
  const home = COUCH.test(MARK.home) ? MARK.home : 'https://davu1davi.github.io/ipad-tv/';
  if (!/(^|\.)netflix\.com$/.test(location.hostname)) return say('This works on Netflix only. Open Couch to see everything else.', 8000);
  let id; try { id = sessionStorage.getItem('couch.fid'); if (!id) sessionStorage.setItem('couch.fid', id = rid(10)); } catch { id = rid(10); }
  let w = null, asked = '', askedAt = 0, hold = 0, lag = .4, skipped = false, off = [], quieted = null, gone = false, told = false, tapped = false;
  const path = u => { try { const x = new URL(u); return x.hostname.endsWith('netflix.com') && /^\/watch\/\d+$/.test(x.pathname) ? x.pathname : ''; } catch { return ''; } };
  const link = new RemoteLink(MARK.code, id, { name: 'iPad', screen: true }, {
    brokers: MARK.brokers,
    message(m) {
      if (gone) return;
      if (m.t === 'scr' || m.t === 'state' && m.layer === 'ext' && m.ext !== 'Netflix') { gone = true; say('Back to Couch', 0); return setTimeout(() => { location.href = home; }, 300); } // the main screen left Netflix
      if (m.t !== 'state' || m.layer !== 'ext') return;
      if (!m.watch) return say('The computer needs the newest Couch add-on first. On your phone, tap More, then Update it.', 9000);
      if (w && m.watch.u !== w.u) { off = []; told = false; }
      w = m.watch;
    },
  });
  const clock = () => Date.now() + (link.offset || 0), target = () => w.pos + (w.playing ? Math.max(0, clock() - w.at) / 1000 : 0);
  const video = () => [...document.querySelectorAll('video')].filter(v => v.duration > 0).sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
  addEventListener('pointerup', e => { if (!e.isTrusted || tapped) return; tapped = true; try { (root.requestFullscreen || root.webkitRequestFullscreen)?.call(root)?.catch?.(() => {}); } catch {} }, true);
  say('Looking for the main screen', 0);
  // Netflix's own player. It can hold several: trailers, and the next episode getting ready. We want the one for this address.
  const player = () => { try {
    const all = window.netflix.appContext.state.playerApp.getAPI().videoPlayer, ps = all.getAllPlayerSessionIds().filter(i => !/^motion|billboard|preview/i.test(i)).map(i => all.getVideoPlayerBySessionId(i)).filter(Boolean), id = location.pathname.split('/').pop();
    return ps.find(p => { try { return String(p.getMovieId()) === id; } catch {} }) || ps.at(-1) || null;
  } catch { return null; } };
  let way = 0, from = null; // ways to skip, best first; when one turns out to do nothing we go on to the next
  const skip = (v, by) => {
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
    if (v !== quieted) { quieted = v; v.muted = true; off = []; } // one sound in the car: the main screen's
    if (w.playing === v.paused) { if (now < hold) return; hold = now + 900; off = []; w.playing ? v.play().catch(() => say('Tap the screen once to start', 6000)) : v.pause(); return; }
    if (told !== 'on') { told = 'on'; say('In step with the main screen, sound comes from there' + (tapped ? '' : '. Tap once for full screen'), 5000); }
    if (now < hold || v.seeking || v.readyState < 3 && w.playing) return;
    worked(v); const d = v.currentTime - target();
    if (!w.playing) { if (Math.abs(d) > .5 && way === 0) { hold = now + 2000; skip(v, -d); } return; }
    off.push(d); if (off.length > 4) off.shift(); if (off.length < (Math.abs(d) > 3 ? 2 : 4)) return;
    const m = [...off].sort((a, b) => a - b)[off.length >> 1], big = Math.abs(m);
    if (way && big < (way === 1 ? 12 : 600) && big > .25) { v.playbackRate = m < 0 ? (big > 4 ? 2 : 1.25) : big > 4 ? .5 : .8; say(`Catching up, ${Math.round(big)} s to go`, 1500); hold = now + 500; off = []; } // no fine skips here: play faster or slower for a moment, nobody hears it
    else if (big > .8) { // skip, and learn how long a skip takes here
      if (skipped && big < 8) lag = Math.max(0, Math.min(4, lag - m * .6));
      skipped = big < 8; v.playbackRate = 1; hold = now + 2200; off = []; skip(v, -m + lag); if (!skipped) skipped = true;
    } else v.playbackRate = big < .04 ? 1 : 1 - Math.max(-.08, Math.min(.08, m * .6)); // too small to notice
  };
  setInterval(tick, 250);
  addEventListener('pagehide', () => { gone = true; });
}
