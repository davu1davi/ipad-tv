// Full screen that survives going from Couch to Netflix and back. A web page alone cannot do that.
// Turned off from the phone, it stays off until turned on again or Chrome is restarted.
async function size(tab, flip) {
  const { small } = await chrome.storage.session.get('small'), w = await chrome.windows.get(tab.windowId);
  const on = flip ? w.state !== 'fullscreen' : !small;
  if (flip) await chrome.storage.session.set({ small: !on });
  if (on !== (w.state === 'fullscreen')) { if (on) await chrome.windows.update(w.id, { state: 'fullscreen' }); else { await chrome.windows.update(w.id, { state: 'normal' }); await chrome.windows.update(w.id, { state: 'maximized' }).catch(() => {}); } }
}
// Chrome keeps a page silent until someone has pressed something on it. This tells Chrome that someone did, on their phone.
// On a website someone added it can also make one real press (at), for players that answer to nothing else.
// Those are the only things the debugger permission is used for: it reads nothing and lets go at once.
let turn = Promise.resolve(); const touch = (tab, at) => (turn = turn.catch(() => {}).then(() => touchNow(tab, at))); // one after the other
async function touchNow(tab, at) {
  const t = { tabId: tab.id }; await chrome.debugger.attach(t, '1.3');
  const mouse = (type, more) => chrome.debugger.sendCommand(t, 'Input.dispatchMouseEvent', { type, x: at[0], y: at[1], ...more });
  try { if (at) { await mouse('mouseMoved'); await mouse('mousePressed', { button: 'left', clickCount: 1 }); await mouse('mouseReleased', { button: 'left', clickCount: 1 }); } else await chrome.debugger.sendCommand(t, 'Runtime.evaluate', { expression: '0', userGesture: true }); } finally { await chrome.debugger.detach(t).catch(() => {}); }
}
// Websites people add themselves: we only ever work in the one tab that Couch sent there, and not in any other.
const OURS = [["davu1davi.github.io","/ipad-tv/"],["netflix.com","/"],["youtube.com","/"],["spotify.com","/"],["disneyplus.com","/"],["hulu.com","/"],["primevideo.com","/"],["hbomax.com","/"],["max.com","/"],["peacocktv.com","/"],["paramountplus.com","/"],["tubitv.com","/"],["espn.com","/"],["crunchyroll.com","/"],["twitch.tv","/"],["tiktok.com","/"],["tv.apple.com","/"],["www.amazon.com","/gp/video/"]]; // these have the add-on already
const ours = url => { const u = new URL(url); return OURS.some(([h, path]) => (u.hostname === h || u.hostname.endsWith('.' + h)) && u.pathname.startsWith(path)); };
const siteTab = async () => (await chrome.storage.session.get('site')).site;
async function enter(d) {
  if (!/^(https?|about|blob):/.test(d.url) || d.url.startsWith('http') && ours(d.url) || d.tabId !== await siteTab()) return;
  chrome.scripting.executeScript({ target: { tabId: d.tabId, frameIds: [d.frameId] }, files: ['content.js'], injectImmediately: true }).catch(() => {});
}
chrome.webNavigation.onDOMContentLoaded.addListener(enter);
chrome.webNavigation.onCommitted.addListener(d => { if (!d.frameId) setTimeout(enter, 2500, d); }); // a slow page: don't wait for all of it
// A press on a phone opened another tab: the phone can't follow there. The same site goes on in our tab, anything else (mostly adverts) is closed.
let pressedAt = 0; const site2 = u => { try { return new URL(u).hostname.split('.').slice(-2).join('.'); } catch { return ''; } };
chrome.tabs.onCreated.addListener(async t => {
  const id = await siteTab(); if (!id || t.openerTabId !== id || Date.now() - pressedAt > 4000) return;
  const us = await chrome.tabs.get(id); let url = t.pendingUrl || t.url; for (let i = 0; i < 10 && !/^https?:/.test(url || ''); i++) { await new Promise(r => setTimeout(r, 100)); const n = await chrome.tabs.get(t.id).catch(() => null); if (!n) return; url = n.pendingUrl || n.url; }
  if (/^https?:/.test(url || '') && site2(url) === site2(us.url)) await chrome.tabs.update(id, { url }); await chrome.tabs.remove(t.id).catch(() => {}); chrome.tabs.update(id, { active: true });
});
// A site that is down, or never answers, must not strand anyone on Chrome's error page: go back, and say so.
let waiting = 0;
async function rescue(id) {
  const s = JSON.parse((await chrome.storage.local.get('session')).session || 'null'); if (!s?.home || id !== await siteTab()) return;
  if ((await chrome.storage.session.get('arrived')).arrived) { chrome.tabs.sendMessage(id, { oops: 1 }).catch(() => {}); return chrome.tabs.goBack(id).catch(() => chrome.tabs.update(id, { url: s.home })); }
  await chrome.storage.session.remove('site'); await chrome.storage.local.set({ session: JSON.stringify({ ...s, pending: undefined, failed: s.name, at: Date.now() }) }); chrome.tabs.update(id, { url: s.home });
}
chrome.webNavigation.onErrorOccurred.addListener(async d => { if (d.frameId || d.tabId !== await siteTab() || /ERR_ABORTED|BLOCKED_BY_CLIENT/.test(d.error)) return; clearTimeout(waiting); rescue(d.tabId); });
chrome.webNavigation.onCommitted.addListener(async d => { if (d.frameId || d.tabId !== await siteTab() || !/^http/.test(d.url)) return; if (d.url.startsWith('https://davu1davi.github.io/ipad-tv/')) return; clearTimeout(waiting); });
chrome.webNavigation.onDOMContentLoaded.addListener(async d => { if (!d.frameId && d.tabId === await siteTab() && /^http/.test(d.url) && !d.url.startsWith('https://davu1davi.github.io/ipad-tv/')) chrome.storage.session.set({ arrived: 1 }); });
chrome.tabs.onRemoved.addListener(async id => { if (id === await siteTab()) chrome.storage.session.remove('site'); });
async function between(m, from) { // a page and the frames in it, talking through us
  const id = from.tab.id, couch = !from.frameId && (from.url || '').startsWith('https://davu1davi.github.io/ipad-tv/') || (from.url || '').startsWith('http://localhost:');
  if (m.site) { if (!couch) return false; clearTimeout(waiting); waiting = setTimeout(rescue, 22000, id); await chrome.storage.session.remove('arrived'); return chrome.storage.session.set({ site: id }); }
  if (id !== await siteTab()) return false;
  if (m.home) return couch && chrome.storage.session.remove('site');
  if (m.mine) return true;
  if (m.up && from.frameId) return chrome.tabs.sendMessage(id, { up: m.up, f: from.frameId }, { frameId: 0 });
  if (from.frameId) return false;
  if (m.down) return chrome.tabs.sendMessage(id, { down: m.down }, { frameId: m.f });
  if (m.press) { pressedAt = Date.now(); return true; }
  if (m.pic) { const t = await chrome.tabs.get(id); return t.active ? chrome.tabs.captureVisibleTab(t.windowId, { format: 'jpeg', quality: 72 }) : false; } // only ever this tab, and only while it is the one in front
  if (m.click) return touch(from.tab, m.click.map(Number));
}
chrome.runtime.onMessage.addListener((m, from, reply) => {
  if (!from.tab) return;
  if (m && typeof m === 'object') { between(m, from).then(x => reply(x ?? true), () => reply(false)); return true; }
  if (from.frameId) return;
  const job = m === 'full' ? size(from.tab) : m === 'window' ? size(from.tab, true) : m === 'touch' ? touch(from.tab) : null;
  if (job) { job.then(() => reply(true), () => reply(false)); return true; }
});
// Just added: refresh Couch pages that are already open, so they notice.
chrome.runtime.onInstalled.addListener(async () => {
  const open = await chrome.tabs.query({ url: 'https://davu1davi.github.io/ipad-tv/*' });
  for (const t of open) chrome.tabs.reload(t.id);
  const setup = open.find(t => t.url?.includes('setup.html')); if (setup) chrome.tabs.update(setup.id, { active: true });
});
