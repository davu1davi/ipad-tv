// Small shared helpers. Text always goes in as text, never as HTML.
export const $ = s => document.querySelector(s);
export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b);
    else if (k in el && k !== 'list') el[k] = v; else el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter(k => k != null && k !== false));
  return el;
}
const paths = {
  play: 'M7 4.5v15l12-7.5z', pause: 'M6 4.5h4v15H6zM14 4.5h4v15h-4z', next: 'M5 5v14l9-7zM16 5h3v14h-3z',
  stop: 'M5.5 5.5h13v13h-13z', plus: 'M10.6 4h2.8v6.6H20v2.8h-6.6V20h-2.8v-6.6H4v-2.8h6.6z',
  heart: 'M12 20.5S3 15 3 8.8A4.8 4.8 0 0 1 12 6.500 4.800 4.800 0 0 1 21 8.800C21 15 12 20.500 12 20.500z',
  x: 'M6 4.200 12 10.200l6-6L19.800 6l-6 6 6 6-1.800 1.800-6-6-6 6L4.200 18l6-6-6-6z',
  back: 'M10.500 5 3.500 12l7 7 1.900-1.900-3.700-3.700H20.500v-2.800H8.700l3.700-3.700z',
  home: 'M12 3.500 3 11.300l1.700 1.900L6 12.100V20h4.500v-5h3v5H18v-7.900l1.300 1.100L21 11.300z',
  mute: 'M4 9v6h4l5 4.500v-15L8 9zM15.500 9.700l1.300-1.300 2 2 2-2 1.300 1.300-2 2.100 2 2.100-1.300 1.300-2-2-2 2-1.300-1.300 2-2.100z',
  sound: 'M4 9v6h4l5 4.500v-15L8 9zM15.500 8a5 5 0 0 1 0 8zM15.500 4.200a8.200 8.200 0 0 1 0 15.600v-1.900a6.300 6.300 0 0 0 0-11.800z',
  up: 'M12 7 4.500 14.500l1.900 1.900L12 10.800l5.600 5.600 1.900-1.900z', down: 'M12 17 4.500 9.500l1.900-1.900L12 13.200l5.600-5.600 1.900 1.900z',
  left: 'M7 12l7.500-7.500 1.900 1.900L10.800 12l5.600 5.600-1.900 1.900z', right: 'M17 12 9.500 4.500 7.600 6.400 13.200 12l-5.600 5.600 1.900 1.900z',
  remote: 'M8 2.500h8a1.500 1.500 0 0 1 1.500 1.500v16a1.500 1.500 0 0 1-1.500 1.500H8A1.500 1.500 0 0 1 6.500 20V4A1.500 1.500 0 0 1 8 2.500zM12 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM9 14v2h2v-2zM13 14v2h2v-2zM9 17.500v2h2v-2zM13 17.500v2h2v-2z',
  tv: 'M3 4.500h18v12.500H3zM5.300 6.800v7.900h13.400V6.800zM8 18.500h8v2H8z',
  search: 'M10.500 3.500a7 7 0 1 0 4.300 12.500l4.600 4.600 1.700-1.700-4.600-4.600A7 7 0 0 0 10.500 3.500zm0 2.400a4.600 4.600 0 1 1 0 9.200 4.600 4.600 0 0 1 0-9.200z',
  game: 'M7 7h10a5 5 0 0 1 4.900 6l-.700 3.400a2.700 2.700 0 0 1-4.800 1L15 15.500H9l-1.400 1.900a2.700 2.700 0 0 1-4.800-1L2.100 13A5 5 0 0 1 7 7zm-.500 2.500V11H5v1.800h1.500v1.500h1.800v-1.500h1.500V11H8.300V9.500zM15 9.700a1.200 1.200 0 1 0 0 2.400 1.200 1.200 0 0 0 0-2.400zm2.500 2.300a1.200 1.200 0 1 0 0 2.400 1.200 1.200 0 0 0 0-2.400z',
  more: 'M4 6h10v2.400H4zM18 5h2v4.400h-2zM4 11h3v2.400H4zM10 10h2v4.400h-2zM14.500 11H20v2.400h-5.500zM4 16h8v2.400H4zM15.500 15h2v4.400h-2z',
  keys: 'M2.500 6h19v12h-19zM4.300 7.800v8.400h15.400V7.800zM6 9.500h1.800v1.800H6zM9.300 9.500h1.800v1.800H9.300zM12.700 9.500h1.800v1.800h-1.800zM16.100 9.500h1.800v1.800h-1.800zM7.500 13h9v1.700h-9z',
  hockey: 'M9 4a5 5 0 1 0 0 10A5 5 0 0 0 9 4zm0 1.400a3.600 3.600 0 1 1 0 7.200 3.600 3.600 0 0 1 0-7.200zm0 2.100a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zM17 14.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z',
  trails: 'M3 6h9.700v5H20v1.400h-8.700v-5H3zM21 17H8.300v-4.500H4v-1.400h5.700v4.500H21zM20.500 10.300a1.400 1.400 0 1 1 0 2.800 1.400 1.400 0 0 1 0-2.800z',
  tanks: 'M4 6h10v2.500h7v1.400h-7V16H4zm1.400 1.400v7.200h7.200V7.400zM3 17.500h12V19H3zM3 3.500h12V5H3zM9 9.300a1.700 1.700 0 1 1 0 3.400 1.700 1.700 0 0 1 0-3.400z',
  quiz: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 1.400a7.600 7.600 0 1 1 0 15.200 7.600 7.600 0 0 1 0-15.200zM12 7a3.200 3.200 0 0 0-3.200 3.100h1.500A1.700 1.700 0 1 1 12 11.800h-.750v2.200h1.500v-.900A3.200 3.200 0 0 0 12 7zm-.900 8.300h1.800v1.800h-1.800z',
  race: 'M4 3h1.600v18H4zM6.500 4h3.500v3.500H6.500zM13.500 4H17v3.500h-3.500zM10 7.500h3.500V11H10zM17 7.500h3.500V11H17zM6.500 11H10v3.500H6.500zM13.500 11H17v3.500h-3.500z',
  jump: 'M3 18.500h18V20H3zM14.500 12.500h4v5h-4zM4.500 5.500h5.500V11H4.500zM11.300 4.700h3.800v3.800h-1.500V7.300l-1.600 1.600-1.100-1.100 1.600-1.600h-1.200z',
  bricks: 'M3 4h5.300v3H3zM9.300 4h5.400v3H9.300zM15.700 4H21v3h-5.300zM3 8h2.500v3H3zM6.500 8h5v3h-5zM12.500 8h5v3h-5zM7 18.500h10v2H7zM10.4 15a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0z',
  four: 'M3.8 18a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0zM8.8 13a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0zM13.8 8a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0zM18.599999999999998 3.8a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0zM10 18a1 1 0 1 0 2 0a1 1 0 1 0 -2 0zM15 18a1 1 0 1 0 2 0a1 1 0 1 0 -2 0zM15 13a1 1 0 1 0 2 0a1 1 0 1 0 -2 0z',
  words: 'M3 8h5v6H3zM9.500 5h5v6h-5zM16 9h5v6h-5zM3 18h18v1.600H3z',
  rather: 'M3 5h8v14H3zM13 5h8v1.500h-8zM13 17.500h8V19h-8zM13 6.500h1.500v11H13zM19.500 6.500H21v11h-1.500z',
  sketch: 'M16.700 3.300 20.700 7.300 9 19l-5.300 1.300L5 15zM16.700 5.300 6.300 15.700l-.700 2.700 2.700-.700L18.700 7.300z',
  full: 'M4 4h6v2H6v4H4zM14 4h6v6h-2V6h-4zM4 14h2v4h4v2H4zM18 14h2v6h-6v-2h4z',
  photo: 'M3 5h18v14H3zM5.200 7.200v7.200l3.600-3.600 3.900 3.900 2.600-2.600 3.500 3.500V7.200zM15.500 8.300a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3z',
};
export function icon(name, size = 24) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', paths[name]); p.setAttribute('fill', 'currentColor'); p.setAttribute('fill-rule', 'evenodd');
  s.append(p); return s;
}
// A code to scan, drawn as one shape. QR is the library from vendor/qr.mjs.
export function drawQR(QR, text) {
  const q = QR(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path');
  for (const [k, v] of [['viewBox', `0 0 ${n} ${n}`], ['class', 'qr'], ['shape-rendering', 'crispEdges'], ['role', 'img'], ['aria-label', 'Code to connect a phone']]) s.setAttribute(k, v);
  p.setAttribute('d', d); s.append(p); return s;
}
export const VERSION = 37;
export const ADDON = '1.11.0'; // the newest Chrome add-on, see helper/build.mjs
export const addonNews = () => { const d = document.documentElement.dataset; return d.couchOld ? 'twice' : d.couchFull && d.couchVersion !== ADDON ? 'old' : ''; };
// Keep up with new releases: look on opening, when the page comes back into view, and now and then while idle.
export function keepUp(idle = () => true) {
  if (!('serviceWorker' in navigator) || !(location.protocol === 'https:' || /swtest/.test(location.search))) return;
  navigator.serviceWorker.addEventListener('message', e => e.data === 'reload' && location.reload());
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => { const look = () => document.visibilityState === 'visible' && idle() && r.update().catch(() => {}); document.addEventListener('visibilitychange', look); setInterval(look, 3e5); }).catch(() => {});
}
// The other side runs a newer Couch: fetch it now. The service worker reloads this page once it has everything.
let asked = -1e9;
export function catchUp() { if (performance.now() - asked < 20000) return false; asked = performance.now(); navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {}); return true; }
export const store = {
  get(k, d) { try { const v = localStorage.getItem('couch.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('couch.' + k, JSON.stringify(v)); } catch {} },
};
export const clock = s => { s = Math.max(0, Math.floor(s || 0)); const m = Math.floor(s / 60) % 60, o = Math.floor(s / 3600), x = String(s % 60).padStart(2, '0'); return o ? `${o}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
export const dark = c => { const n = parseInt(c.slice(1), 16); return (n >> 16) * .3 + ((n >> 8) & 255) * .59 + (n & 255) * .11 < 150; };
export const PLAYER_COLORS = ['#ff5d5d', '#4da3ff', '#ffc53d', '#3dd68c', '#f076c0', '#a78bfa', '#5ad7d7', '#f4f4f5'];
export const webURL = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };
