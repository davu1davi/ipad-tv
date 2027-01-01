// Runs inside Netflix's own page, where its player can be reached.
function netflixSeek({ by, to }) {
  try {
    const all = window.netflix.appContext.state.playerApp.getAPI().videoPlayer, p = all.getVideoPlayerBySessionId(all.getAllPlayerSessionIds().find(i => i.startsWith('watch-')));
    if (by != null || to != null) p.seek(Math.max(0, Math.min(p.getDuration() - 1000, to != null ? to * 1000 : p.getCurrentTime() + by * 1000)));
    return !!p;
  } catch { return false; }
}
addEventListener('couch-nf', e => { let m; try { m = JSON.parse(e.detail); } catch { return; } if (netflixSeek(m)) document.documentElement.dataset.couchNf = '1'; });
