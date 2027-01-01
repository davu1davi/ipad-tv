import { $, h, icon, store, clock, dark, webURL, drawQR, keepUp, catchUp, VERSION } from './ui.js';
import QR from '../vendor/qr.mjs';
import { ROWS, SHELVES, find, movies, youtube, fromLink, website, withSites } from './catalog.js';
import { LOGOS } from './logos.js';
import { Deck } from './players.js';
import { Follower } from './sync.js';
import { Synth } from '../games/kit.js';
import * as spotify from './spotify.js';
import { RemoteLink, rid, cleanCode } from './link.js';

let link, state = null, mine = [], sites = [], me = { color: '#4da3ff' }, stateAt = 0;
const id = store.get('id') || rid(10); store.set('id', id);
const buzz = (n = 8) => navigator.vibrate?.(n);
let noteTimer; const note = t => { const n = $('#note'); n.textContent = t; n.classList.add('on'); clearTimeout(noteTimer); noteTimer = setTimeout(() => n.classList.remove('on'), 2000); };
const send = m => link?.send(m);
const cmd = (c, v) => { buzz(); send({ t: 'cmd', c, v }); };

// ---------- connecting ----------
const asked = cleanCode(new URLSearchParams(location.search).get('tv'));
let code = asked || cleanCode(store.get('tv', '')), name = store.get('name', '');
$('#code').value = code; $('#name').value = name;
if (asked) $('#join h1').textContent = 'What should the TV call you?';
if (asked && Math.min(screen.width, screen.height) >= 600) { // an iPad scanned the code: it may want to be a screen instead
  $('#asscreen').hidden = false; $('#asscreen').onclick = () => { const u = new URL('index.html' + location.search, location.href); u.searchParams.delete('tv'); u.searchParams.set('c', asked); location.href = u; };
}
$('#join').onsubmit = e => {
  e.preventDefault();
  const c = cleanCode($('#code').value); if (c.length !== 6) { $('#joinnote').textContent = 'The code has 6 letters and numbers. It is on the TV screen.'; return; }
  code = c; name = $('#name').value.trim() || 'Phone'; store.set('name', name); store.set('tv', code);
  document.activeElement?.blur(); connect();
};
function connect() {
  link?.close(); state = null;
  // Keep the code in the address, so a home screen icon opens straight into this TV.
  const u = new URL(location.href); u.searchParams.set('tv', code); history.replaceState(null, '', u); store.set('tv', code);
  $('#join').hidden = true; $('#app').hidden = false; $('#me').replaceChildren(h('span', {}, name)); status('connecting');
  const l = link = new RemoteLink(code, id, { name, ver: VERSION }, { state: s => link === l && status(s), message: m => link === l && hear(m), rtt: () => {} });
}
let lostTimer;
const tvIs = () => (state?.tvName === 'Computer' ? 'computer' : 'iPad'); // what the TV is
let away = ''; // the iPad went to a streaming site and waits for one tap there
function status(s) {
  if (s === 'moving' && state?.item && (state.mark || !state.helper || state.hand)) away = state.item; // until the iPad speaks again
  if (s === 'moving') setTimeout(() => link?.state === 'moving' && note('Still opening. If nothing comes, it goes back to Couch by itself.'), 9000);
  const [text, color] = { connecting: ['Looking for the TV', '#ffc53d'], relay: ['Connected', '#3dd68c'], direct: ['Connected', '#3dd68c'], moving: [state?.item ? `Opening ${state.item}` : 'One moment', '#ffc53d'], lost: ['Reconnecting', '#ff5d5d'] }[s];
  $('#status').textContent = away ? (state?.mark ? 'Waiting' : `On the ${tvIs()}`) : text; drawAway(); $('#status').style.setProperty('--s', color);
  clearTimeout(lostTimer); if (s === 'connecting') lostTimer = setTimeout(() => note('Is Couch open on the TV? Check the code too.'), 12000);
  if (s === 'lost') { showPad(null); }
}
function hear(m) {
  if (m.t === 'you') { webDev = null; offerSpotify(); const k = store.get('ytKeyNew', ''); if (k) { send({ t: 'set', k: 'ytKey', v: k }); store.set('ytKeyNew', ''); note('YouTube search is on'); } me = m; document.documentElement.style.setProperty('--me', m.color); }
  else if (m.t === 'state') { if (state && player.cur && state.sound !== m.sound) setTimeout(() => player.move(), 50); if (away) { away = ''; $('#status').textContent = 'Connected'; } state = m; if (m.ver > VERSION && calm() && catchUp()) note('Getting the newest Couch'); drawAway(); drawAllow(); stateAt = Date.now(); drawNow(); if (tab === 'more') drawMore(); else moreKey = ''; }
  else if (m.t === 'addsite') siteSheet();
  else if (m.t === 'mine') { mine = m.items; sites = m.sites || []; if (tab === 'watch') drawWatch(); siteDone(); }
  else if (m.t === 'pad') showPad(m.pad);
  else if (m.t === 'connect') spotify.connected() ? offerSpotify() : askSpotify();
  else if (m.t === 'sync') { if (spotify.connected()) player.follow(m.app === id ? m : {}); earSync(m); }
  else if (m.t === 'photook') photoWait.get(m.id)?.();
  else if (m.t === 'sptok') spotify.pass(m.fresh).then(a => a && send({ t: 'sptok', a })).catch(() => {});
  else if (m.t === 'spdev') { webDev = m.id || null; for (const ok of webWait.splice(0)) ok(webDev); }
  else if (m.t === 'spot') player.next();
  else if (m.t === 'beep') { if (ears) synth.beep(...m.a); }
  else if (m.t === 'noise') { if (ears) synth.hiss(m); }
}

let notNow = false, asking = false;
function askSpotify() { // pressed on the big screen: don't whisk the phone away without asking
  const box = $('#allow'), done = () => { asking = false; box.hidden = true; }; asking = true; box.hidden = false; go('remote');
  box.replaceChildren(h('b', {}, 'Connect your Spotify?'), h('p', {}, 'You sign in once, here on your phone. Then your playlists show up on the big screen.'), h('div.duo', {}, h('button.soft.lead', { onclick: connectSpotify }, 'Connect'), h('button.soft', { onclick: done }, 'Not now')));
}
function drawAllow() { // signed in before Couch could ask for this
  if (asking) return;
  const on = spotify.connected() && !spotify.canStream() && state?.tvName === 'Computer' && !notNow, box = $('#allow'); if (box.hidden === !on) return; box.hidden = !on; if (!on) return;
  box.replaceChildren(h('b', {}, 'Play Spotify on the computer'), h('p', {}, 'Spotify asks for your OK once. After that the music comes out of the computer.'), h('div.duo', {}, h('button.soft.lead', { onclick: connectSpotify }, 'Allow'), h('button.soft', { onclick: () => { notNow = true; drawAllow(); } }, 'Not now')));
}
function drawAway() {
  const el = $('#away'), on = !!away, pc = tvIs() === 'computer'; el.hidden = !on; if (!on) return;
  el.replaceChildren(h('b', {}, state?.mark ? `One ${pc ? 'click' : 'tap'} on the ${tvIs()}` : `${away} is on the ${tvIs()}`), h('p', {}, state?.mark ? `When ${away} is open, ${pc ? 'click Couch in your bookmarks bar' : "tap Couch in Safari's Favorites"}. Then this phone takes over.` : state?.hand && pc ? 'Use the computer for this one. To come back, swipe right there with two fingers, or hold ⌘ and press [. This phone reconnects by itself.' : pc ? 'This phone reconnects when you go back. To control it from here, make it automatic under More.' : `Use it by touch there. To come back, tap Safari's back arrow and this phone reconnects.`));
}

// ---------- this phone as the speaker ----------
// The phone plays the same thing as the screens, in step with them, and the screens stay silent.
let ears = false, follower, deck, wake, trim = store.get('trim', 0); const synth = new Synth();
const mineSound = () => state?.sound === id;
// An iPhone only lets a player make sound after a tap on that very player. Until then the TV keeps its own sound, so nobody sits in silence.
function tapMe(on) { $('#speaker').classList.toggle('tapme', on); $('#eartip').hidden = !on; showSpeaker(); drawEar(); }
function listen(on) {
  buzz();
  if (on && state?.layer === 'ext') return note(`${state.ext || 'This app'} can't send its sound to the phone. Connect the ${tvIs()} to the car's Bluetooth instead.`), false;
  if (!on) { ears = false; stopEars(); if (mineSound()) send({ t: 'set', k: 'sound', v: 'tv' }); return drawEar(); }
  ears = true;
  deck ||= new Deck({ change() { showSpeaker(); }, ended() { if (['sp', 'radio'].includes(deck.kind)) send({ t: 'spk', over: true }); }, error(text) { if (['sp', 'radio'].includes(follower.s?.item.k)) send({ t: 'spk', over: text }); else follower.failed(); showSpeaker(); }, tap(on) { send({ t: 'ear', deaf: on }); tapMe(on); } }, { mini: true });
  follower ||= new Follower(deck, () => Date.now() + (link?.offset || 0), { trim: () => trim });
  deck.unlock(); synth.unlock(); stayAwake();
  send({ t: 'set', k: 'sound', v: id }); drawEar(); return true;
}
const stayAwake = async () => { if (ears) try { wake = await navigator.wakeLock?.request('screen'); } catch {} };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { stayAwake(); if (ears) synth.ac?.resume?.(); } });
function stopEars() { if (deck?.tapping) deck.tapping = false; tapMe(false); follower?.set({}); synth.calm(); wake?.release?.().catch(() => {}); showSpeaker(); }
function earSync(m) { if (m.sound !== id) { if (ears) { ears = false; stopEars(); drawEar(); } return; } if (ears) { synth.rest(!!m.app); follower.set(m.app ? {} : m); showSpeaker(); } }
function showSpeaker() { $('#speaker').hidden = !deck?.item || deck.kind === 'radio'; }
setInterval(() => { if (ears && deck?.item && deck.started && ['sp', 'radio'].includes(deck.kind)) send({ t: 'spk', playing: deck.playing, pos: deck.pos, dur: deck.dur }); }, 1500);
function drawEar() {
  const b = $('#ear'), here = mineSound(), lost = here && !ears; b.classList.toggle('on', here && ears);
  const other = state?.sound && state.sound !== 'tv' && !here;
  b.replaceChildren(icon('sound', 18), lost ? 'Tap for sound' : here && deck?.tapping ? 'Tap the video' : here ? 'Sound here' : other ? 'Sound elsewhere' : state?.tvName || 'TV'); b.setAttribute('aria-label', 'Where the sound comes out');
  $('#volume').hidden = !!state?.own || !!state?.sound && state.sound !== 'tv'; drawTyping();
}
$('#ear').onclick = () => { const go = !(mineSound() && ears); if (listen(go) === false) return; note(go ? 'Sound comes out of this phone. Use its volume buttons.' : 'Sound is back on the TV'); };
$('#speaker').addEventListener('click', () => { if (deck?.tapping && deck.el) { deck.tapping = false; tapMe(false); send({ t: 'ear', deaf: false }); deck.play(); } });

// ---------- this person's own Spotify ----------
let library = [], libraryAt = 0;
// On a computer the Couch page is the speaker. It tells us its name on Spotify once it is ready.
let webDev = null, webWait = [];
const webReady = () => (webDev || !spotify.canStream() ? webDev : new Promise(ok => { webWait.push(ok); setTimeout(() => ok(null), 7000); }));
const player = new spotify.Player({
  where: () => ({ tv: (state?.sound || 'tv') === 'tv', computer: state?.tvName === 'Computer', web: state?.tvName === 'Computer' ? webReady : null }),
  tell: ({ t, ...m }) => send({ t: 'spk', title: t, t2: player.cur, ...m }),
  asleep: item => drawWake(item), problem: text => { note(text); if (!spotify.connected()) forgetSpotify(); }, quiet: () => synth.rest(true),
});
async function offerSpotify() { // tell the TV whose Spotify it can use, and what is in it
  if (!spotify.connected()) return;
  send({ t: 'spot', on: true, web: spotify.canStream(), items: library.length ? library : undefined });
  if (Date.now() - libraryAt < 6e5) return; libraryAt = Date.now();
  try { library = await spotify.library(); send({ t: 'spot', on: true, items: library }); if (tab === 'watch') drawWatch(); } catch (e) { libraryAt = 0; note(e.why ? e.message : 'No connection to Spotify'); if (e.why === 'signin') forgetSpotify(); }
}
const connectSpotify = () => { location.href = '../spotify.html' + (store.get('spId', '') ? '?go' : ''); };
function forgetSpotify() { spotify.signOut(); library = []; libraryAt = 0; player.drop(); send({ t: 'spot', on: false }); moreKey = ''; if (tab === 'more') drawMore(); }
function drawWake(item) { // the Spotify app only listens once it has been opened
  const box = $('#wake'); box.hidden = !item; if (!item) return box.replaceChildren();
  const app = item.uri.startsWith('collection') ? 'spotify:collection:tracks' : 'spotify:' + item.uri.replace('/', ':');
  box.replaceChildren(h('b', {}, 'Wake up Spotify'), h('p', {}, 'Open it, press play on anything, then come back here. Couch takes over from there.'), h('div.duo', {}, h('a.soft.lead', { href: app }, 'Open Spotify'), h('button.soft', { onclick: () => player.wake() }, 'Try again')));
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(() => player.wake(), 700); });
async function chooseDevice() {
  try {
    const all = await spotify.devices(), box = $('#spdev'); if (!box) return;
    box.replaceChildren(...[{ name: '', label: 'Automatic' }, ...all].map(d => h('button.soft' + (store.get('spDev', '') === d.name ? '.lead' : ''), { onclick: () => { store.set('spDev', d.name); note(d.name ? `Spotify will play on ${d.name}` : 'Spotify will play on your phone'); chooseDevice(); } }, d.label || d.name)), all.length ? '' : h('p', {}, 'Only devices with Spotify open show up here.'));
  } catch (e) { note(e.why ? e.message : 'No connection to Spotify'); }
}

// ---------- tabs ----------
let tab = 'remote';
const TABS = [['remote', 'Remote', 'remote'], ['watch', 'Watch', 'tv'], ['search', 'Search', 'search'], ['more', 'More', 'more']];
$('#tabs').append(...TABS.map(([k, t, i]) => h('button', { id: 't-' + k, onclick: () => go(k) }, icon(i, 25), t)));
function go(k) {
  tab = k; for (const [t] of TABS) { $('#tab-' + t).hidden = t !== k; $('#t-' + t).classList.toggle('on', t === k); }
  if (k === 'watch') drawWatch(); if (k === 'more') { moreKey = ''; drawMore(); } if (k === 'search' && !$('#results').children.length) hints();
}

// ---------- remote ----------
for (const b of document.querySelectorAll('#dpad button')) { // hold to keep moving
  let t; const k = b.dataset.k, stop = () => clearTimeout(t);
  const fire = first => { buzz(); send({ t: 'key', k }); if (k !== 'ok') t = setTimeout(fire, first === true ? 380 : 125); };
  b.onpointerdown = e => { e.preventDefault(); fire(true); }; b.onpointerup = b.onpointercancel = b.onpointerleave = stop;
  b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); send({ t: 'key', k }); } };
}
// Inside a website: a touchpad, which works on any page. Arrows stay one tap away.
let padPick = {}; // what they chose, for each app
const padOn = () => state?.layer === 'ext' && state.pad && (padPick[state.ext] ?? state.pad === 2);
function drawPad() { const on = !!padOn(), b = $('#padb'); b.hidden = !(state?.layer === 'ext' && state.pad); b.textContent = on ? 'Arrows' : 'Touchpad'; $('#tpad').hidden = !on; $('#dpad').hidden = on; }
$('#padb').onclick = () => { buzz(); padPick[state.ext] = !padOn(); drawPad(); };
{ const p = $('#tpad'), f = new Map(); let sum = { x: 0, y: 0, s: 0 }, far = 0, began = 0, most = 0; const out = throttle(() => { const m = sum; sum = { x: 0, y: 0, s: 0 }; if (m.x || m.y || m.s) send({ t: 'mouse', x: Math.round(m.x * 10) / 10 || undefined, y: Math.round(m.y * 10) / 10 || undefined, s: Math.round(m.s * 10) / 10 || undefined }); });
  p.onpointerdown = e => { e.preventDefault(); try { p.setPointerCapture(e.pointerId); } catch {} if (!f.size) { far = 0; most = 0; began = performance.now(); } f.set(e.pointerId, [e.clientX, e.clientY]); most = Math.max(most, f.size); p.classList.add('down'); };
  p.onpointermove = e => { const a = f.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; f.set(e.pointerId, [e.clientX, e.clientY]); far += Math.hypot(dx, dy); if (far < 6) return; if (f.size > 1) sum.s += dy / f.size; else if (most === 1) { sum.x += dx; sum.y += dy; } out(); };
  p.onpointerup = p.onpointercancel = e => { if (!f.delete(e.pointerId) || f.size) return; p.classList.remove('down'); if (e.type === 'pointerup' && most === 1 && far < 10 && performance.now() - began < 500) { buzz(); send({ t: 'mouse', tap: 1 }); } };
}
$('#fullb').append(icon('full', 22)); $('#fullb').onclick = () => { buzz(); send({ t: 'cmd', c: 'window' }); };
const key = (i, label, fn, cls = '') => h('button' + cls, { 'aria-label': label, onclick: fn }, i.length < 5 && /^[-+]/.test(i) ? i : icon(i, 27));
const playKey = key('play', 'Play or pause', () => cmd('toggle'), '.hot');
// Volume of what is playing, not of the iPad.
const vol = $('#vol'); let volHeld = 0;
const paintVol = v => { vol.value = v; vol.style.setProperty('--p', v + '%'); };
const sendVol = throttle(to => send({ t: 'cmd', c: 'vol', to }));
const nudge = d => { buzz(); volHeld = Date.now(); paintVol(Math.max(0, Math.min(100, +vol.value + d))); sendVol(+vol.value); };
vol.oninput = () => { volHeld = Date.now(); paintVol(+vol.value); sendVol(+vol.value); };
$('#vdown').append('−'); $('#vup').append('+'); $('#vdown').onclick = () => nudge(-8); $('#vup').onclick = () => nudge(8);
const VOLNOTE = { spot: 'Use the volume buttons on the phone playing Spotify.', locked: "This one locks its volume. Use the iPad's side buttons. Mute still works.", helper: "To change YouTube's volume from here, set up App control under More.", tap: 'Tap the iPad once, then the volume works.' };
$('#keys').append(
  key('back', 'Back', () => { buzz(); send({ t: 'key', k: 'back' }); }), key('home', 'Home', () => { buzz(); send({ t: 'key', k: 'home' }); }), key('mute', 'Mute', () => cmd('mute')), key('next', 'Next', () => cmd('next')),
  key('-10s', 'Back 10 seconds', () => cmd('rel', -10)), playKey, key('+30s', 'Forward 30 seconds', () => cmd('rel', 30)), key('stop', 'Stop', () => cmd('stop')));
$('#reacts').append(...['😂', '❤️', '🔥', '😱', '👏', '🍿'].map(e => h('button', { 'aria-label': 'Send ' + e, onclick: () => { buzz(); send({ t: 'react', e }); } }, e)));

// ---------- now playing ----------
const posNow = () => (state?.now?.dur ? Math.min(state.now.dur, state.now.pos + (state.now.playing ? (Date.now() - stateAt) / 1000 : 0)) : 0);
function drawNow() {
  drawPad();
  const n = state?.now, bar = $('#nowbar');
  playKey.replaceChildren(icon(n?.playing ? 'pause' : 'play', 27)); $('#fullb').hidden = !state?.canFull;
  if (state && Date.now() - volHeld > 900) paintVol(state.vol ?? 100);
  $('#app').style.setProperty('--now', n?.c || '#2b2d5a');
  if (ears && state?.layer === 'ext') stopEars();
  drawEar();
  bar.hidden = !n; if (!n) { closeSheet(); return; }
  bar.style.setProperty('--c', n.c);
  bar.replaceChildren(h('b', {}, state.tap ? tvIs() === 'computer' ? 'Click the computer once for sound' : 'Tap the iPad once for sound' : n.t), state.queue.length ? h('small', {}, `${state.queue.length} up next`) : '', icon(n.playing ? 'pause' : 'play', 20));
  if (!$('#sheet').hidden) drawSheet();
}
// A search box on Netflix, YouTube and so on is open: this phone becomes its keyboard.
let typing = '';
function drawTyping() {
  const t = state?.typing, i = $('#typed'), box = $('#typebox'), tip = $('#tip');
  box.hidden = !t; $('#reacts').hidden = !!t; tip.textContent = state?.secret === 'pin' ? `Type the PIN on the ${tvIs()}.` : state?.secret ? `Sign in on the ${tvIs()} itself. You only do it once.` : (state?.layer === 'ext' && mineSound() ? `${state.now?.s || 'This app'} keeps its sound on the ${tvIs()}. Couch can't move it.` : mineSound() ? '' : VOLNOTE[state?.volNote]) || ''; tip.hidden = !tip.textContent;
  if (t && typing !== t.ph) { typing = t.ph; i.value = t.v || ''; i.placeholder = t.ph; go('remote'); } else if (!t) { typing = ''; if (document.activeElement === i) i.blur(); }
}
$('#typed').oninput = () => send({ t: 'type', v: $('#typed').value });
$('#typebox').onsubmit = e => { e.preventDefault(); send({ t: 'type', v: $('#typed').value, done: 1 }); $('#typed').blur(); };
$('#nowbar').onclick = () => { $('#sheet').hidden = false; drawSheet(); };
const closeSheet = () => { $('#sheet').hidden = true; };
let scrub = false;
const range = h('input', { type: 'range', min: 0, max: 1000, 'aria-label': 'Position', onpointerdown: () => (scrub = true), oninput: () => paintTime(range.value / 1000), onchange: () => { scrub = false; cmd('seek', range.value / 1000 * state.now.dur); } });
const tA = h('span'), tB = h('span');
function paintTime(f) { const d = state?.now?.dur || 0; range.style.setProperty('--p', f * 100 + '%'); tA.textContent = clock(f * d); tB.textContent = clock(d); }
setInterval(() => { if ($('#sheet').hidden || scrub || !state?.now?.dur) return; const f = posNow() / state.now.dur; range.value = f * 1000; paintTime(f); }, 500);
function drawSheet() {
  const n = state.now, media = !['game', 'scene'].includes(n.k), ext = n.k === 'ext', item = find(n.id) || mine.find(m => m.id === n.id), saved = mine.some(m => m.id === n.id);
  if (scrub) return;
  $('#sheet').style.setProperty('--c', n.c);
  $('#sheet').replaceChildren(...[
    h('div.top', {}, h('button', { 'aria-label': 'Close', onclick: closeSheet }, icon('down', 28)), media && item && h('button', { 'aria-label': 'Save to my list', onclick: () => { buzz(); send({ t: 'save', item: { id: n.id } }); }, style: { color: saved ? '#ff5d5d' : '#f4f4f5' } }, icon('heart', 26))),
    h('div.art', {}, item?.art && webURL(item.art) && h('img', { src: item.art, alt: '' }), h('h1', {}, n.t), h('p', {}, n.s || '')),
    n.dur && n.seek !== false ? [range, h('div.times', {}, tA, tB)] : '',
    h('div.keys', {}, media ? [key('-10s', 'Back 10 seconds', () => cmd('rel', -10)), key(n.playing ? 'pause' : 'play', 'Play or pause', () => cmd('toggle'), '.hot'), key('+30s', 'Forward 30 seconds', () => cmd('rel', 30)), key('next', 'Next', () => cmd('next'))] : h('button', { style: { 'grid-column': '1/-1' }, onclick: () => cmd('stop') }, 'Turn it off')),
    media && !ext && h('h3', {}, state.queue.length ? 'Up next' : 'Nothing queued. Tap + on anything to line it up.'),
    media && h('div', {}, state.queue.map((q, i) => h('div.line', {}, h('button', {}, h('i.thumb', { style: { '--c': q.c } }), h('span', {}, h('b', {}, q.t))), h('button', { 'aria-label': 'Remove ' + q.t, onclick: () => send({ t: 'unqueue', i, id: q.id }) }, icon('x', 20)))))].flat().filter(Boolean));
  if (n.dur) paintTime(posNow() / n.dur);
}

// ---------- watch ----------
const play = item => {
  buzz(12);
  if (item.id === 'app:YouTube') { go('search'); hints(); return $('#q').focus(); }
  if (item.connect || item.id === 'app:Spotify' && !library.length) return spotify.connected() ? offerSpotify() : connectSpotify();
  if (item.id === 'app:Spotify') { shelf = 'music'; return go('watch'); }
  if (item.k === 'm3u') { send({ t: 'm3u', url: item.url }); return note('Adding those channels'); }
  send({ t: 'play', item: slim(item) }); note(item.k !== 'app' ? `Playing ${item.t}` : item.go && !state?.helper ? `${item.t} is on the TV` : state?.helper ? `Opening ${item.t}` : `Opening ${item.t}`); if (item.k === 'app') go('remote');
};
const slim = i => (find(i.id) || [...mine, ...sites].some(m => m.id === i.id) ? { id: i.id } : i);
const queue = item => { buzz(); send({ t: 'queue', item: slim(item) }); note(state?.now ? 'Added to up next' : `Playing ${item.t}`); };
const canQueue = i => !['app', 'game', 'scene', 'm3u'].includes(i.k);
let shelf = 'apps';
const mark = name => { const s = icon('x'); s.setAttribute('class', 'mark'); s.firstChild.setAttribute('d', LOGOS[name]); return s; };
function card(i) {
  const art = i.art && webURL(i.art), shape = i.round ? '.round' : i.square ? '.square' : i.k === 'app' ? '.app' : '', drawn = art || i.logo || i.k === 'game';
  return h('div.card' + shape + (dark(i.c) ? '' : '.lit'), { style: { '--c': i.c } },
    h('button', { 'aria-label': i.t, onclick: () => play(i) }, h('span.pic', {}, i.logo ? mark(i.logo) : i.k === 'game' ? icon(i.g, 44) : h('span.word', {}, i.t), art && h('img', { src: art, alt: '', loading: 'lazy', onerror: e => e.target.remove() })), h('span.cap', {}, drawn || i.k === 'app' ? i.t : i.s || '')),
    canQueue(i) && h('button.add', { 'aria-label': `Add ${i.t} to up next`, onclick: () => queue(i) }, icon('plus', 20)),
    i.id.startsWith('site:') && h('button.add', { 'aria-label': `Change ${i.t}`, onclick: () => siteSheet(i) }, icon('sketch', 19)));
}
// Add a website to Apps, or change one. The TV keeps the list, so every phone sees it.
let siteWait = null;
function siteSheet(old) {
  buzz(); const box = $('#addone'), put = (ph, val, more) => h('input', { placeholder: ph, value: val || '', 'aria-label': ph, autocomplete: 'off', autocapitalize: 'off', spellcheck: false, ...more });
  const url = put('example.com', old?.url, { inputMode: 'url', 'aria-label': 'Address' }), name = put('Optional', old?.t, { maxLength: 30, autocapitalize: 'words', 'aria-label': 'Name' }), bad = h('p.bad', { role: 'alert' });
  const tell = m => {
    if (state?.layer === 'ext') return void (bad.textContent = 'Press Home first, then try again.');
    clearTimeout(siteWait?.timer); siteWait = { text: m.gone ? 'Removed' : old ? 'Saved' : 'Added to Apps', url: m.gone ? '' : m.url, timer: setTimeout(() => { siteWait = null; note('No answer. Reload Couch on the big screen.'); }, 6000) };
    send({ t: 'site', was: old?.id, ...m }); box.hidden = true; box.className = '';
  };
  box.className = 'sheet'; box.hidden = false;
  box.replaceChildren(h('button.x', { 'aria-label': 'Close', onclick: () => { box.hidden = true; box.className = ''; } }, icon('x', 24)), h('h1', {}, old ? 'Change website' : 'Add a website'),
    h('form', { onsubmit: e => { e.preventDefault(); const w = website(url.value, name.value); if (!w) return void (bad.textContent = 'That is not a website address. Try something like example.com'); document.activeElement?.blur(); tell({ url: w.url, name: w.t }); } },
      h('label', {}, 'Address', url), h('label', {}, 'Name', name), bad, h('button.big', {}, old ? 'Save' : 'Add to Apps'), old && h('button.soft', { type: 'button', onclick: () => tell({ gone: true }) }, 'Remove from Apps')));
  if (!old) url.focus();
}
function siteDone() {
  if (!siteWait) return; const { text, url, timer } = siteWait; clearTimeout(timer); siteWait = null; note(text);
  const i = sites.findIndex(x => x.url === url); if (i >= 0 && tab === 'watch' && shelf === 'apps') { const el = [...$('#grid').querySelectorAll('.card')][3 + i]; for (const ms of [0, 60, 200]) setTimeout(() => el.scrollIntoView({ block: 'center' }), ms); } // cards only get their real height once they come into view
}
function drawWatch() {
  const all = [{ ...SHELVES[0], items: withSites(SHELVES[0].items, sites) }, ...(mine.length ? [{ id: 'mine', t: 'My list', items: mine }] : []), ...SHELVES.slice(1).map(r => (r.id === 'music' && library.length ? { ...r, items: library } : r))];
  if (!all.some(r => r.id === shelf)) shelf = 'apps';
  $('#chips').replaceChildren(...all.map(r => h('button' + (r.id === shelf ? '.on' : ''), { onclick: () => { shelf = r.id; drawWatch(); $('#tab-watch').scrollTop = 0; } }, r.t)));
  const row = all.find(r => r.id === shelf);
  $('#grid').className = row.items.every(i => i.round) ? 'three' : '';
  $('#grid').replaceChildren(...(row.id === 'apps' ? [h('button.soft.wide', { onclick: () => siteSheet() }, icon('plus', 20), 'Add a website')] : []), ...row.items.map(card));
}

// ---------- search ----------
$('#go').append(icon('search', 25));
function line(i) {
  const saved = mine.some(m => m.id === i.id);
  const heart = h('button' + (saved ? '.on' : ''), { 'aria-label': `Save ${i.t}`, onclick: () => { buzz(); heart.classList.toggle('on'); send({ t: 'save', item: slim(i) }); } }, icon('heart', 21));
  return h('div.line', {}, h('button', { onclick: () => play(i) }, i.art && webURL(i.art) ? h('img.thumb', { src: i.art, alt: '', loading: 'lazy' }) : h('i.thumb', { style: { '--c': i.c } }), h('span', {}, h('b', {}, i.t), h('small', {}, i.s || ''))), canQueue(i) && h('button', { 'aria-label': `Add ${i.t} to up next`, onclick: () => queue(i) }, icon('plus', 21)), heart);
}
// Without a search key, YouTube itself does the searching and the copied link comes back here.
function noKey(q) {
  return h('div.ytbox', {}, h('h3', {}, 'YouTube'), h('a.soft.lead', { href: '../youtube.html' }, 'Turn on YouTube search'), h('p', {}, 'Free, about 3 minutes, once. After that YouTube results show up right here.'),
    h('a.soft', { href: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q), target: '_blank', rel: 'noopener' }, q ? `Find “${q.slice(0, 24)}” in YouTube` : 'Find a video in YouTube'), h('p', {}, 'In YouTube tap Share, then Copy link. Come back and tap the button below.'), copied());
}
const copied = () => h('button.soft', { onclick: async () => {
  let t = ''; try { t = await navigator.clipboard.readText(); } catch { return note('Paste the link in the search box instead'); }
  const i = fromLink(t); if (!i || i.k === 'app') return note(i ? "That page can't play inside Couch" : 'No link copied yet'); play(i);
} }, 'Play the link I copied');
function hints() {
  $('#results').replaceChildren(...(state?.key ? [] : [noKey('')]), h('h3', {}, 'Search everything'), h('p', {}, 'Apps, channels, playlists, films and games.'), h('h3', {}, 'Or paste a link'), h('p', {}, 'YouTube, Spotify, Twitch, Vimeo, Internet Archive, or any video, music or .m3u8 link. In YouTube, tap Share, then Copy link.'));
}
let run = 0;
$('#find').onsubmit = e => { e.preventDefault(); $('#q').blur(); search($('#q').value.trim()); };
$('#q').oninput = () => { const i = fromLink($('#q').value); if (i) search($('#q').value); else if (!$('#q').value) hints(); };
async function search(q) {
  const me = ++run, box = $('#results'); if (!q) return hints();
  const linked = fromLink(q);
  if (linked) return box.replaceChildren(h('h3', {}, linked.k === 'm3u' ? 'Add this channel list' : 'Play this link'), line(linked));
  const low = q.toLowerCase(), found = [...new Map([...mine, ...sites, ...ROWS.flatMap(r => r.items)].filter(i => (i.t + ' ' + (i.s || '')).toLowerCase().includes(low)).map(i => [i.id, i])).values()];
  const section = (t, job) => { const s = h('div', {}, h('h3', {}, t), h('p', {}, 'Searching')); job.then(l => me === run && (l.length ? s.replaceChildren(h('h3', {}, t), ...l.map(line)) : s.remove())).catch(err => s.replaceChildren(h('h3', {}, t), h('p', {}, err.message === 'Failed to fetch' || err.name === 'TypeError' ? 'Not answering right now.' : err.message))); return s; };
  const yt = state?.key ? section('YouTube', youtube(q, state.key)) : noKey(q);
  const sp = spotify.connected() && section('Spotify', spotify.find(q));
  box.replaceChildren(...[found.length && h('div', {}, h('h3', {}, 'On the TV'), ...found.slice(0, 12).map(line)), sp, yt, section('Classic films', movies(q))].filter(Boolean));
}

// ---------- more ----------
let moreKey = '';
const set = (k, v) => { buzz(); send({ t: 'set', k, v }); };
function drawMore() {
  const s = state || {}, ms = Math.round(link?.rtt || 0), sig = JSON.stringify([link?.direct, spotify.connected(), s.sound, s.screens, trim, ears, s.helper, s.mark, s.addon, s.tvName, s.layer, s.saver, s.city, !!s.key, s.sleep, s.people]);
  if (sig === moreKey || $('#tab-more').contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; moreKey = sig;
  const seg = (opts, val, fn) => h('div.seg', {}, opts.map(([t, v]) => h('button' + (v === val ? '.on' : ''), { onclick: () => fn(v) }, t)));
  const field = (ph, val, k, done) => { const i = h('input', { placeholder: ph, value: val || '', autocomplete: 'off', 'aria-label': ph }); return h('form.with', { onsubmit: e => { e.preventDefault(); i.blur(); done ? done(i) : (set(k, i.value.trim()), note('Saved')); } }, i, h('button.soft', {}, 'Save')); };
  const pick = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { if (pick.files[0]) sendPhoto(pick.files[0]); pick.value = ''; } });
  const control = [
    h('h3', {}, s.helper && !s.addon && !s.mark ? 'App control' : 'Netflix and the other apps'), h('p', {}, s.addon ? 'On, but there is a newer Couch add-on for the computer.' : s.tvName === 'Computer' && (s.mark || !s.helper) ? 'Let Netflix and the other apps open full screen on the computer with this phone already in control. Set it up once.' : s.mark ? 'On. Pick an app here, tap the Couch bookmark on the iPad when it opens, and this phone takes over.' : s.helper ? 'On. This phone can drive Netflix and the other apps, and Home brings you back.' : 'Off. A one-time setup on the iPad lets this phone drive Netflix and the other apps.'), (s.mark || !s.helper || s.addon) && h('button.soft', { onclick: () => { cmd('setup'); note(`Look at the ${s.tvName === 'Computer' ? 'computer' : 'iPad'}`); } }, s.addon ? 'Update it' : s.tvName === 'Computer' ? 'Make it automatic' : 'Set it up on the iPad')];
  const todo = !s.helper || s.mark || s.addon; // not set up yet, or needs an update: then it comes first
  $('#tab-more').replaceChildren(...[
    h('div.duo', {}, h('button.soft', { onclick: () => pick.click() }, icon('photo', 22), 'Send a photo'), h('button.soft', { onclick: addPhone }, icon('plus', 20), 'Add a phone')), pick,
    todo && control,
    h('h3', {}, 'Spotify'), ...(spotify.connected() ? [h('p', {}, 'Connected. Your playlists are under Watch and on the TV. ' + (state?.tvName === 'Computer' ? spotify.canStream() ? 'Music comes out of the computer.' : 'Tap Disconnect, then connect again, to hear it on the computer.' : 'Music plays through the Spotify app on your phone, even with the screen off.')), h('div.duo', {}, h('button.soft', { onclick: chooseDevice }, 'Choose where'), h('button.soft', { onclick: async () => { if (player.cur) player.leave(); await Promise.race([player.job, new Promise(r => setTimeout(r, 2500))]); forgetSpotify(); note('Spotify disconnected'); } }, 'Disconnect')), h('div', { id: 'spdev' })]
      : [h('p', {}, 'Bring your own playlists and liked songs, and play whole songs. Needs Premium and a one-time setup.'), h('a.soft', { href: '../spotify.html' + (store.get('spId', '') ? '?go' : '') }, 'Connect Spotify')]),
    h('h3', {}, 'Where the sound comes out'), seg([[s.tvName || 'TV', 'tv'], ['This phone', id], ...(s.screens || []).map(x => [x.name, x.id])], s.sound || 'tv', v => { if (v === id) listen(true); else { ears = false; stopEars(); set('sound', v); } }), h('p', {}, `Netflix, Disney+ and other copy-protected apps always sound on the ${tvIs()}. For those, connect the ${tvIs()} to the car by Bluetooth or cable.`),
    s.sound === id && [h('p', {}, 'Voices not matching the lips? Nudge the sound.'), h('div.trim', {}, h('button.soft', { onclick: () => nudgeSound(.05) }, 'Earlier'), h('b', {}, trim ? `${trim > 0 ? '+' : '−'}${Math.abs(trim).toFixed(2)} s` : 'In step'), h('button.soft', { onclick: () => nudgeSound(-.05) }, 'Later'))],
    h('h3', {}, 'Second screen'), h('p', {}, (s.screens || []).length ? `Mirroring now: ${s.screens.map(x => x.name).join(', ')}` : 'Open this link on an iPad or another computer and it shows the same thing by itself.'), h('button.soft', { onclick: shareScreen }, 'Send the link'),
    !todo && control,
    h('h3', {}, 'Data saver'), seg([['On', true], ['Off', false]], s.saver, v => set('saver', v)), h('p', {}, 'On keeps video around 480p, which suits a hotspot. It applies to the next thing you play.'),
    h('h3', {}, 'Sleep timer'), seg([['Off', 0], ['15', 15], ['30', 30], ['60', 60], ['90', 90]], s.sleep ? -1 : 0, v => cmd('sleep', v)), s.sleep ? h('p', {}, `The TV sleeps at ${new Date(s.sleep).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`) : '',
    h('h3', {}, 'Weather on the TV'), h('p', {}, s.city ? `Showing ${s.city}. Clear it to follow the ${tvIs()} again.` : 'Follows you as you travel. Type a city only if you want a different one.'), field('City', s.city, 'city'),
    h('h3', {}, 'Add a channel list'), field('Link to an .m3u playlist', '', '', i => { const x = webURL(i.value.trim()); if (!x) return note('That is not a link'); send({ t: 'm3u', url: x }); i.value = ''; note('Adding those channels'); }),
    h('h3', {}, 'YouTube search'), h('p', {}, s.key ? 'On. Search any video from the Search tab.' : 'Off. Turn it on once to find and play YouTube videos inside Couch.'), h('a.soft', { href: '../youtube.html' }, s.key ? 'Change the key' : 'Turn on YouTube search'),
    h('h3', {}, 'Phones connected'), h('p', {}, (s.people || []).map(p => p.name).join(', ') || 'None yet'), h('p', {}, (link?.direct ? 'This phone has a direct link' : 'This phone goes through the internet, so games react a little later') + (ms ? `: ${ms} ms.` : '.')),
    h('button.soft', { onclick: () => { link?.close(); link = null; $('#app').hidden = true; $('#join').hidden = false; $('#join h1').textContent = 'Connect to your TV'; } }, 'Change name or TV'), h('p', {}, `Couch version ${VERSION}`)].flat(2).filter(Boolean));
}
// This phone can show the code itself, so nobody has to look for it on the TV.
function addPhone() {
  buzz(); const u = new URL('remote.html', location.href); u.search = '?tv=' + code; u.hash = '';
  const box = $('#addone'); box.hidden = false; box.className = '';
  box.replaceChildren(h('button.x', { 'aria-label': 'Close', onclick: () => (box.hidden = true) }, icon('x', 24)), h('h1', {}, 'Add a phone'), h('p', {}, "Point the other phone's camera at this."), drawQR(QR, u.href), h('p', {}, 'Or open Couch there and type'), h('b.code', {}, code),
    h('button.big', { onclick: async () => { try { if (navigator.share) return await navigator.share({ title: 'Couch remote', url: u.href }); } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(u.href); note('Link copied'); } catch { note('Type ' + code + ' on the other phone'); } } }, 'Send the link'));
}
$('#plus').append(icon('plus', 20)); $('#plus').onclick = addPhone;
function nudgeSound(d) { buzz(); trim = Math.round(Math.max(-1.5, Math.min(1.5, trim + d)) * 100) / 100; store.set('trim', trim); drawMore(); }
async function shareScreen() {
  const u = new URL('../', location.href); u.search = '?c=' + code; u.hash = '';
  try { if (navigator.share) return await navigator.share({ title: 'Couch, second screen', url: u.href }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(u.href); note('Link copied'); } catch { note('Open Couch there and type ' + code); }
}
const photoWait = new Map(); // photos on their way, until the TV says it has them
async function sendPhoto(file) {
  note('Sending');
  try {
    const url = URL.createObjectURL(file), im = new Image(); im.src = url; await im.decode();
    const max = link.direct ? 1400 : 900, k = Math.min(1, max / Math.max(im.width, im.height)), c = h('canvas', { width: Math.round(im.width * k), height: Math.round(im.height * k) });
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    let q = .8, data; do { data = c.toDataURL('image/jpeg', q).split(',')[1]; q -= .15; } while (data.length > 880000 && q > .2);
    const pid = rid(6), n = Math.ceil(data.length / 15000); let there = false; const got = new Promise(r => photoWait.set(pid, () => { there = true; r(); }));
    for (let go = 0; go < 4 && !there; go++) { // the signal may drop halfway: then send it again
      for (let i = 0; i < n && !there; i++) { send({ t: 'photo', id: pid, i, n, d: data.slice(i * 15000, (i + 1) * 15000) }); if (i % 8 === 7) await new Promise(r => setTimeout(r, 40)); }
      await Promise.race([got, new Promise(r => setTimeout(r, 5000))]);
    }
    photoWait.delete(pid); note(there ? 'Photo sent' : 'That photo did not get through. Try again');
  } catch { note('That photo could not be sent'); }
}

// ---------- game pads ----------
const calm = () => !ears && $('#gamepad').hidden; // a good moment to reload
let padStop = null, padSig = '';
const game = m => send({ t: 'g', ...m });
function throttle(fn) { let last = 0, wait, args; return (...a) => { args = a; const gap = link?.direct ? 16 : 45, now = performance.now(); if (now - last >= gap) { last = now; fn(...args); } else if (!wait) wait = setTimeout(() => { wait = null; last = performance.now(); fn(...args); }, gap - (now - last)); }; }
function showPad(p) {
  const box = $('#gamepad');
  if (!p) { padStop?.(); padStop = null; box.hidden = true; padSig = ''; box.replaceChildren(); return; }
  // A new hint should not wipe what someone is typing.
  if (p.type === 'guess' && padSig === 'guess' + p.turn) { $('.hint').textContent = p.hint; return; }
  if (p.type === 'draw' && padSig === 'draw' + p.turn) return;
  padStop?.(); padStop = null; padSig = p.type + (p.turn ?? '');
  document.activeElement?.blur(); closeSheet(); box.hidden = false;
  const body = h('div.body'); const wide = p.type === 'wait' || p.type === 'tap';
  box.replaceChildren(h('div.head', {}, h('h2', {}, wide ? '' : p.title), h('button', { 'aria-label': 'Leave the game', onclick: () => game({ b: 'exit' }) }, icon('x', 24))), body);
  PADS[p.type]?.(p, body);
}
const PADS = {
  wait(p, body) {
    body.append(h('div.wait' + (p.good ? '.good' : ''), {}, h('h1', {}, p.title), p.text && h('p', {}, p.text), (p.btn || []).map(b => h('button' + (b.id === 'again' ? '.big' : '.soft'), { onclick: () => { buzz(); game({ b: b.id }); } }, b.l))));
  },
  area(p, body) {
    const dot = h('div.dot'), s = h('div.surf', {}, dot); body.append(s);
    const put = (x, y) => link.quick({ t: 'g', x, y, c: Math.round(performance.now()) }); let r, rest; const out = throttle((x, y) => { put(x, y); clearTimeout(rest); rest = setTimeout(() => put(x, y), 110); }); // the last move counts, so it is sent twice
    const at = e => { r ||= s.getBoundingClientRect(); const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)); dot.style.transform = `translate(${x * r.width}px,${y * r.height}px)`; out(+x.toFixed(3), +y.toFixed(3)); };
    s.onpointerdown = e => { r = null; s.setPointerCapture(e.pointerId); at(e); }; s.onpointermove = e => { if (e.pressure || e.buttons) at(e); };
    requestAnimationFrame(() => { const b = s.getBoundingClientRect(); dot.style.transform = `translate(${b.width / 2}px,${b.height / 2}px)`; });
  },
  swipe(p, body) {
    const s = h('div.surf', { style: { '--me': p.color } }, h('p', {}, 'Swipe anywhere, as fast as you like')); body.append(s); let x, y, last;
    s.onpointerdown = e => { s.setPointerCapture(e.pointerId); x = e.clientX; y = e.clientY; last = null; };
    s.onpointermove = e => { if (x == null) return; const dx = e.clientX - x, dy = e.clientY - y; if (Math.hypot(dx, dy) < 22) return; const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'; x = e.clientX; y = e.clientY; if (d !== last) { last = d; buzz(); game({ d }); } };
    s.onpointerup = s.onpointercancel = () => (x = null);
  },
  stick(p, body) {
    const dot = h('div.dot'), s = h('div.surf', {}, dot, h('p', {}, 'Drag to drive')), f = h('button.fire', {}, p.fire); body.append(h('div.stick', {}, s, f));
    const out = throttle((x, y) => link.quick({ t: 'g', x, y })); let o = null; const put = (x, y) => (dot.style.transform = `translate(${x}px,${y}px)`);
    const mid = () => { const r = s.getBoundingClientRect(); put(r.width / 2, r.height / 2); }; requestAnimationFrame(mid);
    s.onpointerdown = e => { s.setPointerCapture(e.pointerId); const r = s.getBoundingClientRect(); o = { x: e.clientX, y: e.clientY, l: r.left, t: r.top }; put(e.clientX - r.left, e.clientY - r.top); };
    s.onpointermove = e => { if (!o) return; let x = (e.clientX - o.x) / 62, y = (e.clientY - o.y) / 62; const m = Math.max(1, Math.hypot(x, y)); x /= m; y /= m; put(o.x - o.l + x * 62, o.y - o.t + y * 62); out(+x.toFixed(2), +y.toFixed(2)); };
    s.onpointerup = s.onpointercancel = () => { o = null; out(0, 0); setTimeout(() => { if (!o) { link.quick({ t: 'g', x: 0, y: 0 }); } }, 90); mid(); };
    f.onpointerdown = e => { f.setPointerCapture(e.pointerId); f.classList.add('on'); buzz(14); game({ f: 1 }); }; f.onpointerup = f.onpointercancel = () => { f.classList.remove('on'); game({ f: 0 }); };
  },
  choice(p, body) { body.append(h('p', { style: { 'font-size': '18px', 'font-weight': '650' } }, p.text), h('div.opts', {}, p.opts.map((t, i) => h('button', { style: { background: ['#ff5d5d', '#4da3ff', '#ffc53d', '#3dd68c'][i] }, onclick: () => { buzz(14); game({ i, n: p.n }); } }, t)))); },
  guess(p, body) {
    const i = h('input', { placeholder: 'Type your guess', autocomplete: 'off', enterkeyhint: 'send', 'aria-label': 'Your guess' });
    body.append(h('div.hint', {}, p.hint), h('form.with', { onsubmit: e => { e.preventDefault(); if (i.value.trim()) { game({ w: i.value }); buzz(); } i.value = ''; } }, i, h('button.soft', {}, 'Guess')));
  },
  draw(p, body) {
    const INK = ['#0b0b0e', '#ff5d5d', '#ffc53d', '#3d8f5f', '#2f7fd1', '#e8669f', '#8a5a2b', '#ffffff']; let c = INK[0], w = 6, pts = [], fresh = false, last, strokes = [];
    const cv = h('canvas.draw'), g = cv.getContext('2d'); const flush = throttle(() => { if (pts.length) { game({ p: pts, c, w, new: fresh || undefined }); pts = []; fresh = false; } });
    const inks = h('div.inks', {}, INK.map((k, n) => h('button' + (n ? '' : '.on'), { 'aria-label': n === 7 ? 'Eraser' : 'Colour ' + (n + 1), style: { '--c': k }, onclick: e => { c = k; w = n === 7 ? 34 : 6; inks.querySelector('.on')?.classList.remove('on'); e.currentTarget.classList.add('on'); } })));
    body.append(cv, inks, h('div.trio', {}, h('button.soft', { onclick: () => { strokes.pop(); game({ x: 'undo' }); redraw(); } }, 'Undo'), h('button.soft', { onclick: () => { strokes = []; game({ x: 'clear' }); redraw(); } }, 'Clear'), h('button.soft', { onclick: () => game({ x: 'skip' }) }, 'New word')));
    const size = () => { const r = cv.getBoundingClientRect(); cv.width = r.width * 2; cv.height = r.height * 2; redraw(); }; requestAnimationFrame(size);
    const seg = (a, b, k, t) => { const s = cv.height; g.strokeStyle = k; g.lineWidth = t * s / 500; g.lineCap = 'round'; g.beginPath(); g.moveTo(a[0] * s, a[1] * s); g.lineTo(b[0] * s, b[1] * s + .01); g.stroke(); };
    function redraw() { g.clearRect(0, 0, cv.width, cv.height); for (const s of strokes) s.p.forEach((q, i) => seg(s.p[Math.max(0, i - 1)], q, s.c, s.w)); }
    let r; const at = e => [+((e.clientX - r.left) / r.height).toFixed(3), +((e.clientY - r.top) / r.height).toFixed(3)];
    cv.onpointerdown = e => { if (pts.length) { game({ p: pts, c, w, new: fresh || undefined }); pts = []; } r = cv.getBoundingClientRect(); cv.setPointerCapture(e.pointerId); last = at(e); fresh = true; pts.push(last); strokes.push({ c, w, p: [last] }); seg(last, last, c, w); flush(); };
    cv.onpointermove = e => { if (!last) return; const q = at(e); seg(last, q, c, w); last = q; pts.push(q); strokes.at(-1).p.push(q); flush(); }; cv.onpointerup = cv.onpointercancel = () => (last = null);
  },
  cols(p, body) { body.append(h('p', {}, p.on ? 'Pick a column' : ' '), h('div.cols', { style: { '--me': p.color } }, p.full.map((full, col) => h('button', { disabled: full || !p.on, 'aria-label': 'Column ' + (col + 1), onclick: () => { buzz(14); game({ col, move: p.move }); } }, col + 1)))); },
  tap(p, body) { const b = h('button.tapall', { onpointerdown: e => { buzz(18); game({ tap: 1, x: e.clientX / innerWidth }); } }, p.title); body.append(b); },
};

go('remote');
if (code.length === 6 && name) connect(); else $('#join').hidden = false;
keepUp(calm); // also while something plays, just not in the middle of a game or as the speaker
