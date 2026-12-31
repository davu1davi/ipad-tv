import { $, h, icon, store, clock, dark, webURL } from './ui.js';
import { ROWS, find, movies, stations, youtube, fromLink } from './catalog.js';
import { RemoteLink, rid, cleanCode } from './link.js';

let link, state = null, mine = [], me = { color: '#5bb8f2' }, stateAt = 0;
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
  $('#join').hidden = true; $('#app').hidden = false; $('#me').textContent = name; status('connecting');
  const l = link = new RemoteLink(code, id, { name }, { state: s => link === l && status(s), message: m => link === l && hear(m), rtt: () => {} });
}
let lostTimer;
function status(s) {
  const [text, color] = { connecting: ['Looking for the TV', '#ffb930'], relay: ['Connected', '#6fdcb8'], direct: ['Connected, direct', '#6fdcb8'], lost: ['TV not answering', '#ff5a3c'] }[s];
  $('#status').textContent = text; $('#status').style.setProperty('--s', color);
  clearTimeout(lostTimer); if (s === 'connecting') lostTimer = setTimeout(() => note('Is Couch TV open on the iPad? Check the code too.'), 12000);
  if (s === 'lost') { showPad(null); }
}
function hear(m) {
  if (m.t === 'you') { me = m; document.documentElement.style.setProperty('--me', m.color); }
  else if (m.t === 'state') { state = m; stateAt = Date.now(); drawNow(); if (tab === 'more') drawMore(); else moreKey = ''; }
  else if (m.t === 'mine') { mine = m.items; if (tab === 'watch') drawWatch(); }
  else if (m.t === 'pad') showPad(m.pad);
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
const key = (i, label, fn, cls = '') => h('button' + cls, { 'aria-label': label, onclick: fn }, i.length < 5 && /^[-+]/.test(i) ? i : icon(i, 27));
const playKey = key('play', 'Play or pause', () => cmd('toggle'), '.hot');
const volDown = key('-', 'Volume down', () => cmd('vol', -8), '.half'), volUp = key('+', 'Volume up', () => cmd('vol', 8), '.half');
volDown.replaceChildren('Vol −'); volUp.replaceChildren('Vol +');
$('#keys').append(
  key('back', 'Back', () => { buzz(); send({ t: 'key', k: 'back' }); }), key('home', 'Home', () => { buzz(); send({ t: 'key', k: 'home' }); }), key('mute', 'Mute', () => cmd('mute')), key('next', 'Next', () => cmd('next')),
  key('-10s', 'Back 10 seconds', () => cmd('rel', -10)), playKey, key('+30s', 'Forward 30 seconds', () => cmd('rel', 30)), key('stop', 'Stop', () => cmd('stop')), volDown, volUp);
$('#reacts').append(...['😂', '❤️', '🔥', '😱', '👏', '🍿'].map(e => h('button', { 'aria-label': 'Send ' + e, onclick: () => { buzz(); send({ t: 'react', e }); } }, e)));

// ---------- now playing ----------
const posNow = () => (state?.now?.dur ? Math.min(state.now.dur, state.now.pos + (state.now.playing ? (Date.now() - stateAt) / 1000 : 0)) : 0);
function drawNow() {
  const n = state?.now, bar = $('#nowbar');
  playKey.replaceChildren(icon(n?.playing ? 'pause' : 'play', 27));
  const noVol = state?.vol == null; volDown.hidden = volUp.hidden = noVol;
  bar.hidden = !n; if (!n) { closeSheet(); return; }
  bar.className = dark(n.c) ? '' : 'lit'; bar.style.setProperty('--c', n.c);
  bar.replaceChildren(icon(n.playing ? 'play' : 'pause', 20), h('b', {}, state.tap ? 'Tap the TV once for sound' : n.t), state.queue.length ? h('small', {}, `${state.queue.length} up next`) : '');
  if (!$('#sheet').hidden) drawSheet();
}
$('#nowbar').onclick = () => { $('#sheet').hidden = false; drawSheet(); };
const closeSheet = () => { $('#sheet').hidden = true; };
let scrub = false;
const range = h('input', { type: 'range', min: 0, max: 1000, 'aria-label': 'Position', onpointerdown: () => (scrub = true), oninput: () => paintTime(range.value / 1000), onchange: () => { scrub = false; cmd('seek', range.value / 1000 * state.now.dur); } });
const tA = h('span'), tB = h('span');
function paintTime(f) { const d = state?.now?.dur || 0; range.style.setProperty('--p', f * 100 + '%'); tA.textContent = clock(f * d); tB.textContent = clock(d); }
setInterval(() => { if ($('#sheet').hidden || scrub || !state?.now?.dur) return; const f = posNow() / state.now.dur; range.value = f * 1000; paintTime(f); }, 500);
function drawSheet() {
  const n = state.now, media = !['game', 'scene'].includes(n.k), item = find(n.id) || mine.find(m => m.id === n.id), saved = mine.some(m => m.id === n.id);
  if (scrub) return;
  $('#sheet').replaceChildren(...[
    h('div.top', {}, h('button', { 'aria-label': 'Close', onclick: closeSheet }, icon('down', 28)), media && item && h('button', { 'aria-label': 'Save to my list', onclick: () => { buzz(); send({ t: 'save', item: { id: n.id } }); }, style: { color: saved ? '#ff5a3c' : '' } }, icon('heart', 26))),
    h('div.art' + (dark(n.c) ? '' : '.lit'), { style: { '--c': n.c } }, h('h1', {}, n.t), h('p', {}, n.s || '')),
    n.dur ? [range, h('div.times', {}, tA, tB)] : '',
    h('div.keys', {}, media ? [key('-10s', 'Back 10 seconds', () => cmd('rel', -10)), key(n.playing ? 'pause' : 'play', 'Play or pause', () => cmd('toggle'), '.hot'), key('+30s', 'Forward 30 seconds', () => cmd('rel', 30)), key('next', 'Next', () => cmd('next'))] : h('button', { style: { 'grid-column': '1/-1' }, onclick: () => cmd('stop') }, 'Turn it off')),
    media && h('h3', {}, state.queue.length ? 'Up next' : 'Nothing queued. Tap + on anything to line it up.'),
    media && h('div', {}, state.queue.map((q, i) => h('div.line', {}, h('button', {}, h('i.thumb', { style: { '--c': q.c } }), h('span', {}, h('b', {}, q.t))), h('button', { 'aria-label': 'Remove ' + q.t, onclick: () => send({ t: 'unqueue', i, id: q.id }) }, icon('x', 20)))))].flat().filter(Boolean));
  if (n.dur) paintTime(posNow() / n.dur);
}

// ---------- watch ----------
const play = item => {
  buzz(12);
  if (item.k === 'm3u') { send({ t: 'm3u', url: item.url }); return note('Adding those channels'); }
  send({ t: 'play', item: slim(item) }); note(item.k === 'app' ? `Tap the TV once to open ${item.t}` : `Playing ${item.t}`);
};
const slim = i => (find(i.id) || mine.some(m => m.id === i.id) ? { id: i.id } : i);
const queue = item => { buzz(); send({ t: 'queue', item: slim(item) }); note(state?.now ? 'Added to up next' : `Playing ${item.t}`); };
const canQueue = i => !['app', 'game', 'scene', 'm3u'].includes(i.k);
let shelf = 'live';
function card(i) {
  return h('div.card' + (dark(i.c) ? '' : '.lit'), { style: { '--c': i.c } }, h('button', { onclick: () => play(i) }, h('b', {}, i.t), h('small', {}, i.s || '')), canQueue(i) && h('button.add', { 'aria-label': `Add ${i.t} to up next`, onclick: () => queue(i) }, icon('plus', 21)));
}
function drawWatch() {
  const all = [...(mine.length ? [{ id: 'mine', t: 'My list', items: mine }] : []), ...ROWS];
  if (!all.some(r => r.id === shelf)) shelf = 'live';
  $('#chips').replaceChildren(...all.map(r => h('button' + (r.id === shelf ? '.on' : ''), { onclick: () => { shelf = r.id; drawWatch(); $('#tab-watch').scrollTop = 0; } }, r.t)));
  const row = all.find(r => r.id === shelf);
  $('#grid').replaceChildren(...row.items.map(card));
}

// ---------- search ----------
$('#go').append(icon('search', 25));
function line(i) {
  const saved = mine.some(m => m.id === i.id);
  const heart = h('button' + (saved ? '.on' : ''), { 'aria-label': `Save ${i.t}`, onclick: () => { buzz(); heart.classList.toggle('on'); send({ t: 'save', item: slim(i) }); } }, icon('heart', 21));
  return h('div.line', {}, h('button', { onclick: () => play(i) }, i.art && webURL(i.art) ? h('img.thumb', { src: i.art, alt: '', loading: 'lazy' }) : h('i.thumb', { style: { '--c': i.c } }), h('span', {}, h('b', {}, i.t), h('small', {}, i.s || ''))), canQueue(i) && h('button', { 'aria-label': `Add ${i.t} to up next`, onclick: () => queue(i) }, icon('plus', 21)), heart);
}
function hints() {
  $('#results').replaceChildren(h('h3', {}, 'Search everything'), h('p', {}, 'Channels, apps, games, free films and thousands of radio stations.'), h('h3', {}, 'Or paste a link'), h('p', {}, 'YouTube, Twitch, Vimeo, Internet Archive, or any video, music or .m3u8 link. In YouTube, tap Share, then Copy link.'));
}
let run = 0;
$('#find').onsubmit = e => { e.preventDefault(); $('#q').blur(); search($('#q').value.trim()); };
$('#q').oninput = () => { const i = fromLink($('#q').value); if (i) search($('#q').value); else if (!$('#q').value) hints(); };
async function search(q) {
  const me = ++run, box = $('#results'); if (!q) return hints();
  const linked = fromLink(q);
  if (linked) return box.replaceChildren(h('h3', {}, linked.k === 'm3u' ? 'Add this channel list' : 'Play this link'), line(linked));
  const low = q.toLowerCase(), found = [...new Map([...mine, ...ROWS.flatMap(r => r.items)].filter(i => (i.t + ' ' + (i.s || '')).toLowerCase().includes(low)).map(i => [i.id, i])).values()];
  const section = (t, job) => { const s = h('div', {}, h('h3', {}, t), h('p', {}, 'Searching')); job.then(l => me === run && (l.length ? s.replaceChildren(h('h3', {}, t), ...l.map(line)) : s.remove())).catch(err => s.replaceChildren(h('h3', {}, t), h('p', {}, err.message === 'Failed to fetch' || err.name === 'TypeError' ? 'Not answering right now.' : err.message))); return s; };
  const yt = state?.key ? section('YouTube', youtube(q, state.key)) : h('div', {}, h('h3', {}, 'YouTube'), h('a.soft', { href: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q), target: '_blank', rel: 'noopener' }, `Search YouTube for “${q}”`), h('p', {}, 'Then Share, Copy link, and paste it here. To see YouTube results in this list, add a free key under More.'));
  box.replaceChildren(...[found.length && h('div', {}, h('h3', {}, 'On the TV'), ...found.slice(0, 12).map(line)), yt, section('Free movies', movies(q)), section('Radio stations', stations(q))].filter(Boolean));
}

// ---------- more ----------
let moreKey = '';
const set = (k, v) => { buzz(); send({ t: 'set', k, v }); };
function drawMore() {
  const s = state || {}, sig = JSON.stringify([s.saver, s.city, !!s.key, s.sleep, s.people]);
  if (sig === moreKey || $('#tab-more').contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; moreKey = sig;
  const seg = (opts, val, fn) => h('div.seg', {}, opts.map(([t, v]) => h('button' + (v === val ? '.on' : ''), { onclick: () => fn(v) }, t)));
  const field = (ph, val, k, done) => { const i = h('input', { placeholder: ph, value: val || '', autocomplete: 'off', 'aria-label': ph }); return h('form.with', { onsubmit: e => { e.preventDefault(); i.blur(); done ? done(i) : (set(k, i.value.trim()), note('Saved')); } }, i, h('button.soft', {}, 'Save')); };
  const pick = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { if (pick.files[0]) sendPhoto(pick.files[0]); pick.value = ''; } });
  $('#tab-more').replaceChildren(
    h('div.duo', {}, h('button.soft', { onclick: () => pick.click() }, icon('photo', 22), 'Send a photo'), h('button.soft', { onclick: () => cmd('pair') }, icon('plus', 20), 'Add a phone')), pick,
    h('h3', {}, 'Data saver'), seg([['On', true], ['Off', false]], s.saver, v => set('saver', v)), h('p', {}, 'On keeps video around 480p, which suits a hotspot. It applies to the next thing you play.'),
    h('h3', {}, 'Sleep timer'), seg([['Off', 0], ['15', 15], ['30', 30], ['60', 60], ['90', 90]], s.sleep ? -1 : 0, v => cmd('sleep', v)), s.sleep ? h('p', {}, `The TV sleeps at ${new Date(s.sleep).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`) : '',
    h('h3', {}, 'Weather on the TV'), field('Your city', s.city, 'city'),
    h('h3', {}, 'Add a channel list'), field('Link to an .m3u playlist', '', '', i => { const x = webURL(i.value.trim()); if (!x) return note('That is not a link'); send({ t: 'm3u', url: x }); i.value = ''; note('Adding those channels'); }),
    h('h3', {}, 'YouTube search key'), field(s.key ? 'A key is saved' : 'YouTube Data API key', '', 'ytKey'), h('p', {}, 'Optional and free from Google Cloud. It turns on YouTube results inside Search.'),
    h('h3', {}, 'Phones connected'), h('p', {}, (s.people || []).map(p => p.name).join(', ') || 'None yet'),
    h('button.soft', { onclick: () => { link?.close(); link = null; $('#app').hidden = true; $('#join').hidden = false; $('#join h1').textContent = 'Couch remote'; } }, 'Change name or TV'));
}
async function sendPhoto(file) {
  note('Sending');
  try {
    const url = URL.createObjectURL(file), im = new Image(); im.src = url; await im.decode();
    const max = link.direct ? 1400 : 900, k = Math.min(1, max / Math.max(im.width, im.height)), c = h('canvas', { width: Math.round(im.width * k), height: Math.round(im.height * k) });
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    let q = .8, data; do { data = c.toDataURL('image/jpeg', q).split(',')[1]; q -= .15; } while (data.length > 880000 && q > .2);
    const pid = rid(6), n = Math.ceil(data.length / 15000); for (let i = 0; i < n; i++) { send({ t: 'photo', id: pid, i, n, d: data.slice(i * 15000, (i + 1) * 15000) }); if (i % 8 === 7) await new Promise(r => setTimeout(r, 40)); }
    note('Photo sent');
  } catch { note('That photo could not be sent'); }
}

// ---------- game pads ----------
let padStop = null, padSig = '';
const game = m => send({ t: 'g', ...m });
function throttle(fn) { let last = 0, wait, args; return (...a) => { args = a; const gap = link?.direct ? 24 : 66, now = performance.now(); if (now - last >= gap) { last = now; fn(...args); } else if (!wait) wait = setTimeout(() => { wait = null; last = performance.now(); fn(...args); }, gap - (now - last)); }; }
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
    const out = throttle((x, y) => link.quick({ t: 'g', x, y })); let r;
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
  choice(p, body) { body.append(h('p', { style: { 'font-size': '18px', 'font-weight': '650' } }, p.text), h('div.opts', {}, p.opts.map((t, i) => h('button', { style: { background: ['#ff5a3c', '#5bb8f2', '#ffb930', '#6fdcb8'][i] }, onclick: () => { buzz(14); game({ i, n: p.n }); } }, t)))); },
  guess(p, body) {
    const i = h('input', { placeholder: 'Type your guess', autocomplete: 'off', enterkeyhint: 'send', 'aria-label': 'Your guess' });
    body.append(h('div.hint', {}, p.hint), h('form.with', { onsubmit: e => { e.preventDefault(); if (i.value.trim()) { game({ w: i.value }); buzz(); } i.value = ''; } }, i, h('button.soft', {}, 'Guess')));
  },
  draw(p, body) {
    const INK = ['#0b2528', '#ff5a3c', '#ffb930', '#3d8f5f', '#2f7fd1', '#e8669f', '#8a5a2b', '#fffaf0']; let c = INK[0], w = 6, pts = [], fresh = false, last, strokes = [];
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
  tap(p, body) { const b = h('button.tapall', { onpointerdown: e => { buzz(18); game({ tap: 1, x: e.clientX / innerWidth }); } }, p.title); body.append(b); },
};

go('remote');
if (code.length === 6 && name) connect(); else $('#join').hidden = false;
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
