import { again, shuffle } from './kit.js';
const WORDS = 'pizza,guitar,rocket,umbrella,octopus,castle,snowman,bicycle,dragon,lighthouse,cactus,robot,pirate,mermaid,volcano,penguin,sandwich,spider,rainbow,telescope,submarine,scarecrow,dinosaur,helicopter,butterfly,campfire,toothbrush,skateboard,mushroom,crocodile,waterfall,headphones,treehouse,giraffe,popcorn,anchor,windmill,ladder,trumpet,jellyfish,cowboy,igloo,hamburger,vampire,compass,parachute,snail,wizard,pineapple,roller coaster,fishing,sleepwalking,birthday cake,traffic light,hot dog,palm tree,shooting star,ice skating,teapot,kangaroo'.split(',');
const TIME = 75; let bag = [];
export default function sketch(host) {
  let turn = -1, word, phase, t, strokes, guesses, dirty, solo, done; const score = new Map();
  const seats = () => host.players;
  const shape = () => [...word].map((c, i) => (c === ' ' ? ' ' : t < TIME * .45 && i === 0 ? c : t < TIME * .2 && i === word.length - 1 ? c : '_')).join(' ');
  function round() {
    const p = seats(); if (!p.length) { phase = 'empty'; return; }
    solo = p.length < 2; turn++; if (!bag.length) bag = shuffle(WORDS); word = bag.pop(); strokes = []; guesses = []; dirty = true; t = TIME; phase = 'draw'; done = false; hint = ''; pads();
  }
  let hint = '';
  const drawer = () => { const p = seats(); return p[turn % p.length]; };
  function pads() { const d = drawer(); host.padAll(p => p.id === d?.id ? { type: 'draw', title: solo ? 'Free drawing' : `Draw: ${word}`, color: p.color, turn } : { type: 'guess', title: `What is ${d.name} drawing?`, hint, turn }); }
  function finish(p) {
    phase = 'show'; t = 4.500; const d = drawer();
    if (p) { score.set(p.id, (score.get(p.id) || 0) + 2); if (d) score.set(d.id, (score.get(d.id) || 0) + 1); [523, 659, 784].forEach((f, i) => setTimeout(() => host.beep(f, .16, 'triangle', .14), i * 90)); }
    done = p ? `${p.name} got it` : 'Nobody got it'; dirty = true;
    host.padAll({ type: 'wait', title: `It was ${word}`, text: done, btn: [{ id: 'exit', l: 'Stop the game' }] });
  }
  round();
  return {
    frame(dt) {
      const { g, W, H } = host;
      if (phase === 'empty') { host.clear('#f4f4f5'); host.text('Connect a phone to draw', W / 2, H / 2, 40, '#0b0b0e'); if (seats().length) round(); return; }
      if (!solo || phase === 'show') t -= dt;
      if (phase === 'draw' && !solo) { const s = shape(); if (s !== hint) { hint = s; pads(); } if (t <= 0) finish(null); }
      if (phase === 'show' && t <= 0) return round();
      const { x, y, s } = paper();
      if (dirty) { dirty = false; host.clear('#1b1b20'); host.box(x, y, s * 1.333, s, 18, '#ffffff'); for (const k of strokes) for (let i = 1; i < k.p.length; i++) seg(k, i); }
      g.fillStyle = '#1b1b20'; g.fillRect(0, 0, x - 1, H); g.fillRect(0, 0, W, y - 1);
      host.text(phase === 'show' ? word : solo ? 'Free drawing. Connect another phone to play.' : hint, W / 2, y / 2, phase === 'show' ? 38 : solo ? 24 : 34);
      if (!solo) host.text(phase === 'show' ? '' : Math.ceil(t), x / 2, y + 40, 44, t < 12 ? '#ff5d5d' : '#ffc53d');
      seats().forEach((p, i) => { host.text(p.name, 26, y + 110 + i * 58, 20, p.color, 'left'); host.text(score.get(p.id) || 0, 26, y + 134 + i * 58, 18, '#f4f4f5', 'left', 'Geist', 700); });
      g.fillStyle = '#1b1b20'; g.fillRect(x + s * 1.333 + 1, 0, W, H);
      guesses.slice(-7).forEach((q, i) => host.text(`${q.n}: ${q.w}`.slice(0, 22), x + s * 1.333 + 20, y + 30 + i * 34, 18, q.c, 'left', 'Geist', 700));
      if (phase === 'show') host.text(done, W / 2, H - 34, 26, '#ffc53d');
    },
    resize() { dirty = true; }, redraw() { dirty = true; }, join() { if (phase === 'draw') { if (solo && seats().length > 1) round(); else pads(); } },
    left(p) { if (phase === 'draw') round(); },
    input(p, m) {
      if (m.b === 'exit') return host.api.exit();
      if (phase !== 'draw') return; const d = drawer(); if (!d) return;
      if (p.id === d.id) {
        if (m.x === 'clear') { strokes = []; dirty = true; } else if (m.x === 'undo') { strokes.pop(); dirty = true; } else if (m.x === 'skip') round();
        else if (Array.isArray(m.p) && strokes.length < 900) {
          const pts = m.p.slice(0, 80).filter(q => Array.isArray(q) && q.every(Number.isFinite)); let k = strokes.at(-1);
          if (m.new || !k) { k = { c: /^#[0-9a-f]{6}$/i.test(m.c) ? m.c : '#0b0b0e', w: Math.max(2, Math.min(40, +m.w || 6)), p: [] }; strokes.push(k); if (pts[0]) pts.unshift(pts[0]); }
          const from = Math.max(1, k.p.length); k.p.push(...pts); for (let i = from; i < k.p.length; i++) seg(k, i);
        }
      } else if (typeof m.w === 'string') {
        const w = m.w.trim().slice(0, 24); if (!w) return; const plain = s => s.toLowerCase().replace(/[^a-z]/g, '');
        if (plain(w) === plain(word)) finish(p); else { guesses.push({ n: p.name, w, c: p.color }); host.beep(200, .08); }
      }
    },
  };
  function paper() { const y = 84, s = Math.min(host.H - y - 64, (host.W - 400) / 1.333); return { s, y, x: (host.W - s * 1.333) / 2 }; }
  function seg(k, i) { const { x, y, s } = paper(), g = host.g, a = k.p[i - 1], b = k.p[i], cx = v => x + Math.max(0, Math.min(1.333, v)) * s, cy = v => y + Math.max(0, Math.min(1, v)) * s; g.strokeStyle = k.c; g.lineWidth = k.w * s / 500; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx(a[0]), cy(a[1])); g.lineTo(cx(b[0]), cy(b[1]) + .01); g.stroke(); }
}
