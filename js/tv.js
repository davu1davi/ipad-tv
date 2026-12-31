import { $, h, icon, store, clock, dark, webURL, PLAYER_COLORS } from './ui.js';
import { ROWS, find, parseM3U } from './catalog.js';
import { TvLink, rid, cleanCode } from './link.js';
import { Deck } from './players.js';
import { GameHost } from '../games/kit.js';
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
  error: text => { toast(text, '#ff5a3c'); next(true); },
  tap: on => { $('#tapnote').hidden = !on; if (on) $('#tune').classList.add('off'); },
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
  const out = [];
  if (mine.length) out.push({ id: 'mine', t: 'My list', items: mine });
  if (recent.length) out.push({ id: 'recent', t: 'Watch again', items: recent });
  const by = id => ROWS.find(r => r.id === id);
  return [...out, ...['live', 'apps', 'games', 'youtube', 'movies', 'radio', 'twitch', 'scenes'].map(by)].filter(r => r.items.length);
}
function tile(item, r, c) {
  const el = h('button.tile.k-' + item.k + (dark(item.c) ? '' : '.lit'), { style: { '--c': item.c }, tabIndex: -1, onclick: () => { focus(r, c); open(item); } });
  if (item.art && webURL(item.art)) el.append(h('img', { src: item.art, alt: '', loading: 'lazy', decoding: 'async', onerror: e => e.target.remove() }));
  el.append(h('b', {}, item.t));
  return el;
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
  if (!anyone()) {
    $('#htitle').textContent = 'Scan to add a remote';
    $('#hsub').replaceChildren('Point a phone camera at the code. TV code ', h('b', {}, code));
    if (!face.querySelector('.qr')) face.replaceChildren(qr());
    return;
  }
  if (!it) return;
  $('#htitle').textContent = it.t; $('#hsub').textContent = it.s || '';
  heroTimer = setTimeout(() => { // wait for the thumb to rest before redrawing the disc
    if (it.art && webURL(it.art)) face.replaceChildren(h('img', { src: it.art, alt: '' }));
    else face.replaceChildren(h('div.in' + (dark(it.c) ? '' : '.lit'), { style: { '--c': it.c } }, h('b', {}, it.t)));
  }, 130);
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
  if (['yt', 'ia', 'tw', 'vimeo'].includes(out.k)) { for (const k of ['v', 'list', 'ia', 'ch', 'video', 'h']) if (word(it[k])) out[k] = it[k]; return out.id && (out.v || out.list || out.ia || out.ch || out.video) ? out : null; }
  return null;
}
function open(item) {
  if (!item) return;
  closeOver();
  if (item.k === 'app') { remember(item); return launch(item); }
  now = item; show('stage'); host.stop();
  $('#stage').dataset.k = item.k;
  if (item.k === 'game' || item.k === 'scene') {
    deck.stop(); $('#tune').classList.add('off'); $('#osd').classList.remove('on');
    $('#cv').hidden = false;
    host.start(item).catch(e => { console.error(e); toast('Could not load that. Check the connection.', '#ff5a3c'); goHome(); });
  } else {
    remember(item);
    $('#tune h1').textContent = item.t; $('#tune').classList.remove('off');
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
function show(l) { layer = l; $('#home').style.visibility = l === 'home' ? '' : 'hidden'; $('#stage').hidden = l !== 'stage'; }
let over = null;
function closeOver() { over = null; $('#launch').hidden = $('#pair').hidden = true; }
// Netflix and friends do not allow being played inside another page, and iPadOS only
// lets a finger open another app. So: the phone picks it, one tap on the TV opens it.
function launch(item) {
  const el = $('#launch'), url = webURL(item.url); if (!url) return;
  over = 'launch'; el.hidden = false; el.className = dark(item.c) ? '' : 'lit'; el.style.setProperty('--c', item.c);
  el.replaceChildren(
    h('a', { href: url, target: '_blank', rel: 'noopener' }, h('h1', {}, item.t), h('p', {}, 'Tap the screen once to open it.'), h('small', {}, `${item.t} takes over the screen, so the phones can't control it. Come back here when you're done and they reconnect by themselves.`)),
    h('button', { 'aria-label': 'Close', onclick: () => { closeOver(); push(); } }, icon('x', 28)));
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

function toast(text, color = '#5bb8f2') {
  const el = h('div.toast', { style: { '--c': color } }, text);
  const box = $('#toasts'); box.append(el); while (box.children.length > 3) box.firstChild.remove();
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
    item: over === 'launch' ? $('#launch h1')?.textContent : undefined,
    muted: deck.muted, vol: deck.canVol ? deck.vol : null, tap: deck.tapping || undefined,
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
function command({ c, v }, say) {
  if (c === 'toggle') { deck.toggle(); osd(); }
  else if (c === 'rel') { deck.seek(deck.pos + (+v || 0)); osd(); }
  else if (c === 'seek') { deck.seek(+v || 0); osd(); }
  else if (c === 'mute') { deck.mute(deck.tapping ? false : !deck.muted); toast(deck.muted ? 'Muted' : 'Sound on'); }
  else if (c === 'vol' && deck.canVol) { deck.volume(deck.vol + (+v || 0)); osd(); }
  else if (c === 'next') next(false);
  else if (c === 'stop') goHome();
  else if (c === 'pair') showPair();
  else if (c === 'sleep') {
    clearTimeout(sleepTimer); v = Math.max(0, Math.min(600, +v || 0)); sleepAt = v ? Date.now() + v * 60000 : 0;
    if (v) sleepTimer = setTimeout(() => { sleepAt = 0; queue = []; open(find('scene:clock')); document.body.classList.add('asleep'); push(); }, v * 60000);
    say(v ? `set the TV to sleep in ${v} minutes` : 'turned off the sleep timer'); push();
  }
}
const wakeUp = () => document.body.classList.remove('asleep');
function set(k, v, say) {
  if (k === 'saver') { settings.saver = deck.saver = !!v; if (deck.item) deck.fitYT(); say(v ? 'turned data saver on' : 'turned data saver off'); }
  else if (k === 'city') { settings.city = String(v).slice(0, 60); store.set('sky', null); weather(); }
  else if (k === 'ytKey') { settings.ytKey = String(v).trim().slice(0, 80); }
  else return;
  store.set('settings', settings); push();
}
async function addList(url, say) {
  if (!url) return;
  try {
    const items = parseM3U(await (await fetch(url)).text());
    if (!items.length) return toast('No channels found in that list', '#ff5a3c');
    const have = new Set(mine.map(m => m.id)); mine.push(...items.filter(i => !have.has(i.id))); mine.length = Math.min(mine.length, 200);
    store.set('mine', mine); say(`added ${items.length} channels`); if (layer === 'home') drawRows(); sendMine();
  } catch { toast('That list could not be opened', '#ff5a3c'); }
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
  else if (k === 'up' || k === 'down') deck.canVol ? command({ c: 'vol', v: k === 'up' ? 5 : -5 }) : osd();
}
const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'ok', ' ': 'ok', Escape: 'back', Backspace: 'back' };
addEventListener('keydown', e => { const k = KEYS[e.key]; if (!k || $('#power')) return; e.preventDefault(); wakeUp(); key(k, { id: 'tv', name: 'TV' }); });
$('#leave').append(icon('home', 24)); $('#leave').onclick = goHome;
$('#stage').addEventListener('click', e => { if (e.target.id !== 'leave') { wakeUp(); osd(); if (deck.tapping && deck.el) { deck.tapping = false; $('#tapnote').hidden = true; deck.play(); } } });

// ---------- clock, weather, screen staying on ----------
const tick = () => { $('#time').textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
tick(); setInterval(tick, 5000);
const SKY = c => (c === 0 ? 'Clear' : c < 3 ? 'Partly cloudy' : c === 3 ? 'Cloudy' : c < 50 ? 'Fog' : c < 70 ? 'Rain' : c < 80 ? 'Snow' : c < 83 ? 'Showers' : c < 90 ? 'Snow' : 'Storms');
async function weather() {
  if (!settings.city) return ($('#weather').textContent = '');
  let s = store.get('sky');
  try {
    if (!s || Date.now() - s.at > 18e5) {
      const g = (await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&name=' + encodeURIComponent(settings.city))).json()).results?.[0];
      if (!g) return toast(`Couldn't find ${settings.city}`, '#ff5a3c');
      const us = g.country_code === 'US';
      const w = (await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${g.latitude}&longitude=${g.longitude}&current=temperature_2m,weather_code&temperature_unit=${us ? 'fahrenheit' : 'celsius'}`)).json()).current;
      store.set('sky', s = { at: Date.now(), text: `${g.name}, ${Math.round(w.temperature_2m)}° ${SKY(w.weather_code).toLowerCase()}` });
    }
    $('#weather').textContent = s.text;
  } catch {}
}
weather(); setInterval(weather, 18e5);
let lock; const awake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch {} };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !$('#power')) awake(); });
addEventListener('resize', () => { deck.fitYT(); host.resize(); });

// ---------- start ----------
$('#power').onclick = () => {
  const p = $('#power'); deck.unlock(); host.unlock(); awake();
  p.classList.add('go'); setTimeout(() => p.remove(), 540);
};
drawRows();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
