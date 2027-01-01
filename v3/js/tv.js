import { $, h, icon, store, clock, dark, webURL, PLAYER_COLORS, drawQR, keepUp, catchUp, VERSION, ADDON, addonNews } from './ui.js';
import { SHELVES, find, parseM3U, website, driven, withSites, ADDSITE } from './catalog.js';
import { LOGOS } from './logos.js';
import { TvLink, RemoteLink, rid, cleanCode, ICE } from './link.js';
import { Follower, device } from './sync.js';
import { Deck } from './players.js';
import { Speaker } from './speaker.js';
import { GameHost } from '../games/kit.js';
import { follow, refresh, sky, WORDS, painter, moving, adopt } from './sky.js';
import QR from '../vendor/qr.mjs';

// ---------- things the TV remembers ----------
let code = cleanCode(store.get('code', ''));
if (code.length !== 6) store.set('code', code = rid(6));
// A second screen: shows whatever the main one shows. It joins with the main screen's code and remembers it.
// The code sits in the main screen's address, so that very link opened anywhere else becomes a second screen by itself.
const query = new URLSearchParams(location.search), asked = cleanCode(query.get('c') || query.get('screen')); if (asked.length === 6) store.set('mirror', asked === code ? '' : asked);
const MIRROR = cleanCode(store.get('mirror', '')).length === 6; if (MIRROR) code = cleanCode(store.get('mirror'));
{ const u = new URL(location.href); u.searchParams.delete('screen'); u.searchParams.delete('tv'); u.searchParams.set('c', code); history.replaceState(null, '', u.href.replace('tv=&', '')); }
const settings = { saver: true, city: '', ytKey: '', ...store.get('settings', {}) };
const gone = i => i.id !== 'scene:newyear'; // taken out; may still be in an old list
const mine = store.get('mine', []).filter(gone), sites = store.get('sites', []); // sites: websites people added to Apps
let recent = store.get('recent', []).filter(gone);
let queue = [];
let spot = null, spotItems = []; // the phone whose Spotify is in charge, and everybody's playlists
const spots = new Map(); // every phone with its own Spotify: { items, web }
function shareSpots() { const seen = new Set(); spotItems = [spot, ...spots.keys()].flatMap(id => spots.get(id)?.items || []).filter(i => !seen.has(i.id) && seen.add(i.id)).slice(0, 80); }
function useSpot(id) { // hand the music to this person's account
  if (spot === id) return; if (spot) { link.send(spot, { t: 'sync', sound }); link.send(spot, { t: 'spdev', id: null }); } // the one before lets go
  spot = id; shareSpots(); const s = spots.get(id); if (s?.web) speaker?.start(id); else speaker?.close();
}
function ownerOf(item) { // whoever pressed it, if it is theirs; else the person it belongs to
  const here = id => spots.has(id) && people.get(id)?.here, has = id => spots.get(id).items.some(i => i.id === item.id), all = [presser, spot, ...spots.keys()].filter(here);
  return all.find(has) || all[0] || spot;
}
const people = new Map(); // id -> {id, name, color, here}
const remoteURL = () => { const u = new URL('remote.html', location.href); u.search = u.hash = ''; return u.href; };

// ---------- deck and games ----------
let layer = 'home', now = null; // now: what is on the stage
let sleepAt = 0, sleepTimer;
let follower, mirrorNow = ''; // only used by a second screen
const deck = new Deck({
  change: () => { paintDeck(); pushSoon(); },
  ended: () => !MIRROR && next(true),
  reload: it => { if (it.k === 'radio') $('#radio').hidden = false; },
  error: text => { if (MIRROR) return follower.failed(); toast(text, '#ff5d5d'); next(true); },
  tap: on => { $('#tapnote').hidden = !on; $('#tapnote').textContent = deck.kind === 'sp' ? `${device() === 'Computer' ? 'Click play here' : 'Tap play on the iPad'} once` : `${device() === 'Computer' ? 'Click' : 'Tap'} the picture once for sound`; if (on) $('#tune').classList.add('off'); },
});
deck.saver = settings.saver;
// On a computer, a phone's Spotify can sound right here. An iPad refuses to start it by itself, so there the phone's Spotify app plays.
const speaker = MIRROR || device() !== 'Computer' ? null : deck.sdk = new Speaker({
  token: fresh => link.send(spot, { t: 'sptok', fresh: fresh || undefined }), ready: dev => { if (spot) link.send(spot, { t: 'spdev', id: dev }); },
  state: m => { if (deck.own && deck.item) { if (m) deck.report({ ...m, art: webURL(m.art) }); pushSoon(); } },
  ended: () => deck.own && next(true), tap: on => { if (on && !deck.own) return; $('#tapnote').hidden = !on; $('#tapnote').textContent = 'Click once to start the music'; }, problem: text => toast(text, '#ff5d5d'),
});
addEventListener('pointerdown', () => speaker?.touch());
const host = new GameHost($('#cv'), {
  players: () => [...people.values()].filter(p => p.here),
  pad: (id, pad) => link.send(id, { t: 'pad', pad: now?.k === 'scene' && pad?.type === 'wait' ? null : pad }), // a fireplace needs no gamepad: keep the remote
  photos: () => photos,
  exit: () => goHome(),
  filmed: () => screens.size > 0,
});

// ---------- home screen ----------
let rows = [], at = { r: 0, c: 0 }; const memory = {};
function shelf() {
  const seen = recent.map(r => find(r.id) || r).filter(r => r.k !== 'app' && (r.k !== 'sp' || spotItems.length));
  const shelves = SHELVES.slice(1).map(r => (r.id === 'music' && spotItems.length ? { ...r, items: spotItems } : r));
  return [{ ...SHELVES[0], items: withSites(SHELVES[0].items, sites, true) }, ...(mine.length ? [{ id: 'mine', t: 'My list', items: mine.map(m => find(m.id) || m) }] : []), ...(seen.length ? [{ id: 'recent', t: 'Recent', items: seen }] : []), ...shelves];
}
const mark = name => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'mark'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', LOGOS[name]); p.setAttribute('fill', 'currentColor'); s.append(p); return s; };
const SCENE = { outside: 'linear-gradient(#16245c,#80406a 60%,#f0905a)', fire: 'radial-gradient(90% 90% at 50% 110%,#ff8a1f,#8a2a08 45%,#160803)', rain: 'linear-gradient(#0c1c2b,#2e5a75)', clock: 'linear-gradient(120deg,#1b1b22,#3b3b48)', photos: 'linear-gradient(120deg,#3c2540,#7a4a63)' };
function tile(item, r, c) {
  const art = item.art && webURL(item.art), shape = item.round ? '.round' : item.square ? '.square' : art ? '.shot' : '';
  const pic = h('span.pic', { style: item.k === 'scene' ? { '--sc': SCENE[item.g] } : {} });
  if (item.add) pic.append(h('span.word.more', {}, icon('plus', 30), item.t)); else if (item.logo) pic.append(mark(item.logo)); else if (item.k === 'game') pic.append(icon(item.g, 58)); else pic.append(h('span.word', {}, item.t));
  if (art) pic.append(h('img', { src: art, alt: '', loading: 'lazy', decoding: 'async', onerror: e => e.target.remove() }));
  return h('button.tile.k-' + item.k + shape + (dark(item.c) ? '' : '.lit'), { style: { '--c': item.c }, tabIndex: -1, 'aria-label': item.t, onclick: () => { focus(r, c); open(item); } }, pic, (art || item.k === 'game') && h('span.name', {}, item.t));
}
function drawRows() {
  const keep = rows[at.r]?.id;
  rows = shelf();
  $('#rows').replaceChildren(...rows.map((row, r) => h('section.row', {}, h('h3', {}, row.t), h('div.track', {}, row.items.map((it, c) => tile(it, r, c))))));
  const i = rows.findIndex(r => r.id === keep);
  focus(i < 0 ? 0 : i, at.c, true);
}
function focus(r, c, jump) {
  const box = $('#rows');
  r = Math.max(0, Math.min(rows.length - 1, r)); c = Math.max(0, Math.min(rows[r].items.length - 1, c));
  box.querySelector('.row.on')?.classList.remove('on'); box.querySelector('.tile.on')?.classList.remove('on');
  at = { r, c }; memory[rows[r].id] = c;
  const row = box.children[r], track = row.lastChild, el = track.children[c];
  row.classList.add('on'); el.classList.add('on');
  const behavior = jump ? 'instant' : 'smooth';
  box.scrollTo({ top: row.offsetTop - 2, behavior });
  track.scrollTo({ left: el.offsetLeft - track.children[0].offsetLeft - el.offsetWidth * 1.1, behavior });
  hero(); tellScreens();
}
let heroTimer, calmTimer;
const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
// Whatever opens grows out of the tile it was behind; coming home, the room settles back.
function bloom(el) {
  const pic = $('.tile.on .pic'); if (still() || !pic || $('#home').style.visibility === 'hidden') return; const b = document.body.getBoundingClientRect(), k = b.width / document.body.offsetWidth || 1, r = pic.getBoundingClientRect(), W = document.body.offsetWidth, H = document.body.offsetHeight;
  const l = (r.left - b.left) / k, t = (r.top - b.top) / k, w = r.width / k, hh = r.height / k; if (l + w < 0 || l > W || t > H || t + hh < 0) return;
  el.animate([{ clipPath: `inset(${Math.max(0, t)}px ${Math.max(0, W - l - w)}px ${Math.max(0, H - t - hh)}px ${Math.max(0, l)}px round 18px)`, opacity: .4 }, { opacity: 1, offset: .3 }, { clipPath: 'inset(0px 0px 0px 0px round 0px)', opacity: 1 }], { duration: 460, easing: 'cubic-bezier(.3,.9,.25,1)' });
}
const anyone = () => [...people.values()].some(p => p.here);
function hero() {
  clearTimeout(heroTimer);
  const it = rows[at.r]?.items[at.c], face = $('#face');
  if (it) shine(it.c);
  if (!anyone()) {
    $('#htitle').textContent = 'Scan to connect your phone';
    $('#hsub').replaceChildren('Or type the code ', h('b', {}, code));
    if (!face.querySelector('.qr')) face.replaceChildren(qr());
    return;
  }
  if (!it) return;
  if ($('#htitle').textContent !== it.t && still() === false) for (const [id, d] of [['#htitle', 0], ['#hsub', 40]]) $(id).animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 360, delay: d, fill: 'backwards', easing: 'cubic-bezier(.2,.85,.25,1)' });
  $('#htitle').textContent = it.t; $('#hsub').textContent = (it.g === 'outside' && sky ? `${sky.place}, ${sky.temp}° and ${WORDS(sky.code, sky.day).toLowerCase()}` : it.s) || '';
  heroTimer = setTimeout(() => { // wait for the thumb to rest before loading artwork
    if (it.art && webURL(it.art)) face.replaceChildren(h('img' + (it.round ? '.round' : ''), { src: it.art, alt: '', onerror: e => e.target.remove() }));
    else if (it.logo) face.replaceChildren(mark(it.logo));
    else if (it.k === 'game') { const i = icon(it.g, 24); i.setAttribute('class', 'mark'); face.replaceChildren(i); }
    else face.replaceChildren();
  }, 110);
}
let lamp = 0;
function shine(c) { // two layers of light that fade into each other
  const g = $('#glow').children; document.body.classList.remove('calm'); clearTimeout(calmTimer); calmTimer = setTimeout(() => document.body.classList.add('calm'), 20000); // the light rests when nobody is choosing
  if (g[lamp].dataset.c === c) return;
  lamp = 1 - lamp; g[lamp].dataset.c = c; g[lamp].style.setProperty('--c', c); g[lamp].classList.add('on'); g[1 - lamp].classList.remove('on');
}
const qr = () => drawQR(QR, `${remoteURL()}?tv=${code}`);
function drawWho() { $('#who').replaceChildren(...[...people.values()].filter(p => p.here).map(p => h('span.chip', { style: { '--c': p.color } }, p.name)), anyone() ? h('button.addone', { onclick: () => (MIRROR ? 0 : showPair()) }, icon('plus', 18), 'Add a phone ', h('b', {}, code)) : ''); hero(); }

// ---------- opening things ----------
function valid(it) { // items can come from a phone: only accept what we understand
  if (!it || typeof it !== 'object') return null;
  const known = typeof it.id === 'string' && (it.id === ADDSITE.id && ADDSITE || find(it.id) || sites.find(m => m.id === it.id) || mine.find(m => m.id === it.id));
  if (known) return known;
  const s = (v, n = 200) => (typeof v === 'string' ? v.slice(0, n) : undefined);
  const out = { id: s(it.id, 1200), k: s(it.k, 10), t: s(it.t, 120) || 'Untitled', s: s(it.s, 120), c: /^#[0-9a-f]{6}$/i.test(it.c) ? it.c : '#28415e', art: webURL(it.art) || undefined };
  const word = v => (/^[\w.-]{1,200}$/.test(v || '') ? v : undefined);
  if (['hls', 'file', 'radio', 'app'].includes(out.k)) { out.url = webURL(it.url); return out.id && out.url ? out : null; }
  if (out.k === 'sp') { out.square = true; if (/^((track|album|playlist|artist|episode|show)\/\w{10,40}|collection\/tracks)$/.test(it.uri)) out.uri = it.uri; return out.id && out.uri ? out : null; }
  if (['yt', 'ia', 'tw', 'vimeo'].includes(out.k)) { for (const k of ['v', 'list', 'ia', 'ch', 'video', 'h']) if (word(it[k])) out[k] = it[k]; return out.id && (out.v || out.list || out.ia || out.ch || out.video) ? out : null; }
  return null;
}
function open(item, sure) {
  if (!item) return;
  if (MIRROR) return link.send({ t: 'play', item: slim(item) });
  closeOver();
  if (item.k === 'app') return launch(item);
  if (!sure && canPress() && !heardOnce && !pressed()) return pressSelf().then(() => open(item, true));
  stageFor(item);
  if (item.k !== 'game' && item.k !== 'scene') { remember(item); if (item.k === 'sp' && spots.size) useSpot(ownerOf(item)); deck.app = spotOn(); if (item.k === 'sp') speaker?.want(item.uri); if (item.uri === 'collection/tracks' && !deck.app) { toast('Open Couch on the phone with Spotify first', '#ff5d5d'); return goHome(); } deck.load(item); if (item.k === 'radio') $('#radio').hidden = false; osd(6000); }
  push();
}
const slim = i => (find(i.id) ? { id: i.id } : i);
function stageFor(item) {
  now = item; show('stage'); host.stop(); $('#mir').hidden = true;
  $('#stage').dataset.k = item.k;
  if (item.k === 'game' || item.k === 'scene') {
    deck.stop(); $('#tune').classList.add('off'); $('#osd').classList.remove('on');
    if (MIRROR) { $('#mir').hidden = false; $('#mir').play().catch(() => {}); return; }
    $('#cv').hidden = false;
    host.start(item).catch(e => { console.error(e); toast('Could not load that. Check the connection.', '#ff5d5d'); goHome(); });
  } else {
    $('#tune h1').textContent = item.t; $('#tune').style.setProperty('--c', item.c); $('#tune').classList.remove('off');
    if (item.k === 'radio') { $('#radio h1').textContent = item.t; $('#radio p').textContent = item.s || ''; $('#radio').style.setProperty('--c', item.c); }
  }
}
function remember(item) { recent = [item, ...recent.filter(x => x.id !== item.id)].slice(0, 12); store.set('recent', recent); }
function next(ended) {
  if (MIRROR) return;
  if (!ended && deck.skip()) return;
  if (!ended && deck.local && !queue.length) return speaker.next();
  if (!ended && deck.own && !queue.length) return link.send(spot, { t: 'spot', c: 'next' });
  const n = queue.shift();
  if (n) open(n); else goHome();
}
function goHome() {
  if (MIRROR) return link.send({ t: 'key', k: 'home' });
  host.stop(); deck.stop(); now = null; closeOver(); show('home');
  link.all({ t: 'pad', pad: null }); drawRows(); push();
}
function show(l) { const was = layer; if (l === 'stage' && was === 'home') bloom($('#stage')); if (l === 'home' && was === 'stage' && !still()) $('#home').animate([{ opacity: 0, transform: 'scale(1.035)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.85,.25,1)' }); layer = l; $('#home').style.visibility = l === 'home' ? '' : 'hidden'; $('#stage').hidden = l !== 'stage'; veil(); }
let over = null, presser = null; // presser: the phone that pressed a button last
let leaving = 0; // a site is loading: Home or Back still calls it off
function closeOver() { if (leaving) { leaving = 0; launch.turn = null; window.stop(); dispatchEvent(new Event('couch-stay')); } over = null; $('#launch').hidden = $('#pair').hidden = true; veil(); }
// Netflix and friends refuse to run inside another page. With the Couch helper installed in Safari
// (helper/couch.user.js) the TV simply goes there, the phone keeps control, and Home comes back.
// Without it, iPadOS wants a finger to open another app, so we offer one big button.
const anywhere = url => canPress() && newer(document.documentElement.dataset.couchVersion, url.startsWith('https:') ? '1.9.0' : '1.10.0'); // the add-on since 1.9 works on any website
const newer = (a, b) => String(a || 0).localeCompare(b, 'en', { numeric: true }) >= 0;
const helper = () => document.documentElement.dataset.couchHelper;
const full = () => { if (document.documentElement.dataset.couchFull) return dispatchEvent(new Event('couch-full')); const d = document.documentElement; try { (d.requestFullscreen || d.webkitRequestFullscreen)?.call(d)?.catch?.(() => {}); } catch {} };
// The add-on can make the one press Chrome wants before it allows sound, so nobody has to reach for the computer.
const canPress = () => document.documentElement.dataset.couchFull === '2', pressed = () => !!navigator.userActivation?.hasBeenActive;
let heardOnce = false; const soundOn = () => { if (heardOnce) return; heardOnce = true; if (!deck.item) deck.unlock(); host.unlock(); deck.wire(host.ac); };
async function pressSelf() { dispatchEvent(new Event('couch-touch')); for (let i = 0; i < 24 && !pressed(); i++) await new Promise(r => setTimeout(r, 50)); if (pressed()) soundOn(); }
// Once we have left for Netflix a dead connection would strand everyone on an error page, so look before leaving.
const answers = (u, ms) => Promise.race([fetch(u, { mode: 'no-cors', cache: 'no-store', credentials: 'omit' }).then(() => true, () => false), new Promise(r => setTimeout(() => r(false), ms))]);
const reach = url => new Promise(done => { let left = 2; for (const p of [answers(url, 6000), answers(new URL('../sw.js?' + Date.now(), location.href), 5000)]) p.then(ok => { if (ok) done(true); else if (!--left) done(false); }); }); // whichever answers first: a slow site must not hold us up
async function launch(item) {
  if (item.connect) { const p = people.get(presser)?.here ? presser : [...people.values()].find(x => x.here)?.id; if (p) link.send(p, { t: 'connect' }); return toast('Connect Spotify on your phone', '#1db954'); }
  if (item.add) return askSite();
  if (item.go) { goHome(); const r = rows.findIndex(x => x.id === item.go); if (r >= 0) focus(r, 0); return; }
  const el = $('#launch'), url = webURL(item.url); if (!url) return;
  if (layer === 'stage') goHome();
  if (el.hidden) bloom(el); over = 'launch'; el.dataset.t = item.t; el.hidden = false; el.style.setProperty('--c', item.c);
  const turn = launch.turn = {};
  const ready = async () => { push(); const ok = await reach(url); if (launch.turn !== turn || over !== 'launch') return false; if (!ok) { closeOver(); toast(`No internet right now, so ${item.t} can't open`, '#ff5d5d'); push(); } return ok; };
  const mark = !helper() && store.get('mark', '') === code && !item.nomark, hand = !driven(url) && !mark && !anywhere(url), pc = device() === 'Computer'; // hand: a phone can't take over there
  el.dataset.hand = hand ? 1 : '';
  if (!item.anyway && pc && !driven(url) && (!canPress() || addonNews() === 'twice' || !newer(document.documentElement.dataset.couchVersion, '1.10.0'))) { // a website without the right add-on: say so, instead of opening something no phone can touch
    over = 'addon'; el.style.setProperty('--c', '#33333a'); const old = document.documentElement.dataset.couchVersion; push();
    return el.replaceChildren(h('button.x', { 'aria-label': 'Close', onclick: () => { closeOver(); push(); } }, icon('x', 24)), h('h1', {}, old ? 'Update Couch first' : 'Add Couch to Chrome first'), h('p', {}, `${old ? `This computer has add-on ${old}. ` : ''}To control ${item.t} from a phone and see it on the iPad, it needs add-on ${ADDON}. It takes a minute, once.`), h('a.go', { href: 'setup.html' }, 'Show me how'), h('button.alt', { onclick: () => { over = ''; launch({ ...item, anyway: true }); } }, 'Open it without the phone'));
  }
  if (helper() && !hand) {
    el.replaceChildren(h('h1', {}, item.t), h('p', {}, 'Opening. Your phone stays in control.'));
    if (!await ready()) return;
    link.all({ t: '$move' });
    document.documentElement.dataset.couchGo = JSON.stringify({ code, url, name: item.t, c: item.c, home: location.href.split('#')[0], saver: settings.saver, city: settings.city, key: settings.ytKey, brokers: ['localhost'].includes(location.hostname) ? new URLSearchParams(location.search).get('broker')?.split(',') : undefined, people: [...people.values()].map(({ id, name, color }) => ({ id, name, color })) });
    leaving = Date.now(); setTimeout(() => launch.turn === turn && over === 'launch' && dispatchEvent(new Event('couch-go')), 120);
    return;
  }
  // Same window, no setup. With the Couch bookmark the phone can take over there; without it, touch works and Safari's back arrow returns.
  el.replaceChildren(h('h1', {}, item.t), h('p', {}, ...(hand && pc ? [helper() ? 'Opening here. Update the Couch add-on and your phone can control this one too: tap More on your phone. To come back to Couch, swipe right with two fingers, or hold ⌘ and press [.' : 'Opening here. Use the computer for this one. To come back to Couch, swipe right with two fingers, or hold ⌘ and press [.'] : pc ? [mark ? 'When it opens, click Couch in your bookmarks bar. ' : 'Opening here. ', 'To make this automatic, tap More on your phone, then Make it automatic.'] : mark ? ['When it opens, tap ', h('b', {}, 'Couch'), " in Safari's Favorites. Then your phone is in control."] : ["Opening here. To come back to Couch, tap Safari's back arrow."])));
  try { sessionStorage.setItem('couch.on', 1); } catch {}
  const shown = Date.now(); if (!await ready()) return; await new Promise(r => setTimeout(r, Math.max(0, 2000 - (Date.now() - shown)))); if (launch.turn !== turn || over !== 'launch') return;
  link.all({ t: '$move' }); setTimeout(() => { location.href = url; }, 200);
}
// Typed here on a computer's keyboard, or on the phone that picked it.
function askSite() {
  if (performance.now() - heardAt < 1500 && people.get(presser)?.here) link.send(presser, { t: 'addsite' });
  if (layer === 'stage') goHome();
  const el = $('#launch'), url = h('input', { placeholder: 'example.com', 'aria-label': 'Address', autocomplete: 'off', autocapitalize: 'off' }), name = h('input', { placeholder: 'Name, if you like', 'aria-label': 'Name', autocomplete: 'off', maxLength: 30 }), bad = h('p.bad', { role: 'alert' }), close = () => { closeOver(); push(); };
  over = 'site'; el.dataset.hand = ''; el.hidden = false; el.style.setProperty('--c', ADDSITE.c);
  el.replaceChildren(h('button.x', { 'aria-label': 'Close', onclick: close }, icon('x', 24)), h('h1', {}, 'Add a website'), h('p', {}, 'Type the address here or on your phone.'), h('form', { onsubmit: e => { e.preventDefault(); const w = website(url.value, name.value); if (!w) return void (bad.textContent = 'That is not a website address. Try something like example.com'); putSite({ url: w.url, name: w.t }, t => toast(t[0].toUpperCase() + t.slice(1))); close(); } }, url, name, h('button.go', {}, 'Add to Apps')), bad);
  url.focus({ preventScroll: true }); push();
}
function putSite(m, say) {
  const i = sites.findIndex(x => x.id === m.was); let it = null;
  if (m.gone) { if (i >= 0) say(`removed ${sites.splice(i, 1)[0].t}`); }
  else {
    it = website(m.url, m.name); if (!it) return;
    if (i >= 0) sites[i] = it; else if (sites.length < 40 || sites.some(x => x.id === it.id)) sites.push(it); else return toast('That is the most websites Apps can hold', '#ff5d5d');
    const n = sites.indexOf(it); for (let j = sites.length; j--;) if (j !== n && sites[j].id === it.id) sites.splice(j, 1); // the same address twice: keep the newest
    say(i >= 0 ? `changed ${it.t}` : `added ${it.t} to Apps`);
  }
  store.set('sites', sites); if (over === 'site') closeOver(); if (layer === 'home') { drawRows(); if (it && i < 0) focus(0, rows[0].items.indexOf(it), true); } tellScreens(); sendMine(); push();
}
function showPair() {
  over = 'pair';
  if (!MIRROR) setTimeout(tellScreens);
  $('#pair').replaceChildren(qr(), h('div', {}, h('h1', {}, 'Add another phone'), h('p', {}, 'Scan with the camera, or open ', h('b', {}, remoteURL().replace(/^https?:\/\//, '')), ' and type'), h('p.code', {}, code), h('p', {}, 'Scan it with an iPad to make that a second screen. On a computer, open the link in the address bar here.')));
  $('#pair').hidden = false; push();
}
$('#pair').onclick = () => { if (MIRROR) return link.send({ t: 'key', k: 'back' }); closeOver(); push(); };

// ---------- playing: picture on top ----------
let osdTimer;
function osd(ms = 3500) { if (!now || host.on) return; $('#osd').classList.add('on'); clearTimeout(osdTimer); osdTimer = setTimeout(() => $('#osd').classList.remove('on'), ms); paintDeck(); }
function paintDeck() {
  if (!now || !deck.item) return;
  if (deck.started) $('#tune').classList.add('off');
  $('#osd h2').textContent = deck.title;
  const { pos, dur } = deck;
  $('#bar').style.visibility = dur ? '' : 'hidden';
  $('#bar i').style.transform = `scaleX(${dur ? pos / dur : 0})`;
  $('#pos').textContent = dur ? clock(pos) : deck.playing ? 'Live' : 'Paused'; $('#dur').textContent = dur ? clock(dur) : '';
  $('#radio').style.setProperty('--spin', deck.playing ? 'running' : 'paused');
}
setInterval(() => { deck.heard(); if ($('#osd').classList.contains('on')) paintDeck(); }, 500);

function toast(text, color = '#9a9aa3', key) {
  if (!MIRROR) toScreens({ t: 'toast', text, color, key });
  const box = $('#toasts'), el = h('div.toast', { style: { '--c': color }, 'data-key': key }, text);
  if (key) { const old = box.querySelector(`[data-key=${key}]`); if (old) { el.style.animation = 'none'; old.remove(); } } box.append(el); while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => el.remove(), 3600);
}
function float(e) {
  if (!MIRROR) toScreens({ t: 'react', e });
  const box = $('#floaters'); if (box.children.length > 40) return;
  const el = h('span', { style: { left: 8 + Math.random() * 80 + '%', '--x': (Math.random() - .5) * 160 + 'px', '--a': (Math.random() - .5) * 60 + 'deg' }, onanimationend: () => el.remove() }, e);
  box.append(el);
}

// ---------- telling the remotes what is going on ----------
function state() {
  const d = deck.item && now;
  return {
    t: 'state', ver: VERSION, layer: over || layer, sleep: sleepAt, saver: settings.saver, city: settings.city, key: settings.ytKey,
    now: now && { id: now.id, k: now.k, t: d ? deck.title : now.t, s: now.s, c: now.c, playing: d ? deck.playing : true, pos: d ? deck.pos : 0, dur: d ? deck.dur : 0 },
    sound, spot, own: deck.own && !!deck.item && !deck.local || undefined, tvName: device(), screens: [...screens.values()].map(({ id, name }) => ({ id, name })), addon: addonNews() || undefined, helper: !!helper() || store.get('mark', '') === code, mark: !helper() && store.get('mark', '') === code || undefined, item: over === 'launch' ? $('#launch h1')?.textContent : undefined, hand: over === 'launch' && !!$('#launch').dataset.hand || undefined,
    canFull: canPress() || undefined, muted: deck.muted, vol: deck.vol, volNote: deck.volNote || undefined, tap: deck.tapping || undefined,
    queue: queue.map(q => ({ id: q.id, t: q.t, c: q.c })), people: [...people.values()].filter(p => p.here).map(({ id, name, color }) => ({ id, name, color })),
  };
}
let pushTimer;
const push = () => { if (MIRROR) return; clearTimeout(pushTimer); pushTimer = null; link.all(state()); tellScreens(); tellPlayers(); };
const pushSoon = () => { pushTimer ||= setTimeout(push, 250); };
setInterval(() => { if (deck.item && deck.playing && anyone()) push(); }, 10000);

// ---------- other screens, and sound on another device ----------
// sound is 'tv', or the id of the phone or screen whose speaker is in charge.
const screens = new Map(); let sound = 'tv', flowing = false, lastPos = 0, stuck = 0, sentLists = '';
const toScreens = m => { for (const id of screens.keys()) link.send(id, m); };
const players = () => [...new Set([...screens.keys(), ...(sound === 'tv' ? [] : [sound]), ...(spotOn() ? [spot] : [])])];
const spotOn = () => !!(spot && people.get(spot)?.here);
function tellScreens() {
  if (MIRROR || !screens.size) return;
  const lists = JSON.stringify([mine, recent, spotItems, sites]); if (lists !== sentLists) { sentLists = lists; toScreens({ t: 'lists', mine, recent, spot: spotItems, sites }); }
  toScreens({ t: 'scr', ver: VERSION, w: innerWidth, h: innerHeight, layer, over, row: rows[at.r]?.id, c: at.c, now, item: over === 'launch' ? $('#launch').dataset.t : undefined, sky, saver: settings.saver, sound: soundName(), people: [...people.values()].filter(p => p.here).map(({ id, name, color }) => ({ id, name, color })) });
}
// Scrolled by hand here: the other screens scroll along.
let handAt = -1e9, rollTimer; for (const e of ['wheel', 'touchmove']) addEventListener(e, () => (handAt = performance.now()), { passive: true });
$('#rows').addEventListener('scroll', e => {
  if (MIRROR || !screens.size || rollTimer || performance.now() - handAt > 900) return; const el = e.target;
  rollTimer = setTimeout(() => { rollTimer = 0; toScreens(el.id === 'rows' ? { t: 'roll', y: el.scrollTop } : { t: 'roll', r: [...$('#rows').children].indexOf(el.parentElement), x: el.scrollLeft }); }, 50);
}, true);
if (!MIRROR) addEventListener('resize', () => setTimeout(tellScreens, 120));
const syncMsg = () => (!deck.item ? { t: 'sync', sound } : { t: 'sync', sound, item: now, v: now?.k === 'yt' ? deck.videoId : undefined, playing: deck.away ? deck.playing : flowing && deck.playing, pos: deck.pos, dur: deck.dur, date: deck.date, at: Date.now(), jumps: deck.jumps, jumpTo: deck.jumpTo, app: deck.own ? spot : undefined, local: deck.local || undefined, track: deck.track || undefined, muted: deck.muted });
const tellPlayers = () => { if (MIRROR) return; const to = players(); if (!to.length) return; const m = syncMsg(); for (const id of to) link.send(id, m); };
setInterval(() => { // an advert or a stall here should hold the others too
  if (MIRROR || !deck.item) return; const p = deck.pos, moved = Math.abs(p - lastPos) > .02; lastPos = p; stuck = moved ? 0 : stuck + 1;
  const f = deck.started && (stuck < 3 || deck.kind === 'tw'); if (f !== flowing) { flowing = f; tellPlayers(); }
}, 300);
setInterval(tellPlayers, 1500);
function setSound(to) {
  sound = to === 'tv' || people.has(to) || screens.has(to) ? to : 'tv';
  const away = sound !== 'tv'; host.away = away ? m => link.send(sound, m) : null; deck.hush(away);
  try { sessionStorage.setItem('couch.sound', sound); } catch {}
  $('#ears').textContent = soundName(); push();
}
const soundName = () => (sound === 'tv' ? '' : screens.has(sound) ? `Sound on ${screens.get(sound).name}` : people.has(sound) ? `Sound on ${people.get(sound).name}'s phone` : '');
const sendMine = id => { const m = { t: 'mine', items: mine, sites }; id ? link.send(id, m) : link.all(m); };

// ---------- listening to the remotes ----------
// This page is the second screen: it takes orders from the main one and plays the same thing, in step.
// It lays everything out at the main screen's size and then scales that to fit, so each tile sits in the same spot on both.
let size = null;
function fit(w, h) {
  size = w > 200 && h > 200 && w < 9000 && h < 9000 ? { w, h } : null; const r = document.documentElement, b = document.body.style, put = (k, v) => r.style.setProperty(k, v);
  r.classList.toggle('fit', !!size); if (!size) { for (const k of ['--w', '--h', '--by', '--bx', '--t', '--r', '--b', '--l']) r.style.removeProperty(k); b.cssText = ''; return; }
  const k = Math.min(innerWidth / w, innerHeight / h), x = (innerWidth - w * k) / 2, y = (innerHeight - h * k) / 2;
  put('--w', w / 100 + 'px'); put('--h', h / 100 + 'px'); put('--bx', x / k + 'px'); put('--by', y / k + 'px'); for (const s of ['--t', '--r', '--b', '--l']) put(s, '0px');
  Object.assign(b, { width: w + 'px', height: h + 'px', left: x + 'px', top: y + 'px', transform: `scale(${k})` });
}
function fitTo(w, h) { if (size && size.w === w && size.h === h) return; fit(w, h); if (rows.length) focus(at.r, at.c, true); }
if (MIRROR) addEventListener('resize', () => { if (size) { fit(size.w, size.h); focus(at.r, at.c, true); } });
function mirrorLink() {
  const id = store.get('screenId') || rid(10); store.set('screenId', id);
  const l = new RemoteLink(code, id, { name: device(), screen: true, ver: VERSION }, {
    state: s => mirrorNote(s), rtt: () => {},
    film: s => { const v = $('#mir'); v.srcObject = s; v.play().catch(() => {}); },
    message(m) {
      if (m.t === 'sync') { deck.hush(m.sound !== id); follower.set(m); follower.mirror(m); }
      else if (m.t === 'cast') castIn(m);
      else if (m.t === 'shot') stillIn(m);
      else if (m.t === 'scr') { beside = ''; extNow = null; castOff(); mirrorScreen(m); }
      else if (m.t === 'state' && m.layer === 'ext') { if (size) fit(); extNow = m.now; alongside(m); } // its own buttons, at full size
      else if (m.t === 'lists') { mine.splice(0, mine.length, ...m.mine); sites.splice(0, sites.length, ...(m.sites || [])); recent = m.recent; spotItems = m.spot || []; drawRows(); }
      else if (m.t === 'roll') (m.y != null ? $('#rows') : $('#rows').children[m.r]?.lastChild)?.scrollTo({ [m.y != null ? 'top' : 'left']: m.y ?? m.x, behavior: 'instant' });
      else if (m.t === 'toast') toast(m.text, m.color, m.key);
      else if (m.t === 'react') float(m.e);
      else if (m.t === 'beep') host.beep(...m.a);
      else if (m.t === 'noise') host.hiss(m);
    },
  });
  l.all = () => {}; deck.silent = true;
  follower = new Follower(deck, () => Date.now() + (l.offset || 0), { load: () => { if (now?.k === 'radio') setTimeout(() => ($('#radio').hidden = false)); osd(6000); } });
  setInterval(() => { if (deck.item && !deck.silent && deck.started && ['sp', 'radio'].includes(deck.kind)) l.send({ t: 'spk', playing: deck.playing, pos: deck.pos, dur: deck.dur }); }, 1500);
  return l;
}
// A website on the main screen: the add-on there sends us the video that plays on it, live.
let cast = null;
function castIn(m) {
  const v = $('#cast');
  if (m.off) return castOff();
  if (m.k) { if (m.k !== kind) hideCtl(); kind = m.k; }
  if (m.d) {
    cast?.pc.close(); const pc = new RTCPeerConnection({ iceServers: ICE }), c = cast = { pc, n: m.n, ice: [], ok: false };
    pc.onicecandidate = e => e.candidate && link.send({ t: 'cast', n: c.n, c: e.candidate.toJSON() });
    pc.ontrack = e => { try { e.receiver.jitterBufferTarget = 0; } catch {} v.srcObject = new MediaStream([e.track]); v.onplaying = () => { if (cast === c) { v.hidden = false; $('#still').hidden = true; } }; v.play().catch(() => {}); };
    pc.onconnectionstatechange = () => { if (cast === c && /failed|closed/.test(pc.connectionState)) { cast = null; v.hidden = !v.srcObject; } };
    pc.setRemoteDescription(m.d).then(() => { c.ok = true; c.ice.splice(0).forEach(x => pc.addIceCandidate(x).catch(() => {})); return pc.createAnswer(); }).then(d => pc.setLocalDescription(d)).then(() => link.send({ t: 'cast', n: c.n, d: { type: 'answer', sdp: pc.localDescription.sdp } })).catch(() => {});
  } else if (m.c && cast && m.n === cast.n) cast.ok ? cast.pc.addIceCandidate(m.c).catch(() => {}) : cast.ice.push(m.c);
}
// A tap on the picture brings up buttons, on this screen and on a second one.
let ctlTimer, extNow = null, kind = '';
const order = m => (MIRROR ? link.send(m) : m.t === 'key' ? key(m.k, { id: 'tv', name: 'TV' }) : command(m));
function showCtl() {
  const film = MIRROR && extNow && kind === 'film'; if (!film && (layer !== 'stage' || !deck.item || now?.k === 'game' || now?.k === 'scene')) return hideCtl();
  const on = film ? extNow.playing : deck.playing, b = (i, label, m) => h('button', { 'aria-label': label, onclick: e => { e.stopPropagation(); order(m); if (m.c === 'toggle') { e.currentTarget.replaceChildren(icon(on ? 'play' : 'pause', 34)); } setTimeout(() => $('#ctl').classList.contains('on') && m.c && showCtl(), 700); if (m.k) hideCtl(); } }, /^[-+]/.test(i) ? i : icon(i, i === 'home' ? 26 : 34));
  $('#ctl').replaceChildren(b('home', 'Home', { t: 'key', k: 'home' }), b('-10', 'Back 10 seconds', { t: 'cmd', c: 'rel', v: -10 }), b(on ? 'pause' : 'play', 'Play or pause', { t: 'cmd', c: 'toggle' }), b('+30', 'Forward 30 seconds', { t: 'cmd', c: 'rel', v: 30 }));
  $('#ctl').classList.add('on'); clearTimeout(ctlTimer); ctlTimer = setTimeout(hideCtl, 4000);
}
function hideCtl() { clearTimeout(ctlTimer); $('#ctl').classList.remove('on'); }
// A website's page on a second screen can be touched: tap to press there, slide to scroll.
if (MIRROR) for (const el of [$('#cast'), $('#still')]) {
  let from = null, last = 0, sum = 0, flew = 0;
  const spot = e => { const w = el.videoWidth || el.naturalWidth || 16, hh = el.videoHeight || el.naturalHeight || 10, r = el.getBoundingClientRect(), k = Math.min(r.width / w, r.height / hh); return { fx: (e.clientX - r.left - (r.width - w * k) / 2) / (w * k), fy: (e.clientY - r.top - (r.height - hh * k) / 2) / (hh * k), px: hh * k }; };
  el.onpointerdown = e => { from = { x: e.clientX, y: e.clientY, at: performance.now() }; last = e.clientY; sum = 0; flew = 0; try { el.setPointerCapture(e.pointerId); } catch {} };
  const scroll = e => { const s = spot(e); if (sum) link.send({ t: 'mouse', fx: s.fx, fy: s.fy, s: Math.round(sum / s.px * (size?.h || innerHeight)) }); sum = 0; flew = performance.now(); };
  el.onpointermove = e => { if (!from || kind === 'film') return; if (!from.slid && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 9) return; from.slid = true; sum += e.clientY - last; last = e.clientY; if (performance.now() - flew > 45) scroll(e); };
  el.onpointerup = e => { if (!from) return; const f = from; from = null; if (f.slid) return scroll(e); if (performance.now() - f.at > 700) return; if (kind === 'film') return $('#ctl').classList.contains('on') ? hideCtl() : showCtl(); const s = spot(e); if (s.fx < 0 || s.fy < 0 || s.fx > 1 || s.fy > 1) return; link.send({ t: 'mouse', fx: s.fx, fy: s.fy, tap: 1 }); const d = h('i.touch', { style: { left: e.clientX + 'px', top: e.clientY + 'px' }, onanimationend: () => d.remove() }); document.body.append(d); };
  el.onpointercancel = () => (from = null);
}
function stillIn(m) { if (m.k) kind = m.k; if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(m.d)) return; $('#still').src = m.d; $('#still').hidden = false; if (cast?.pc.connectionState !== 'connected') $('#cast').hidden = true; }
function castOff() { hideCtl(); kind = ''; $('#offer').hidden = true; cast?.pc.close(); cast = null; $('#still').hidden = true; $('#cast').hidden = true; $('#cast').srcObject = null; }
// Netflix can't be mirrored, but this screen can play its own copy, signed in like any other, and the Couch bookmark keeps it level with the main one.
let beside = '';
function alongside(m) {
  if (m.any) {
    const el = $('#launch'), k = 'w' + m.ext + m.cast; if (beside === k) return; beside = k; over = 'launch'; el.hidden = false; $('#mirror').hidden = true; el.style.setProperty('--c', /^#[0-9a-f]{6}$/i.test(m.now?.c) ? m.now.c : '#33333a');
    return el.replaceChildren(h('h1', {}, String(m.ext).slice(0, 40)), h('p', {}, m.cast === 'locked' ? 'This video is copy-protected, so it only plays on the main screen.' : m.cast === 'refused' ? "This website doesn't let its video be shared, so it only plays on the main screen." : 'This shows here in a moment.'));
  }
  if (m.ext === 'Prime Video') { // its website doesn't play on an iPad, its app does: one tap looks up the same title there
    const t = m.now?.dur > 0 ? String(m.now.t || '').split(',')[0].trim().slice(0, 80) : '', k = 'p' + t, el = $('#launch'); if (beside === k) return; beside = k; over = 'launch'; el.hidden = false; $('#mirror').hidden = true; el.style.setProperty('--c', '#1a98ff');
    return el.replaceChildren(h('h1', {}, t || 'Prime Video'), h('p', {}, device() === 'Computer' ? "Prime Video can't be mirrored to this computer." : t ? "Prime Video can't be mirrored, but you can play the same thing in the Prime Video app here. Press play on both together." : 'Pick something on the main screen, then you can open it here too.'), t && device() !== 'Computer' && h('a.go', { href: 'https://www.primevideo.com/search?phrase=' + encodeURIComponent(t) }, 'Find it in the Prime Video app'));
  }
  if (m.ext !== 'Netflix' || !m.watch) return;
  const u = /^https:\/\/www\.netflix\.com\/watch\/\d+$/.test(m.watch.u) ? m.watch.u : '', ready = store.get('fmark', '') === code; if (beside === 'x' + u) return; beside = 'x' + u;
  const pad = device() !== 'Computer', el = $('#launch'); over = 'launch'; el.hidden = false; $('#mirror').hidden = true; el.style.setProperty('--c', '#d40914');
  const went = () => { try { return sessionStorage.getItem('couch.went') === u; } catch {} }, go = () => { try { sessionStorage.setItem('couch.went', u); } catch {} const w = m.watch, t = Math.max(0, Math.round(w.pos + (w.playing ? (Date.now() + (link.offset || 0) - w.at) / 1000 : 0) + 3)); location.href = `${u}?no_ul=1${t > 5 ? '&t=' + t : ''}#no_ul`; }; // no_ul is Netflix's own way to say: stay in Safari, don't open the app
  if (!pad) return el.replaceChildren(h('h1', {}, 'Netflix'), h('p', {}, "Netflix can't be mirrored to this computer. An iPad can play along."));
  $('#offer').hidden = ready;
  if (!ready) return el.replaceChildren(h('h1', {}, 'Netflix'), h('p', {}, 'This iPad can play the same show along with the main screen. It needs setting up once.'), h('a.go', { href: 'setup.html' }, 'Set up this iPad'));
  if (!u) return el.replaceChildren(h('h1', {}, 'Netflix'), h('p', {}, 'Pick something on the main screen. It opens here too.'));
  const tip = h('p', {}, 'When it opens, tap ', h('b', {}, 'Couch'), " in Safari's Favorites.");
  if (went()) return el.replaceChildren(h('h1', {}, 'Netflix'), tip, h('button.go', { onclick: go }, 'Watch it here too')); // came back on purpose: don't push
  el.replaceChildren(h('h1', {}, 'Opening here too'), tip); setTimeout(() => beside === 'x' + u && go(), 2500);
}
function mirrorScreen(m) {
  if (m.ver > VERSION) catchUp();
  fitTo(m.w, m.h);
  $('#mirror').hidden = true; adopt(m.sky); if (m.sky) $('#weather').textContent = [m.sky.place, `${m.sky.temp}° ${WORDS(m.sky.code, m.sky.day).toLowerCase()}`].filter(Boolean).join(', ');
  deck.saver = m.saver; $('#ears').textContent = m.sound;
  const crowd = JSON.stringify(m.people); if (crowd !== drawWho.last) { drawWho.last = crowd; people.clear(); for (const p of m.people) people.set(p.id, { ...p, here: true }); drawWho(); }
  if (m.over === 'pair') { if (over !== 'pair') showPair(); }
  else if (m.over === 'launch') {
    const el = $('#launch'); if (el.hidden) bloom(el); over = 'launch'; const it = find('app:' + m.item) || {}; el.hidden = false; el.style.setProperty('--c', it.c || '#33333a');
    el.replaceChildren(h('h1', {}, m.item || 'Another app'), h('p', {}, it.id ? 'This one can only show on the main screen. Copy protection stops it from being mirrored.' : 'Websites only show on the main screen.'));
  } else if (over) closeOver();
  const id = m.layer === 'stage' ? m.now?.id : '';
  if (id) { if (id !== mirrorNow) { mirrorNow = id; stageFor(m.now); } }
  else { if (mirrorNow || layer !== 'home') { mirrorNow = ''; now = null; follower.set({}); $('#mir').hidden = true; show('home'); }
    const r = rows.findIndex(x => x.id === m.row); if (r >= 0 && (r !== at.r || m.c !== at.c)) focus(r, m.c); }
}
let noteTimer;
function mirrorNote(s) {
  clearTimeout(noteTimer);
  if (s === 'relay' || s === 'direct') { $('#mirror').hidden = true; return; }
  noteTimer = setTimeout(() => {
    $('#mirror').replaceChildren(h('h1', {}, 'Looking for the main screen'), h('p', {}, `Open Couch there. Its code should be ${code}.`), h('button', { onclick: () => { store.set('mirror', ''); location.href = location.pathname; } }, 'Use this as the main screen'));
    $('#mirror').hidden = false;
  }, s === 'connecting' ? 0 : 6000);
}
function startMirror() {
  $('#power').remove(); $('#second').remove(); awake(); mirrorNote('connecting');
  addEventListener('pointerdown', () => { if (!deck.item) deck.unlock(); host.unlock(); awake(); const d = document.documentElement; try { (d.requestFullscreen || d.webkitRequestFullscreen)?.call(d)?.catch?.(() => {}); } catch {} }, { once: true });
}

let photos = []; const incoming = new Map(), shownPhotos = new Set();
const film = () => { const cv = $('#cv'); try { return (film.s ||= cv.captureStream?.(30)); } catch { return null; } };
const link = MIRROR ? mirrorLink() : new TvLink(code, {
  film,
  late: () => leaving ? (closeOver(), push(), true) : false,
  hello(p, m) {
    if (m.ver > VERSION && layer === 'home' && !over) catchUp();
    if (m.screen) {
      const isNew = !screens.has(p.id); screens.set(p.id, { id: p.id, name: String(m.name || 'Screen').slice(0, 14) });
      if (isNew) toast(`${m.name || 'Screen'} is mirroring`, '#4da3ff'); if (over === 'pair') closeOver();
      sentLists = ''; return push();
    }
    let who = people.get(p.id);
    const name = String(m.name || 'Phone').slice(0, 14), back = !!who;
    if (!who) { const used = new Set([...people.values()].map(x => x.color)); people.set(p.id, who = { id: p.id, color: PLAYER_COLORS.find(c => !used.has(c)) || PLAYER_COLORS[people.size % 8] }); }
    const wasHere = who.here; who.name = name; who.here = true;
    if (!wasHere) { if (canPress() && $('#power') && !$('#scode')?.value) powerOn(true); drawWho(); if (!back) toast(`${name} joined`, who.color); host.join(who); if (over === 'pair') closeOver(); }
    link.send(p.id, { t: 'you', color: who.color, name });
    if (p.id === sound) $('#ears').textContent = soundName();
    link.send(p.id, state()); sendMine(p.id); host.resend(p.id); pushSoon();
  },
  leave(p) { if (screens.delete(p.id)) return pushSoon(); const who = people.get(p.id); if (who) { who.here = false; drawWho(); host.left(who); pushSoon(); } },
  message(p, m) { const who = people.get(p.id) || (screens.has(p.id) && ['key', 'play', 'spk', 'cmd'].includes(m.t) && { ...screens.get(p.id), color: '#4da3ff' }); if (who) try { hear(who, m); } catch (e) { console.error(e); } },
});
let heardAt = -1e9;
function hear(who, m) {
  const say = text => toast(`${who.name} ${text}`, who.color);
  wakeUp(); if (people.has(who.id)) { presser = who.id; heardAt = performance.now(); }
  switch (m.t) {
    case 'spot': {
      if (!m.on) { if (!spots.delete(who.id)) return; if (spot === who.id) { if (deck.own) goHome(); useSpot([...spots.keys()].find(id => people.get(id)?.here) || null); } }
      else {
        const was = spots.get(who.id) || { items: [], web: false }; if (!spots.has(who.id)) say('connected Spotify');
        spots.set(who.id, { items: Array.isArray(m.items) ? m.items.slice(0, 41).map(valid).filter(i => i?.k === 'sp') : was.items, web: !!m.web || was.web });
        // A second person connecting, or waking their phone, must not take the music from the first. They get it by playing something.
        if (spot !== who.id && !(people.get(spot)?.here || deck.own && deck.item)) useSpot(who.id); else if (spot === who.id && m.web) speaker?.start(who.id);
      }
      shareSpots();
      if (layer === 'home') drawRows(); return push();
    }
    case 'sptok': if (who.id === spot && typeof m.a === 'string') speaker?.give(m.a); return;
    case 'spk': if (who.id !== (deck.own ? spot : sound)) return; if (deck.own && m.t2 !== now?.id) return;
      for (const k of ['s', 'art']) if (typeof m[k] !== 'string') delete m[k]; m.t = typeof m.title === 'string' ? m.title.slice(0, 160) : ''; m.s = (m.s || '').slice(0, 160); m.art = webURL(m.art); delete m.now; if (m.over) { toast(m.over === true ? 'Finished' : m.over, '#ff5d5d'); return next(true); } return deck.local ? undefined : deck.report(m);
    case 'key': return key(m.k, who);
    case 'g': return host.input(who, m);
    case 'ear': if (who.id === sound && ['yt', 'tw', 'vimeo', 'file', 'hls', 'ia'].includes(deck.kind)) deck.hush(!m.deaf); return; // that phone can't play yet: keep the sound here until it can
    case 'react': return float(String(m.e).slice(0, 8));
    case 'play': { const it = valid(m.item); if (it) { if ((layer === 'stage' || it.k !== 'app') && it.k !== 'game') say(`put on ${it.t}`); open(it); } return; }
    case 'queue': { const it = valid(m.item); if (!it || ['app', 'game', 'scene'].includes(it.k)) return; if (!now) return open(it); if (queue.length < 50) queue.push(it); say(`added ${it.t}`); return push(); }
    case 'unqueue': queue = queue.filter((q, i) => !(i === m.i && q.id === m.id)); return push();
    case 'save': { const it = valid(m.item); if (!it) return; const i = mine.findIndex(x => x.id === it.id); i < 0 ? mine.unshift(it) : mine.splice(i, 1); mine.length = Math.min(mine.length, 200); store.set('mine', mine); say(i < 0 ? `saved ${it.t}` : `removed ${it.t}`); if (layer === 'home') drawRows(); return sendMine(); }
    case 'site': return putSite(m, say);
    case 'm3u': return addList(webURL(m.url), say);
    case 'cmd': return command(m, say);
    case 'set': return set(m.k, m.v, say);
    case 'photo': return photo(m, say, who);
  }
}
function command({ c, v, to: m2 }, say) {
  if (c === 'toggle') { deck.toggle(); osd(); }
  else if (c === 'rel') { deck.seek(deck.pos + (+v || 0)); osd(); }
  else if (c === 'seek') { deck.seek(+v || 0); osd(); }
  else if (c === 'mute' && deck.own && !deck.local) { deck.toggle(); osd(); }
  else if (c === 'mute') { deck.mute(deck.tapping ? false : !deck.muted); toast(deck.muted ? 'Muted' : 'Sound on'); }
  else if (c === 'vol' && deck.own && !deck.local) deck.volume(deck.vol);
  else if (c === 'vol') { deck.volume(m2 != null ? +m2 || 0 : deck.vol + (+v || 0)); host.level(deck.vol); toast(`Volume ${deck.vol}%`, '#f4f4f5', 'vol'); push(); }
  else if (c === 'next') next(false);
  else if (c === 'stop') goHome();
  else if (c === 'window') dispatchEvent(new Event('couch-window'));
  else if (c === 'pair') showPair();
  else if (c === 'setup') { goHome(); location.href = 'setup.html'; }
  else if (c === 'sleep') {
    clearTimeout(sleepTimer); v = Math.max(0, Math.min(600, +v || 0)); sleepAt = v ? Date.now() + v * 60000 : 0;
    if (v) sleepTimer = setTimeout(() => { sleepAt = 0; queue = []; open(find('scene:clock')); document.body.classList.add('asleep'); push(); }, v * 60000);
    say(v ? `set the TV to sleep in ${v} minutes` : 'turned off the sleep timer'); push();
  }
}
const wakeUp = () => document.body.classList.remove('asleep');
function set(k, v, say) {
  if (k === 'sound') { setSound(String(v)); return toast(soundName() || `Sound on the ${device()}`, '#f4f4f5'); }
  if (k === 'saver') { settings.saver = deck.saver = !!v; if (deck.item) deck.fitYT(); say(v ? 'turned data saver on' : 'turned data saver off'); }
  else if (k === 'city') { settings.city = String(v).slice(0, 60); skyFor(); }
  else if (k === 'ytKey') { settings.ytKey = String(v).trim().slice(0, 80); }
  else return;
  store.set('settings', settings); push();
}
async function addList(url, say) {
  if (!url) return;
  try {
    const items = parseM3U(await (await fetch(url)).text());
    if (!items.length) return toast('No channels found in that list', '#ff5d5d');
    const have = new Set(mine.map(m => m.id)); mine.push(...items.filter(i => !have.has(i.id))); mine.length = Math.min(mine.length, 200);
    store.set('mine', mine); say(`added ${items.length} channels`); if (layer === 'home') drawRows(); sendMine();
  } catch { toast('That list could not be opened', '#ff5d5d'); }
}
function photo(m, say, who) {
  const thanks = () => link.send(who.id, { t: 'photook', id: m.id }), key = who.id + ' ' + m.id; if (shownPhotos.has(key)) return thanks();
  const n = m.n | 0; if (n < 1 || n > 60 || typeof m.d !== 'string' || m.d.length > 20000) return;
  if (!(m.i >= 0 && m.i < n)) return;
  let p = incoming.get(who.id); if (p?.id !== m.id) incoming.set(who.id, p = { id: m.id, parts: [], got: 0 }); // one at a time from each phone
  if (p.parts[m.i] == null) p.got++; p.parts[m.i] = m.d;
  if (p.got < n) return;
  incoming.delete(who.id);
  const data = p.parts.join(''); if (!/^[A-Za-z0-9+/=]+$/.test(data)) return;
  const img = new Image(); img.src = 'data:image/jpeg;base64,' + data;
  img.decode().then(() => { shownPhotos.add(key); thanks(); photos = [img, ...photos].slice(0, 24); say('sent a photo'); if (now?.id === 'scene:photos') host.poke(); else open(find('scene:photos')); }).catch(() => {});
}

// ---------- the arrow pad ----------
function key(k, who) {
  if (MIRROR) return link.send({ t: 'key', k });
  if (k === 'home') return goHome();
  if (over) { if (k === 'back' || k === 'ok' && over !== 'site') { closeOver(); push(); } return; }
  if (layer === 'home') {
    const { r, c } = at;
    if (k === 'left' || k === 'right') focus(r, c + (k === 'left' ? -1 : 1));
    else if (k === 'up' && r > 0) focus(r - 1, memory[rows[r - 1].id] || 0);
    else if (k === 'down' && r < rows.length - 1) focus(r + 1, memory[rows[r + 1].id] || 0);
    else if (k === 'ok') open(rows[r].items[c]);
    return;
  }
  if (k === 'back') return goHome();
  if (host.on) return host.key(k, who);
  if (k === 'ok') command({ c: 'toggle' });
  else if (k === 'left') command({ c: 'rel', v: -10 });
  else if (k === 'right') command({ c: 'rel', v: 10 });
  else if (k === 'up' || k === 'down') command({ c: 'vol', v: k === 'up' ? 5 : -5 });
}
const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'ok', ' ': 'ok', Escape: 'back', Backspace: 'back' };
addEventListener('keydown', e => { const k = KEYS[e.key]; if (e.target.tagName === 'INPUT' && e.key !== 'Escape' || e.key === 'Enter' && e.target.closest?.('form')) return; if (!k || $('#power')) return; e.preventDefault(); wakeUp(); key(k, { id: 'tv', name: 'TV' }); });
const showVer = () => { const a = document.documentElement.dataset.couchVersion; $('#ver').textContent = `v${VERSION}${a ? `, add-on ${a}${addonNews() ? ' (old)' : ''}` : ''}`; }; showVer(); addEventListener('couch-here', showVer); setTimeout(showVer, 1500);
$('#leave').append(icon('home', 24)); $('#leave').onclick = goHome;
$('#stage').addEventListener('click', e => { if (e.target.id !== 'leave') { wakeUp(); osd(); showCtl(); if (deck.tapping && deck.el) { deck.tapping = false; $('#tapnote').hidden = true; deck.play(); } } });

// ---------- clock, weather, screen staying on ----------
const tick = () => { $('#time').textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
tick(); setInterval(tick, 5000);
// The real weather outside, wherever the iPad is. It shows in the corner and falls quietly behind the home screen.
const skyFor = () => follow(settings.city, (what, v) => {
  if (what === 'new') { $('#weather').textContent = [v.place, `${v.temp}° ${WORDS(v.code, v.day).toLowerCase()}`].filter(Boolean).join(', '); veil(); }
  else if (what === 'moved') toast(`Now in ${v.place}, ${v.temp}°`, '#4da3ff');
  else if (what === 'rain') toast(`Rain in about ${v} minutes`, '#4da3ff');
  else if (what === 'missing') toast(`Couldn't find ${v}`, '#ff5d5d');
});
if (sky) $('#weather').textContent = `${sky.place}, ${sky.temp}°`;
if (!MIRROR) setInterval(() => refresh(), 12e4);
const paint = painter();  let veilOn = false, veilAt = 0;
function veil() { // drawn small and at 30 frames a second, and only while the home screen is showing
  const cv = $('#sky'), go = layer === 'home' && !over && moving() && !matchMedia('(prefers-reduced-motion:reduce)').matches; cv.classList.toggle('on', go);
  if (!go || veilOn) return; veilOn = true;
  const r = cv.getBoundingClientRect(); cv.width = r.width; cv.height = r.height; const g = cv.getContext('2d');
  const loop = t => { if (layer !== 'home' || over || !moving()) { veilOn = false; cv.classList.remove('on'); return; } requestAnimationFrame(loop); if (t - veilAt < 30) return; const dt = Math.min(.06, (t - veilAt) / 1000); veilAt = t; paint(g, cv.width, cv.height, dt, t / 1000, true); };
  requestAnimationFrame(loop);
}
let lock; const awake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch {} };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !$('#power')) { awake(); host.ac?.resume?.(); } });
addEventListener('resize', () => { deck.fitYT(); host.resize(); });

// ---------- start ----------
$('#second').onsubmit = e => {
  e.preventDefault(); const c = cleanCode($('#scode').value); if (c.length !== 6 || c === code) return ($('#scode').value = '');
  store.set('mirror', c); const u = new URL(location.href); u.searchParams.set('c', c); location.replace(u);
};
function powerOn(own) { // own: started by itself, without anyone touching this screen
  const p = $('#power'); if (!p || p.classList.contains('go')) return; $('#second')?.remove();
  if (!own) soundOn(); awake(); skyFor();
  p.classList.add('go'); setTimeout(() => p.remove(), 520); try { sessionStorage.setItem('couch.on', 1); } catch {}
  full();
}
$('#power').onclick = () => powerOn();
// With the add-on Couch starts by itself: as soon as a phone connects, or after a few seconds.
const selfStart = () => { if (MIRROR || !canPress()) return; const idle = () => document.activeElement?.id !== 'scode' && !$('#scode')?.value; if ([...people.values()].some(p => p.here)) return powerOn(true); setTimeout(() => idle() && powerOn(true), 4000); };
$('.wave').append(...Array.from({ length: 23 }, (_, i) => h('i', { style: { '--h': (.25 + Math.abs(Math.sin(i * 1.7)) * .75).toFixed(2), 'animation-delay': -(i * .37 % 1.1) + 's' } })));
drawRows();
// Coming back from Netflix: no start screen, straight to the shelves. The next touch, if any, switches sound on.
let back; try { back = sessionStorage.getItem('couch.on'); } catch {}
let brought; if (location.hash.startsWith('#from=')) { back = 1; try { brought = JSON.parse(decodeURIComponent(location.hash.slice(6))); } catch {} history.replaceState(null, '', location.pathname + location.search); }
if (MIRROR) startMirror();
else if (back) { $('#second').remove(); $('#power').remove(); try { const s = sessionStorage.getItem('couch.sound'); if (s && s !== 'tv') { people.has(s) || people.set(s, { id: s, name: 'the', color: PLAYER_COLORS[0] }); setSound(s); } } catch {} awake(); skyFor(); addEventListener('pointerdown', () => { soundOn(); awake(); }, { once: true }); }
else { selfStart(); addEventListener('couch-here', selfStart); }
const missed = () => { const n = document.documentElement.dataset.couchFailed; if (!n) return; delete document.documentElement.dataset.couchFailed; toast(`${n} didn't open. Check the address, or the internet.`, '#ff5d5d'); };
addEventListener('couch-failed', () => setTimeout(missed, 900)); setTimeout(missed, 1500);
addEventListener('couch-pending', () => { let it; try { it = valid(JSON.parse(document.documentElement.dataset.couchPending)); } catch {} if (it) open(it); });
if (brought) { const it = valid(brought); if (it) setTimeout(() => open(it), 300); }
addEventListener('pageshow', e => { if (e.persisted) location.reload(); }); // Safari's own back button
document.documentElement.dataset.couchReady = 1; dispatchEvent(new Event('couch-ready'));
keepUp(() => layer === 'home' && !over);
