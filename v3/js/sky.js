// The weather where the iPad is right now, and how to draw it.
// Location is rounded to about a kilometre before it is sent to the weather and place-name services, and never goes anywhere else.
import { store } from './ui.js';

const KIND = c => (c === 0 || c === 1 ? 'clear' : c === 2 ? 'partly' : c === 3 ? 'cloud' : c < 50 ? 'fog' : c < 70 ? 'rain' : c < 80 ? 'snow' : c < 83 ? 'rain' : c < 90 ? 'snow' : 'storm');
export const WORDS = (c, day) => (c === 0 || c === 1 ? (day ? 'Sunny' : 'Clear') : c === 2 ? 'Partly cloudy' : c === 3 ? 'Cloudy' : c < 50 ? 'Fog' : c < 60 ? 'Drizzle' : c < 70 ? 'Rain' : c < 80 ? 'Snow' : c < 83 ? 'Showers' : c < 90 ? 'Snow showers' : 'Thunderstorms');
export let sky = store.get('sky2', null); // {at, lat, lon, place, temp, feels, code, day, wind, rise, set, hours, us}
if (sky && Date.now() - sky.at > 3 * 36e5) sky = null;

const km = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lon - b.lon) * 111 * Math.cos(a.lat * Math.PI / 180));
const json = async u => { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.json(); };
let spot = null, watching = false, busy = false, city = '', tell = () => {}, warned = {};

export function follow(cityName, on) { // cityName: only when someone typed one; otherwise the iPad's own location
  tell = on; city = cityName; spot = null;
  if (city) return refresh(true);
  if (watching || !navigator.geolocation) return sky && tell('new', sky);
  watching = true;
  navigator.geolocation.watchPosition(p => {
    spot = { lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2) };
    if (!city) refresh();
  }, e => { if (e.code === 1) { watching = false; tell('denied'); } }, { enableHighAccuracy: false, maximumAge: 120000, timeout: 30000 });
}
export async function refresh(force) {
  if (busy) return; busy = true;
  try {
    let at = spot, place, us, named = true;
    if (city) {
      const g = (await json('https://geocoding-api.open-meteo.com/v1/search?count=1&name=' + encodeURIComponent(city))).results?.[0];
      if (!g) return tell('missing', city);
      at = { lat: g.latitude, lon: g.longitude }; place = g.name; us = g.country_code === 'US';
    }
    if (!at) return;
    // Ask again every ten minutes, or sooner once we have driven a few kilometres.
    if (!force && sky && Date.now() - sky.at < 6e5 && km(sky, at) < 4) return;
    if (!place) {
      try { const g = await json(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${at.lat}&longitude=${at.lon}&localityLanguage=en`); place = g.city || g.locality || g.principalSubdivision; us = g.countryCode === 'US'; } catch { named = false; place = sky && km(sky, at) < 8 ? sky.place : ''; us = sky?.us ?? navigator.language === 'en-US'; }
    }
    const w = await json(`https://api.open-meteo.com/v1/forecast?latitude=${at.lat}&longitude=${at.lon}&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m&hourly=temperature_2m,weather_code,is_day&forecast_hours=7&minutely_15=precipitation&forecast_minutely_15=8&daily=sunrise,sunset&forecast_days=2&timezone=auto&timeformat=unixtime${us ? '&temperature_unit=fahrenheit&wind_speed_unit=mph' : ''}`);
    const c = w.current, before = sky;
    sky = { at: Date.now() - (named ? 0 : 5e5), ...at, place, us, temp: Math.round(c.temperature_2m), feels: Math.round(c.apparent_temperature), code: c.weather_code, day: !!c.is_day, wind: Math.round(c.wind_speed_10m),
      sun: w.daily.sunrise.flatMap((r, i) => [[r * 1000, 'rise'], [w.daily.sunset[i] * 1000, 'set']]),
      hours: w.hourly.time.slice(1, 7).map((t, i) => ({ t: t * 1000, d: Math.round(w.hourly.temperature_2m[i + 1]), c: w.hourly.weather_code[i + 1], day: !!w.hourly.is_day[i + 1] })), zone: w.timezone };
    store.set('sky2', sky);
    tell('new', sky);
    if (!city && before?.place && place && before.place !== place) tell('moved', sky);
    const wet = w.minutely_15?.precipitation || [], first = wet.findIndex(x => x > .1);
    if (first > 0 && !(wet[0] > .1) && Date.now() - (warned.rain || 0) > 54e5) { warned.rain = Date.now(); tell('rain', first * 15); }
  } catch {} finally { busy = false; }
}
export function sunNote(now = Date.now()) {
  const n = sky?.sun?.find(([t]) => t > now); if (!n) return '';
  const m = Math.round((n[0] - now) / 6e4), word = n[1] === 'set' ? 'Sunset' : 'Sunrise';
  return m < 90 ? `${word} in ${m} min` : `${word} at ${new Date(n[0]).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: sky.zone })}`;
}

// ---------- drawing ----------
const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), rgb = c => `rgb(${c.map(Math.round)})`;
const SKIES = { // top, middle, horizon
  night: [[5, 7, 18], [12, 18, 44], [30, 38, 78]], dusk: [[24, 26, 66], [128, 62, 104], [240, 142, 84]], day: [[24, 84, 168], [70, 138, 210], [160, 204, 236]],
};
const GREY = { clear: 0, partly: .12, cloud: .6, fog: .68, rain: .72, snow: .6, storm: .84 };
function light(now) { // 0 night, 1 day, with a dusk bump around sunrise and sunset
  let near = Infinity, day = sky.day;
  for (const [t] of sky.sun || []) near = Math.min(near, Math.abs(t - now));
  const last = (sky.sun || []).filter(([t]) => t <= now).at(-1), next = (sky.sun || []).find(([t]) => t > now);
  if (last) day = last[1] === 'rise'; else if (next) day = next[1] === 'set';
  return { day, dusk: Math.max(0, 1 - near / 42e5) };
}
export function gradient(now = Date.now()) {
  const { day, dusk } = light(now), k = KIND(sky.code), g = GREY[k], base = day ? SKIES.day : SKIES.night, flat = day ? [[62, 74, 90], [98, 112, 130], [142, 154, 168]] : [[9, 11, 17], [18, 22, 32], [34, 40, 54]];
  return base.map((c, i) => mix(mix(c, SKIES.dusk[i], dusk), flat[i], g * (k === 'cloud' || k === 'partly' ? 1 - dusk * .5 : 1)));
}
const R = (a, b) => a + Math.random() * (b - a);
// One painter for both the quiet home background (veil) and the full-screen scene.
export function painter() {
  let bits = [], puffs = [], key = '', flash = 0, wait = 4;
  return function paint(g, W, H, dt, t, veil) {
    const kind = KIND(sky.code), { day } = light(Date.now()), now = kind + day + veil, dusk = light(Date.now()).dusk, wind = Math.min(1, sky.wind / (sky.us ? 30 : 48));
    if (now !== key) {
      key = now;
      const n = { rain: veil ? 70 : 190, storm: veil ? 100 : 260, snow: veil ? 60 : 170 }[kind] || (day ? 0 : { clear: 130, partly: 70 }[kind] || 0);
      bits = Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random(), z: R(.35, 1), p: R(0, 7) }));
      puffs = Array.from({ length: { partly: 5, cloud: 10, fog: 9, rain: 8, storm: 10, snow: 7 }[kind] || 0 }, () => ({ x: Math.random(), y: R(.02, kind === 'fog' ? .95 : .5), r: R(.16, .34), v: R(.004, .012) }));
    }
    if (veil) g.clearRect(0, 0, W, H);
    else { const c = gradient(), s = g.createLinearGradient(0, 0, 0, H); s.addColorStop(0, rgb(c[0])); s.addColorStop(.6, rgb(c[1])); s.addColorStop(1, rgb(c[2])); g.fillStyle = s; g.fillRect(0, 0, W, H); }
    if (!veil && day && (kind === 'clear' || kind === 'partly')) { const x = W * .8, y = H * (.2 + dusk * .36), r = H * (.62 + dusk * .3 + Math.sin(t * .4) * .02), warm = Math.round(232 - dusk * 74), low = Math.round(176 - dusk * 96), s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, 'rgba(255,246,214,.95)'); s.addColorStop(.09, `rgba(255,${warm + 8},${low + 20},.85)`); s.addColorStop(.12, `rgba(255,${warm},${low},${.3 + dusk * .25})`); s.addColorStop(1, `rgba(255,${warm},${low},0)`); g.fillStyle = s; g.fillRect(0, 0, W, H); }
    if (!veil) for (const p of puffs) { // soft clouds: flattened circles of light
      p.x += p.v * (.4 + wind * 2) * dt; if (p.x - p.r > 1.1) p.x = -p.r - .1;
      const r = p.r * W, s = g.createRadialGradient(0, 0, 0, 0, 0, r), c = day ? '236,241,247' : '120,130,156', a = kind === 'partly' ? .5 : .32; s.addColorStop(0, `rgba(${c},${a})`); s.addColorStop(1, `rgba(${c},0)`);
      g.save(); g.translate(p.x * W, p.y * H); g.scale(1, .42); g.fillStyle = s; g.fillRect(-r, -r, r * 2, r * 2); g.restore();
    }
    if (kind === 'rain' || kind === 'storm') {
      g.lineCap = 'round'; const lean = .05 + wind * .3;
      for (const b of bits) {
        b.y += (1 + b.z * .9) * dt; if (b.y > 1.05) { b.y = -.05; b.x = R(-.3, 1); }
        const len = H * .055 * b.z, x = b.x * W + b.y * H * lean, y = b.y * H; g.strokeStyle = `rgba(214,228,244,${.3 * b.z})`; g.lineWidth = W / 1000 * b.z * 1.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x - len * lean, y - len); g.stroke();
      }
      if (kind === 'storm') { if ((wait -= dt) < 0) { wait = R(5, 14); flash = 1; } if (flash > .01) { g.fillStyle = `rgba(226,232,255,${flash * (veil ? .16 : .5)})`; g.fillRect(0, 0, W, H); flash *= Math.exp(-dt * 6); } }
    } else if (kind === 'snow') {
      g.fillStyle = 'rgba(255,255,255,.8)';
      for (const b of bits) { b.y += (.05 + b.z * .08) * dt; if (b.y > 1.02) { b.y = -.02; b.x = Math.random(); } g.globalAlpha = b.z * .8; g.beginPath(); g.arc((b.x + Math.sin(t * .6 + b.p) * .012 + b.y * wind * .2) * W, b.y * H, b.z * W / 380, 0, 7); g.fill(); } g.globalAlpha = 1;
    } else if (!day) {
      g.fillStyle = '#fff';
      for (const b of bits) { g.globalAlpha = b.z * (.5 + Math.sin(t * .9 + b.p) * .35) * (veil ? .8 : 1); const r = b.z * W / 900; g.beginPath(); g.arc(b.x * W, b.y * H * (veil ? 1 : .8), r, 0, 7); g.fill(); } g.globalAlpha = 1;
    }
  };
}
export const moving = () => { if (!sky) return false; const k = KIND(sky.code); return ['rain', 'storm', 'snow'].includes(k) || (!light(Date.now()).day && (k === 'clear' || k === 'partly')); };

export const adopt = s => { sky = s; };
