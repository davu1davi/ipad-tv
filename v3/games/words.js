import { again, shuffle } from './kit.js';
// The letters are mixed up. First to type the word takes the points.
const LIST = 'airport,balloon,banana,blanket,bridge,butter,camera,candle,castle,cherry,chicken,circus,coffee,cookie,dolphin,dragon,engine,falcon,feather,flower,forest,garden,guitar,hammer,highway,holiday,island,jacket,jungle,kitchen,ladder,lantern,lemon,lizard,magnet,market,mirror,monkey,mountain,museum,needle,ocean,orange,palace,pancake,parrot,pencil,pepper,picnic,pillow,pirate,planet,pocket,popcorn,pumpkin,puzzle,rabbit,rainbow,rocket,sandwich,school,shadow,silver,spider,station,summer,sunset,thunder,ticket,tiger,tomato,traffic,tunnel,turtle,umbrella,village,violin,volcano,waffle,whistle,window,winter,wizard,zebra'.split(',');
const N = 10, TIME = 30; let bag = [];
export default function words(host) {
  let n, word, mixed, t, phase, by, hint = ''; const score = new Map();
  const mix = w => { let s; do s = shuffle([...w]).join(''); while (s === w); return s; };
  const clue = () => { const shown = t < TIME * .3 ? 2 : t < TIME * .6 ? 1 : 0; return [...word].map((c, i) => (i < shown ? c : '_')).join(' '); };
  const pads = () => host.padAll({ type: 'guess', title: mixed.toUpperCase().split('').join(' '), hint, turn: 'w' + n });
  function round() { if (++n >= N) return over(); if (!bag.length) bag = shuffle(LIST); word = bag.pop(); mixed = mix(word); t = TIME; phase = 'play'; by = null; hint = clue(); pads(); }
  function start() { n = -1; score.clear(); round(); }
  const board = () => host.players.map(p => ({ p, s: score.get(p.id) || 0 })).sort((a, b) => b.s - a.s);
  function over() { phase = 'over'; const w = board()[0]; [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => host.beep(f, .15, 'triangle', .14), i * 90)); host.padAll({ ...again, title: w?.s ? `${w.p.name} wins` : 'Good game' }); }
  function show(p) { phase = 'show'; by = p; if (p) { const pts = 50 + Math.round(t / TIME * 100); score.set(p.id, (score.get(p.id) || 0) + pts); host.beep(660, .25, 'triangle', .14, 990); } t = 3; host.padAll(q => ({ type: 'wait', title: p ? (q.id === p.id ? 'You got it' : `${p.name} got it`) : 'Nobody got it', text: `It was ${word}`, good: p?.id === q.id, btn: [{ id: 'exit', l: 'Stop the game' }] })); }
  start();
  return {
    frame(dt) {
      const { g, W, H } = host; if (phase !== 'over') t -= dt;
      if (phase === 'play') { const c = clue(); if (c !== hint) { hint = c; pads(); } if (t <= 0) show(null); } else if (phase === 'show' && t <= 0) return round();
      host.clear('#0b0b0e');
      if (phase === 'over') { host.text('Final scores', W / 2, 110, 52); board().slice(0, 6).forEach(({ p, s }, i) => { const y = 200 + i * 92; host.box(W / 2 - 380, y, 760, 76, 18, i ? '#1b1b20' : p.color); host.text(p.name, W / 2 - 345, y + 39, 30, i ? '#f4f4f5' : '#0b0b0e', 'left'); host.text(s, W / 2 + 345, y + 39, 30, i ? p.color : '#0b0b0e', 'right'); }); return; }
      host.text(`${n + 1} of ${N}`, 96, 52, 22, '#9a9aa3', 'left'); g.fillStyle = '#303038'; g.fillRect(0, 92, W, 12); if (phase === 'play') { g.fillStyle = t < 6 ? '#ff5d5d' : '#4da3ff'; g.fillRect(0, 92, W * t / TIME, 12); }
      const s = (phase === 'show' ? word : mixed).toUpperCase(), k = Math.min(140, (W - 120) / s.length), x0 = W / 2 - k * s.length / 2, y = H * .4;
      [...s].forEach((c, i) => { host.box(x0 + i * k + 6, y - k / 2, k - 12, k, 18, phase === 'show' ? (by ? by.color : '#9a9aa3') : '#f4f4f5'); host.text(c, x0 + i * k + k / 2, y + 4, k * .58, '#0b0b0e'); });
      host.text(phase === 'show' ? (by ? `${by.name} got it` : 'Nobody got it') : 'Which word is this?', W / 2, H * .4 + k / 2 + 70, 40, phase === 'show' && by ? by.color : '#9a9aa3');
      if (phase === 'play' && hint.replace(/[_ ]/g, '')) host.text(hint.toUpperCase(), W / 2, H * .4 + k / 2 + 130, 34, '#ffc53d');
      let x = 60; for (const { p, s } of board()) { host.disc(x + 10, H - 46, 11, p.color); host.text(`${p.name} ${s}`, x + 32, H - 45, 24, '#f4f4f5', 'left'); x += 66 + g.measureText(`${p.name} ${s}`).width; }
    },
    join(p) { if (phase === 'play') pads(); else host.pad(p.id, { type: 'wait', title: 'Next word coming up' }); },
    input(p, m) { if (m.b === 'exit') return host.api.exit(); if (m.b === 'again') { if (phase === 'over') start(); return; } if (phase === 'play' && typeof m.w === 'string') { if (m.w.trim().toLowerCase() === word) show(p); else host.beep(160, .12, 'sawtooth', .06); } },
    key(k) { if (phase === 'over' && k === 'ok') start(); },
  };
}
