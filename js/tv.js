import { $, h, icon, store, clock, dark, webURL, PLAYER_COLORS } from './ui.js';
import { SHELVES, find, parseM3U } from './catalog.js';
import { LOGOS } from './logos.js';
import { TvLink, rid, cleanCode } from './link.js';
import { Deck } from './players.js';
import { GameHost } from '../games/kit.js';
import { follow, refresh, sky, WORDS, painter, moving } from './sky.js';
import QR from '../vendor/qr.mjs';

// ---------- things the TV remembers ----------
let code = cleanCode(store.get('code', ''));
if (code.length !== 6) store.set('code', code = rid(6));
const settings = { saver: true, city: '', ytKey: '', ...store.get('settings', {}) };
const mine = store.get('mine', []);
let recent = store.get('recent', []);
let queue = [];
const people = new Map(); // id -> {id, name, color, here}
const remoteURL = () => { const u = new URL('remote.html', location.href); u.search = u.hash = ''; return u.href; };

// ---------- deck and games ----------
let layer = 'home', now = null; // now: what is on the stage
let sleepAt = 0, sleepTimer;
const deck = new Deck({
  change: () => { paintDeck(); pushSoon(); },
  ended: () => next(true),
  error: text => { toast(text, '#ff5d5d'); next(true); },
  tap: on => { $('#tapnote').hidden = !on; $('#tapnote').textContent = deck.kind === 'sp' ? 'Tap play on the iPad once' : 'Tap the picture once for sound'; if (on) $('#tune').classList.add('off'); },
});
deck.saver = settings.saver;
const host = new GameHost($('#cv'), {
  players: () => [...people.values()].filter(p => p.here),
  pad: (id, pad) => link.send(id, { t: 'pad', pad }),
  photos: () => photos,
  exit: () => goHome(),
});

// ---------- home screen ----------
let rows = [], at = { r: 0, c: 0 }; const memory = {};
function shelf() {
  const seen = recent.map(r => find(r.id) || r).filter(r => r.k !== 'app');
  return [SHELVES[0], ...(mine.length ? [{ id: 'mine', t: 'My list', items: mine.map(m => find(m.id) || m) }] : []), ...(seen.length ? [{ id: 'recent', t: 'Recent', items: seen }] : []), ...SHELVES.slice(1)];
}
const mark = name => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'mark'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', LOGOS[name]); p.setAttribute('fill', 'currentColor'); s.append(p); return s; };
const SCENE = { outside: 'linear-gradient(#16245c,#80406a 60%,#f0905a)', newyear: 'radial-gradient(circle at 70% 30%,#d9a520,transparent 45%),#1c1730', fire: 'radial-gradient(90% 90% at 50% 110%,#ff8a1f,#8a2a08 45%,#160803)', rain: 'linear-gradient(#0c1c2b,#2e5a75)', clock: 'linear-gradient(120deg,#1b1b22,#3b3b48)', photos: 'linear-gradient(120deg,#3c2540,#7a4a63)' };
function tile(item, r, c) {
  const art = item.art && webURL(item.art), shape = item.round ? '.round' : item.square ? '.square' : art ? '.shot' : '';
  const pic = h('span.pic', { style: item.k === 'scene' ? { '--sc': SCENE[item.g] } : {} });
  if (item.logo) pic.append(mark(item.logo)); else if (item.k === 'game') pic.append(icon(item.g, 58)); else pic.append(h('span.word', {}, item.t));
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
  hero();
}
let heroTimer;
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
  const g = $('#glow').children; if (g[lamp].dataset.c === c) return;
  lamp = 1 - lamp; g[lamp].dataset.c = c; g[lamp].style.setProperty('--c', c); g[lamp].classList.add('on'); g[1 - lamp].classList.remove('on');
}
function qr() {
  const q = QR(0, 'M'); q.addData(`${remoteURL()}?tv=${code}`); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', `0 0 ${n} ${n}`); s.setAttribute('class', 'qr'); s.setAttribute('shape-rendering', 'crispEdges'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'Code to connect a phone');
  const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', d); s.append(p); return s;
}
function drawWho() { $('#who').replaceChildren(...[...people.values()].filter(p => p.here).map(p => h('span.chip', { style: { '--c': p.color } }, p.name))); hero(); }

// ---------- opening things ----------
function valid(it) { // items can come from a phone: only accept what we understand
  if (!it || typeof it !== 'object') return null;
  const known = typeof it.id === 'string' && (find(it.id) || mine.find(m => m.id === it.id));
  if (known) return known;
  const s = (v, n = 200) => (typeof v === 'string' ? v.slice(0, n) : undefined);
  const out = { id: s(it.id, 1200), k: s(it.k, 10), t: s(it.t, 120) || 'Untitled', s: s(it.s, 120), c: /^#[0-9a-f]{6}$/i.test(it.c) ? it.c : '#28415e', art: webURL(it.art) || undefined };
  const word = v => (/^[\w.-]{1,200}$/.test(v || '') ? v : undefined);
  if (['hls', 'file', 'radio', 'app'].includes(out.k)) { out.url = webURL(it.url); return out.id && out.url ? out : null; }
  if (out.k === 'sp') { if (/^(track|album|playlist|artist|episode|show)\/\w{10,40}$/.test(it.uri)) out.uri = it.uri; return out.id && out.uri ? out : null; }
  if (['yt', 'ia', 'tw', 'vimeo'].includes(out.k)) { for (const k of ['v', 'list', 'ia', 'ch', 'video', 'h']) if (word(it[k])) out[k] = it[k]; return out.id && (out.v || out.list || out.ia || out.ch || out.video) ? out : null; }
  return null;
}
function open(item) {
  if (!item) return;
  closeOver();
  if (item.k === 'app') return launch(item);
  now = item; show('stage'); host.stop();
  $('#stage').dataset.k = item.k;
  if (item.k === 'game' || item.k === 'scene') {
    deck.stop(); $('#tune').classList.add('off'); $('#osd').classList.remove('on');
    $('#cv').hidden = false;
    host.start(item).catch(e => { console.error(e); toast('Could not load that. Check the connection.', '#ff5d5d'); goHome(); });
  } else {
    remember(item);
    $('#tune h1').textContent = item.t; $('#tune').style.setProperty('--c', item.c); $('#tune').classList.remove('off');
    if (item.k === 'radio') { $('#radio h1').textContent = item.t; $('#radio p').textContent = item.s || ''; $('#radio').style.setProperty('--c', item.c); }
    deck.load(item);
    if (item.k === 'radio') $('#radio').hidden = false;
    osd(6000);
  }
  push();
}
function remember(item) { recent = [item, ...recent.filter(x => x.id !== item.id)].slice(0, 12); store.set('recent', recent); }
function next(ended) {
  if (!ended && deck.skip()) return;
  const n = queue.shift();
  if (n) open(n); else goHome();
}
function goHome() {
  host.stop(); deck.stop(); now = null; closeOver(); show('home');
  link.all({ t: 'pad', pad: null }); drawRows(); push();
}
function show(l) { layer = l; $('#home').style.visibility = l === 'home' ? '' : 'hidden'; $('#stage').hidden = l !== 'stage'; veil(); }
let over = null;
function closeOver() { over = null; $('#launch').hidden = $('#pair').hidden = true; veil(); }
// Netflix and friends refuse to run inside another page. With the Couch helper installed in Safari
// (helper/couch.user.js) the TV simply goes there, the phone keeps control, and Home comes back.
// Without it, iPadOS wants a finger to open another app, so we offer one big button.
const helper = () => document.documentElement.dataset.couchHelper;
function launch(item) {
  if (item.go && !helper()) { goHome(); const r = rows.findIndex(x => x.id === item.go); if (r >= 0) focus(r, 0); return; }
  const el = $('#launch'), url = webURL(item.url); if (!url) return;
  if (layer === 'stage') goHome();
  over = 'launch'; el.hidden = false; el.style.setProperty('--c', item.c);
  if (helper()) {
    el.replaceChildren(h('h1', {}, item.t), h('p', {}, 'Opening. Your phone stays in control.'));
    push(); link.all({ t: '$move' });
    document.documentElement.dataset.couchGo = JSON.stringify({ code, url, name: item.t, c: item.c, home: location.href.split('#')[0], saver: settings.saver, city: settings.city, key: settings.ytKey, brokers: ['localhost'].includes(location.hostname) ? new URLSearchParams(location.search).get('broker')?.split(',') : undefined, people: [...people.values()].map(({ id, name, color }) => ({ id, name, color })) });
    setTimeout(() => dispatchEvent(new Event('couch-go')), 250);
    return;
  }
  el.replaceChildren(h('h1', {}, item.t), h('p', {}, `This opens ${item.t} outside Couch, where the phone can't reach it. Set up phone control once and the phone can drive it, and Home brings you back.`),
    h('a.go', { href: url, target: '_blank', rel: 'noopener' }, `Open ${item.t}`), h('a.alt', { href: 'setup.html' }, 'Set up phone control'), h('button.x', { 'aria-label': 'Close', onclick: () => { closeOver(); push(); } }, icon('x', 26)));
  push();
}
function showPair() {
  over = 'pair';
  $('#pair').replaceChildren(qr(), h('div', {}, h('h1', {}, 'Add another phone'), h('p', {}, 'Scan with the camera, or open ', h('b', {}, remoteURL().replace(/^https?:\/\//, '')), ' and type'), h('p.code', {}, code)));
  $('#pair').hidden = false; push();
}
$('#pair').onclick = () => { closeOver(); push(); };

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
  const box = $('#toasts'), el = h('div.toast', { style: { '--c': color }, 'data-key': key }, text);
  if (key) { const old = box.querySelector(`[data-key=${key}]`); if (old) { el.style.animation = 'none'; old.remove(); } } box.append(el); while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => el.remove(), 3600);
}
function float(e) {
  const box = $('#floaters'); if (box.children.length > 40) return;
  const el = h('span', { style: { left: 8 + Math.random() * 80 + '%', '--x': (Math.random() - .5) * 160 + 'px', '--a': (Math.random() - .5) * 60 + 'deg' }, onanimationend: () => el.remove() }, e);
  box.append(el);
}

// ---------- telling the remotes what is going on ----------
function state() {
  const d = deck.item && now;
  return {
    t: 'state', layer: over || layer, sleep: sleepAt, saver: settings.saver, city: settings.city, key: settings.ytKey,
    now: now && { id: now.id, k: now.k, t: d ? deck.title : now.t, s: now.s, c: now.c, playing: d ? deck.playing : true, pos: d ? deck.pos : 0, dur: d ? deck.dur : 0 },
    helper: !!helper(), item: over === 'launch' ? $('#launch h1')?.textContent : undefined,
    muted: deck.muted, vol: deck.vol, volNote: deck.volNote || undefined, tap: deck.tapping || undefined,
    queue: queue.map(q => ({ id: q.id, t: q.t, c: q.c })), people: [...people.values()].filter(p => p.here).map(({ id, name, color }) => ({ id, name, color })),
  };
}
let pushTimer;
const push = () => { clearTimeout(pushTimer); pushTimer = null; link.all(state()); };
const pushSoon = () => { pushTimer ||= setTimeout(push, 250); };
setInterval(() => { if (deck.item && deck.playing && anyone()) push(); }, 10000);
const sendMine = id => { const m = { t: 'mine', items: mine }; id ? link.send(id, m) : link.all(m); };

// ---------- listening to the remotes ----------
let photos = []; const incoming = new Map();
const link = new TvLink(code, {
  hello(p, m) {
    let who = people.get(p.id);
    const name = String(m.name || 'Phone').slice(0, 14), back = !!who;
    if (!who) { const used = new Set([...people.values()].map(x => x.color)); people.set(p.id, who = { id: p.id, color: PLAYER_COLORS.find(c => !used.has(c)) || PLAYER_COLORS[people.size % 8] }); }
    const wasHere = who.here; who.name = name; who.here = true;
    if (!wasHere) { drawWho(); if (!back) toast(`${name} joined`, who.color); host.join(who); if (over === 'pair') closeOver(); }
    link.send(p.id, { t: 'you', color: who.color, name });
    link.send(p.id, state()); sendMine(p.id); host.resend(p.id); pushSoon();
  },
  leave(p) { const who = people.get(p.id); if (who) { who.here = false; drawWho(); host.left(who); pushSoon(); } },
  message(p, m) { const who = people.get(p.id); if (who) try { hear(who, m); } catch (e) { console.error(e); } },
});
function hear(who, m) {
  const say = text => toast(`${who.name} ${text}`, who.color);
  wakeUp();
  switch (m.t) {
    case 'key': return key(m.k, who);
    case 'g': return host.input(who, m);
    case 'react': return float(String(m.e).slice(0, 8));
    case 'play': { const it = valid(m.item); if (it) { if (layer === 'stage' || it.k !== 'app') say(`put on ${it.t}`); open(it); } return; }
    case 'queue': { const it = valid(m.item); if (!it || ['app', 'game', 'scene'].includes(it.k)) return; if (!now) return open(it); if (queue.length < 50) queue.push(it); say(`added ${it.t}`); return push(); }
    case 'unqueue': queue = queue.filter((q, i) => !(i === m.i && q.id === m.id)); return push();
    case 'save': { const it = valid(m.item); if (!it) return; const i = mine.findIndex(x => x.id === it.id); i < 0 ? mine.unshift(it) : mine.splice(i, 1); mine.length = Math.min(mine.length, 200); store.set('mine', mine); say(i < 0 ? `saved ${it.t}` : `removed ${it.t}`); if (layer === 'home') drawRows(); return sendMine(); }
    case 'm3u': return addList(webURL(m.url), say);
    case 'cmd': return command(m, say);
    case 'set': return set(m.k, m.v, say);
    case 'photo': return photo(m, say);
  }
}
function command({ c, v, to: m2 }, say) {
  if (c === 'toggle') { deck.toggle(); osd(); }
  else if (c === 'rel') { deck.seek(deck.pos + (+v || 0)); osd(); }
  else if (c === 'seek') { deck.seek(+v || 0); osd(); }
  else if (c === 'mute') { deck.mute(deck.tapping ? false : !deck.muted); toast(deck.muted ? 'Muted' : 'Sound on'); }
  else if (c === 'vol') { deck.volume(m2 != null ? +m2 || 0 : deck.vol + (+v || 0)); host.level(deck.vol); toast(`Volume ${deck.vol}%`, '#f4f4f5', 'vol'); push(); }
  else if (c === 'next') next(false);
  else if (c === 'stop') goHome();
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
function photo(m, say) {
  const n = m.n | 0; if (n < 1 || n > 60 || typeof m.d !== 'string' || m.d.length > 20000) return;
  let p = incoming.get(m.id); if (!p) { incoming.clear(); incoming.set(m.id, p = { parts: [], got: 0 }); }
  if (p.parts[m.i] == null) p.got++; p.parts[m.i] = m.d;
  if (p.got < n) return;
  incoming.delete(m.id);
  const data = p.parts.join(''); if (!/^[A-Za-z0-9+/=]+$/.test(data)) return;
  const img = new Image(); img.src = 'data:image/jpeg;base64,' + data;
  img.decode().then(() => { photos = [img, ...photos].slice(0, 24); say('sent a photo'); if (now?.id === 'scene:photos') host.poke(); else open(find('scene:photos')); }).catch(() => {});
}

// ---------- the arrow pad ----------
function key(k, who) {
  if (k === 'home') return goHome();
  if (over) { if (k === 'back' || k === 'ok') { closeOver(); push(); } return; }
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
addEventListener('keydown', e => { const k = KEYS[e.key]; if (!k || $('#power')) return; e.preventDefault(); wakeUp(); key(k, { id: 'tv', name: 'TV' }); });
$('#leave').append(icon('home', 24)); $('#leave').onclick = goHome;
$('#stage').addEventListener('click', e => { if (e.target.id !== 'leave') { wakeUp(); osd(); if (deck.tapping && deck.el) { deck.tapping = false; $('#tapnote').hidden = true; deck.play(); } } });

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
setInterval(() => refresh(), 12e4);
const paint = painter(); let veilOn = false, veilAt = 0;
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
$('#power').onclick = () => {
  const p = $('#power'); deck.unlock(); host.unlock(); deck.wire(host.ac); awake(); skyFor();
  p.classList.add('go'); setTimeout(() => p.remove(), 520); try { sessionStorage.setItem('couch.on', 1); } catch {}
  const d = document.documentElement; try { (d.requestFullscreen || d.webkitRequestFullscreen)?.call(d)?.catch?.(() => {}); } catch {}
};
$('.wave').append(...Array.from({ length: 23 }, (_, i) => h('i', { style: { '--h': (.25 + Math.abs(Math.sin(i * 1.7)) * .75).toFixed(2), 'animation-delay': -(i * .37 % 1.1) + 's' } })));
drawRows();
// Coming back from Netflix: no start screen, straight to the shelves. The next touch, if any, switches sound on.
let back; try { back = sessionStorage.getItem('couch.on'); } catch {}
if (back) { $('#power').remove(); awake(); skyFor(); addEventListener('pointerdown', () => { if (!deck.item) deck.unlock(); host.unlock(); deck.wire(host.ac); awake(); }, { once: true }); }
addEventListener('couch-pending', () => { let it; try { it = valid(JSON.parse(document.documentElement.dataset.couchPending)); } catch {} if (it) open(it); });
document.documentElement.dataset.couchReady = 1; dispatchEvent(new Event('couch-ready'));
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
