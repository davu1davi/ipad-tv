// Joins v3/js/link.js and helper.src.js into the one file Safari's Userscripts extension needs: node helper/build.mjs
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const at = p => new URL(p, import.meta.url);
const link = readFileSync(at('../v3/js/link.js'), 'utf8').split('// ---- A remote: talks to one TV ----')[0].replace(/^export /gm, '');
const all = readFileSync(at('../v3/js/link.js'), 'utf8').replace(/^export /gm, ''), follow = readFileSync(at('follow.src.js'), 'utf8'); // a second screen joins the way a phone does
const src = readFileSync(at('helper.src.js'), 'utf8'), raw = 'https://raw.githubusercontent.com/davu1davi/ipad-tv/main/helper/couch.user.js';
const hosts = src.match(/const HOSTS = \[(.*?)\]/)[1].match(/[\w.]+\.\w+/g).filter(h => !['apple.com', 'amazon.com'].includes(h));
const same = readFileSync(at('../v3/js/catalog.js'), 'utf8').match(/const DRIVEN = \[(.*?)\]/)[1].match(/[\w.]+\.\w+/g); if (same.join() !== hosts.join()) throw new Error('DRIVEN in v3/js/catalog.js must list the same sites as HOSTS');
const match = ['https://raw.githack.com/davu1davi/ipad-tv/*', 'https://davu1davi.github.io/ipad-tv/*', ...hosts.map(h => `https://*.${h}/*`), 'https://tv.apple.com/*', 'https://www.amazon.com/gp/video/*'];
writeFileSync(at('couch.user.js'), `// ==UserScript==
// @name         Couch
// @description  Lets the Couch phone remote control Netflix and other streaming sites in Safari on this iPad.
// @version      1.3.0
${match.map(m => `// @match        ${m}`).join('\n')}
// @grant        GM.getValue
// @grant        GM.setValue
// @inject-into  content
// @run-at       document-end
// @updateURL    ${raw}
// @downloadURL  ${raw}
// ==/UserScript==
(() => {
'use strict';
${link}
${src}
})();
`);

// The same thing for a Safari bookmark, which needs no extension.
writeFileSync(at('live.js'), `(() => {
'use strict';
if (document.documentElement.dataset.couchExt || window.__couchLive && !document.documentElement.dataset.couchMark) return; window.__couchLive = 1; // tapped twice
const BOOKMARK = 1;
${all}
${follow}
${src}
})();
`);

// And as an add-on for Chrome or Edge on a computer: starts by itself and keeps the window full screen.
// Raise VERSION here and ADDON in v3/js/ui.js together. KEY is a public key: it keeps the add-on's identity, so a newer copy replaces the older one.
const VERSION = '1.11.0', KEY = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAyrnUNlbJysw2zil7nq2tc5IL+MB9kNNvhdYUHHCT1OtDxO2XVznW9Rgmxrxf2rI0oqjj/TVP3JFbJMxmXgtTgPW4sMXLCJFBAoiZQp170Za9P9WZRH09V8igIg4AEOx4N0AwWv/hcHRt1fQEQ8jmPhLbL7khNzQL+2FuKbvs7hAr4sFBAc2FjM+hNorX4EXZ2PdjQsVRTLXbjTbKsvV62K4+JPKb08jyFu8az0kSNr5sAMd22kG5ouhzo0pSKzcqS2eIif4zwZBtT4zfgqEU4ED3YN8Ign05bFK4nThKZYHj6aAPUi7XaOQuO/kE1dY+8wzga8b7oDlhzxq3rJ+rNwIDAQAB';
const ext = at('extension/'); mkdirSync(ext, { recursive: true });
const pages = match.filter(m => !m.includes('githack')), site = 'https://davu1davi.github.io/ipad-tv/';
writeFileSync(new URL('manifest.json', ext), JSON.stringify({
  manifest_version: 3, name: 'Couch', version: VERSION, key: KEY, description: 'Lets your phone control Netflix, other streaming sites and the websites you add, when opened from Couch.',
  icons: { 512: 'icon.png' }, permissions: ['storage', 'debugger', 'scripting', 'webNavigation'], host_permissions: ['<all_urls>'], background: { service_worker: 'background.js' },
  content_scripts: [{ matches: pages, js: ['content.js'], run_at: 'document_end', all_frames: true }, { matches: ['https://*.netflix.com/*'], js: ['netflix.js'], run_at: 'document_end', world: 'MAIN' }],
}, null, 2) + '\n');
writeFileSync(new URL('background.js', ext), `// Full screen that survives going from Couch to Netflix and back. A web page alone cannot do that.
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
const OURS = ${JSON.stringify(pages.map(p => { const i = p.indexOf('/', 8); return [p.slice(8, i).replace('*.', ''), p.slice(i, -1)]; }))}; // these have the add-on already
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
chrome.webNavigation.onCommitted.addListener(async d => { if (d.frameId || d.tabId !== await siteTab() || !/^http/.test(d.url)) return; if (d.url.startsWith('${site}')) return; clearTimeout(waiting); });
chrome.webNavigation.onDOMContentLoaded.addListener(async d => { if (!d.frameId && d.tabId === await siteTab() && /^http/.test(d.url) && !d.url.startsWith('${site}')) chrome.storage.session.set({ arrived: 1 }); });
chrome.tabs.onRemoved.addListener(async id => { if (id === await siteTab()) chrome.storage.session.remove('site'); });
async function between(m, from) { // a page and the frames in it, talking through us
  const id = from.tab.id, couch = !from.frameId && (from.url || '').startsWith('${site}') || (from.url || '').startsWith('http://localhost:');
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
  const open = await chrome.tabs.query({ url: '${site}*' });
  for (const t of open) chrome.tabs.reload(t.id);
  const setup = open.find(t => t.url?.includes('setup.html')); if (setup) chrome.tabs.update(setup.id, { active: true });
});
`);
writeFileSync(new URL('content.js', ext), `(() => {
'use strict';
if (globalThis.couchRuns) return; globalThis.couchRuns = 1;
const EXTENSION = 1;
const GM = { getValue: async (k, d) => (await chrome.storage.local.get(k))[k] ?? d, setValue: (k, v) => chrome.storage.local.set({ [k]: v }) };
${link}
${src}
})();
`);
writeFileSync(new URL('netflix.js', ext), `// Runs inside Netflix's own page, where its player can be reached.
${src.match(/^function netflixSeek[\s\S]*?^}/m)[0]}
addEventListener('couch-nf', e => { let m; try { m = JSON.parse(e.detail); } catch { return; } if (netflixSeek(m)) document.documentElement.dataset.couchNf = '1'; });
`);
writeFileSync(new URL('icon.png', ext), readFileSync(at('../v3/icons/tv-512.png')));
rmSync(at('couch-chrome.zip'), { force: true });
execFileSync('zip', ['-qX', '../couch-chrome.zip', 'manifest.json', 'background.js', 'content.js', 'netflix.js', 'icon.png'], { cwd: fileURLToPath(ext) });
