import { again, shuffle } from './kit.js';
// No right answers: everyone picks a side on their own phone, then you see who thinks alike.
const LIST = `Be able to fly|Be invisible
Never use a phone again|Never watch TV again
Live at the beach|Live in the mountains
Always be 10 minutes late|Always be 20 minutes early
Have a pet dragon|Have a pet dinosaur
Only eat pizza|Only eat tacos
Travel to the past|Travel to the future
Talk to animals|Speak every language
Give up music|Give up movies
Have a personal chef|Have a personal driver
Be famous|Be rich and unknown
Explore the deep sea|Explore space
Have summer forever|Have winter forever
Read minds|See the future
Never do laundry again|Never wash dishes again
Drive across the country|Fly across the country
Fight one horse-sized duck|Fight a hundred duck-sized horses
Lose your keys every day|Lose your phone once a month
Sing everything you say|Dance everywhere you go
Have breakfast for dinner|Have dinner for breakfast
Live in a treehouse|Live on a boat
Be the funniest person in the room|Be the smartest person in the room
Give up sweets|Give up salty snacks
Have super strength|Have super speed
Pick all the music on this trip|Pick all the food on this trip
Camp in a tent|Stay in a hotel
Be stuck in an elevator|Be stuck in traffic
Have a rewind button|Have a pause button
Win a gold medal|Win an Oscar
Sleep two hours a night and feel great|Eat anything and stay healthy`.split('\n').map(l => l.split('|'));
const N = 10, TIME = 20; let bag = [];
export default function rather(host) {
  let n, cur, t, phase, picks; const same = new Map();
  function round() { if (++n >= N) return over(); if (!bag.length) bag = shuffle(LIST); cur = bag.pop(); picks = new Map(); t = TIME; phase = 'ask'; ask(); }
  const ask = () => host.padAll(p => picks.has(p.id) ? { type: 'wait', title: 'Locked in', text: cur[picks.get(p.id)] } : { type: 'choice', title: `${n + 1} of ${N}`, text: 'Would you rather', opts: cur, n });
  function start() { n = -1; same.clear(); round(); }
  function show() {
    phase = 'show'; t = 5; host.beep(660, .25, 'triangle', .14, 990); const p = host.players.filter(p => picks.has(p.id));
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) { const k = [p[i].id, p[j].id].sort().join(); const s = same.get(k) || { a: p[i], b: p[j], n: 0, of: 0 }; s.of++; if (picks.get(p[i].id) === picks.get(p[j].id)) s.n++; same.set(k, s); }
    host.padAll(q => { const mine = picks.get(q.id), co = p.filter(x => x.id !== q.id && picks.get(x.id) === mine); return { type: 'wait', title: mine == null ? 'You sat this one out' : co.length ? `Same as ${co.map(x => x.name).join(', ')}` : p.length > 1 ? 'Just you' : 'Good choice', good: !!co.length, btn: [{ id: 'exit', l: 'Stop the game' }] }; });
  }
  const pairs = () => [...same.values()].sort((a, b) => b.n / b.of - a.n / a.of || b.of - a.of);
  function over() { phase = 'over'; host.padAll({ ...again, title: 'That was all of them' }); }
  start();
  return {
    frame(dt) {
      const { g, W, H } = host; if (phase !== 'over') t -= dt;
      if (phase === 'ask' && (t <= 0 || host.players.length && host.players.every(p => picks.has(p.id)))) show(); else if (phase === 'show' && t <= 0) return round();
      host.clear('#0b0b0e');
      if (phase === 'over') {
        const p = pairs(); host.text(p.length ? 'Who thinks alike' : 'That was all of them', W / 2, 110, 52);
        p.slice(0, 6).forEach((s, i) => { const y = 200 + i * 92; host.box(W / 2 - 430, y, 860, 76, 18, '#1b1b20'); host.disc(W / 2 - 390, y + 38, 13, s.a.color); host.disc(W / 2 - 368, y + 38, 13, s.b.color); host.text(`${s.a.name} and ${s.b.name}`, W / 2 - 335, y + 39, 30, '#f4f4f5', 'left'); host.text(`${s.n} of ${s.of}`, W / 2 + 395, y + 39, 30, '#ffc53d', 'right'); }); return;
      }
      host.text('Would you rather', W / 2, 150, 44); host.text(`${n + 1} of ${N}`, 96, 46, 22, '#9a9aa3', 'left'); g.fillStyle = '#303038'; g.fillRect(0, 80, W, 10); if (phase === 'ask') { g.fillStyle = t < 5 ? '#ff5d5d' : '#4da3ff'; g.fillRect(0, 80, W * t / TIME, 10); }
      cur.forEach((text, i) => {
        const x = i ? W / 2 + 14 : 40, w = W / 2 - 54, y = 210, k = H - y - 50, who = host.players.filter(p => picks.get(p.id) === i), c = ['#ff5d5d', '#4da3ff'][i]; g.globalAlpha = phase === 'show' && !who.length ? .3 : 1; host.box(x, y, w, k, 28, c); host.wrap(text, x + w / 2, y + k * .42, 46, w - 70, '#0b0b0e');
        if (phase === 'show') { const step = Math.min(150, (w - 40) / Math.max(1, who.length)); who.forEach((p, j) => { const px = x + w / 2 + (j - (who.length - 1) / 2) * step; host.disc(px, y + k - 92, 26, '#0b0b0e'); host.disc(px, y + k - 92, 20, p.color); host.text(p.name, px, y + k - 44, 22, '#0b0b0e'); }); } g.globalAlpha = 1;
      });
      if (phase === 'ask') { const p = host.players; p.forEach((q, j) => host.disc(W - 50 - j * 34, 46, 11, picks.has(q.id) ? q.color : '#303038')); }
    },
    join(p) { if (phase === 'ask') ask(); else host.pad(p.id, { type: 'wait', title: 'Next question coming up' }); },
    input(p, m) { if (m.b === 'exit') return host.api.exit(); if (m.b === 'again') { if (phase === 'over') start(); return; } if (phase === 'ask' && m.n === n && (m.i === 0 || m.i === 1) && !picks.has(p.id)) { picks.set(p.id, m.i); host.beep(440, .06, 'triangle', .1); ask(); } },
    key(k) { if (phase === 'over' && k === 'ok') start(); },
  };
}
