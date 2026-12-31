import { again, shuffle } from './kit.js';
const Q = `Which planet has the most known moons?|Saturn|Mars|Venus|Neptune
What is the only mammal that can truly fly?|Bat|Flying squirrel|Colugo|Sugar glider
Which country has the most time zones, counting its territories?|France|Russia|United States|China
How many hearts does an octopus have?|Three|One|Two|Eight
Which film won the first Oscar for Best Animated Feature?|Shrek|Monsters, Inc.|Ice Age|Spirited Away
What does the "HTTP" in a web address stand for?|Hypertext Transfer Protocol|High Text Transfer Path|Hyperlink Transit Protocol|Home Tool Transfer Protocol
Which is the smallest country in the world?|Vatican City|Monaco|San Marino|Malta
What is the largest organ of the human body?|Skin|Liver|Lungs|Brain
In which city would you find Christ the Redeemer?|Rio de Janeiro|Lisbon|Buenos Aires|São Paulo
How many strings does a standard violin have?|Four|Five|Six|Three
What is the capital of Australia?|Canberra|Sydney|Melbourne|Perth
Which element has the symbol Au?|Gold|Silver|Copper|Aluminium
Who painted "The Starry Night"?|Vincent van Gogh|Claude Monet|Pablo Picasso|Paul Cézanne
What do you call a baby kangaroo?|Joey|Kit|Cub|Pup
How many players does a soccer team have on the pitch?|Eleven|Ten|Nine|Twelve
Which ocean is the largest?|Pacific|Atlantic|Indian|Arctic
What year did the first iPhone go on sale?|2007|2005|2008|2010
Which animal sleeps standing up and has the longest neck?|Giraffe|Horse|Ostrich|Camel
What is the main ingredient of guacamole?|Avocado|Tomato|Lime|Pepper
Which language has the most native speakers?|Mandarin Chinese|English|Spanish|Hindi
In "The Lion King", what is the name of Simba's father?|Mufasa|Scar|Zazu|Rafiki
How many minutes are there in a full day?|1,440|1,240|1,640|2,400
Which instrument has 88 keys?|Piano|Accordion|Organ|Harpsichord
What is the tallest mountain above sea level?|Everest|K2|Kilimanjaro|Denali
Which planet is known as the Red Planet?|Mars|Jupiter|Mercury|Venus
What is the hardest natural substance?|Diamond|Quartz|Steel|Topaz
Which country gave the Statue of Liberty to the United States?|France|Italy|Spain|England
What colour are a flamingo's feathers when it hatches?|Grey|Pink|White|Orange
How many rings are on the Olympic flag?|Five|Four|Six|Seven
Which fruit has its seeds on the outside?|Strawberry|Raspberry|Kiwi|Fig
What is the longest river in South America?|Amazon|Paraná|Orinoco|São Francisco
Which band recorded "Bohemian Rhapsody"?|Queen|The Beatles|Led Zeppelin|Pink Floyd
What is the fastest land animal?|Cheetah|Lion|Pronghorn|Greyhound
How many sides does a stop sign have?|Eight|Six|Seven|Ten
In which sport would you perform a slam dunk?|Basketball|Volleyball|Tennis|Handball
What gas do plants take in from the air?|Carbon dioxide|Oxygen|Nitrogen|Helium
Which chess piece moves in an L shape?|Knight|Bishop|Rook|Queen
What is the currency of Japan?|Yen|Won|Yuan|Ringgit
Who wrote "Romeo and Juliet"?|William Shakespeare|Charles Dickens|Jane Austen|Oscar Wilde
Which is the largest planet in the Solar System?|Jupiter|Saturn|Uranus|Neptune
What is a group of lions called?|Pride|Pack|Herd|Troop
How many bones does an adult human have?|206|186|226|256
Which country is shaped like a boot?|Italy|Portugal|Greece|Croatia
What does a barometer measure?|Air pressure|Temperature|Wind speed|Humidity`.split('\n').map(l => { const [q, ...a] = l.split('|'); return { q, a }; });
const C = ['#ff5a3c', '#5bb8f2', '#ffb930', '#6fdcb8'], N = 8, TIME = 14;
let used = [];
export default function quiz(host) {
  let list, n, cur, phase, t, answers; const score = new Map();
  function start() { if (used.length > Q.length - N) used = []; list = shuffle(Q.filter(q => !used.includes(q))).slice(0, N); used.push(...list); score.clear(); n = -1; next(); }
  function next() {
    if (++n >= list.length) { phase = 'over'; const b = board()[0]; host.padAll({ ...again, title: b ? `${b.p.name} wins with ${b.s}` : 'Good game' }); [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => host.beep(f, .2, 'triangle', .14), i * 120)); return; }
    const q = list[n]; cur = { q: q.q, a: shuffle(q.a), right: q.a[0] }; answers = new Map(); phase = 'ask'; t = TIME; ask();
  }
  const ask = () => host.padAll({ type: 'choice', title: `Question ${n + 1} of ${N}`, text: cur.q, opts: cur.a, n });
  function reveal() {
    phase = 'show'; t = 3.600; const r = cur.a.indexOf(cur.right);
    host.padAll(p => { const x = answers.get(p.id), ok = x?.i === r, pts = ok ? 500 + Math.round(x.left / TIME * 500) : 0; if (ok) score.set(p.id, (score.get(p.id) || 0) + pts); return { type: 'wait', title: ok ? `Right, +${pts}` : x ? 'Not this time' : 'Out of time', text: `It was ${cur.right}`, good: ok }; });
    host.beep(660, .25, 'triangle', .14, 990);
  }
  const board = () => host.players.map(p => ({ p, s: score.get(p.id) || 0 })).sort((a, b) => b.s - a.s);
  start();
  return {
    frame(dt) {
      const { W, H, g } = host; if (phase !== 'over') t -= dt;
      if (phase === 'ask' && (t <= 0 || (host.players.length && host.players.every(p => answers.has(p.id))))) reveal();
      if (phase === 'show' && t <= 0) return next();
      host.clear('#0b2528');
      if (phase === 'over') {
        host.text('Final scores', W / 2, 110, 52); board().slice(0, 6).forEach(({ p, s }, i) => { const y = 200 + i * 92; host.box(W / 2 - 380, y, 760, 76, 18, i ? '#123539' : p.color); host.text(p.name, W / 2 - 345, y + 39, 30, i ? '#fbeed3' : '#0b2528', 'left'); host.text(s, W / 2 + 345, y + 39, 30, i ? p.color : '#0b2528', 'right'); }); return;
      }
      host.text(`${n + 1} of ${N}`, 96, 52, 22, '#a9bdb4', 'left', 'Figtree', 700);
      g.fillStyle = '#24494d'; g.fillRect(0, 92, W, 12); if (phase === 'ask') { g.fillStyle = t < 4 ? '#ff5a3c' : '#ffb930'; g.fillRect(0, 92, W * t / TIME, 12); }
      host.wrap(cur.q, W / 2, 104 + (H * .56 - 104) / 2, 46, W - 160, '#fbeed3');
      const y0 = H * .56, bh = (H - y0 - 40 - 90) / 2;
      cur.a.forEach((a, i) => { const x = 40 + (i % 2) * (W / 2 - 30), y = y0 + (i / 2 | 0) * (bh + 18), on = phase === 'ask' || a === cur.right; g.globalAlpha = on ? 1 : .22; host.box(x, y, W / 2 - 50, bh, 20, C[i]); host.wrap(a, x + (W / 2 - 50) / 2, y + bh / 2, 30, W / 2 - 100, '#0b2528'); g.globalAlpha = 1; });
      let x = 40; for (const { p, s } of board()) { host.disc(x + 10, H - 40, 11, answers.has(p.id) ? p.color : '#24494d'); host.text(`${p.name} ${s}`, x + 30, H - 39, 22, '#fbeed3', 'left', 'Figtree', 700); x += 60 + g.measureText(`${p.name} ${s}`).width; }
    },
    join(p) { if (phase === 'ask') ask(); else host.pad(p.id, { type: 'wait', title: 'Next question coming up' }); },
    input(p, m) {
      if (m.b === 'exit') return host.api.exit(); if (m.b === 'again') { if (phase === 'over') start(); return; }
      if (phase === 'ask' && m.n === n && m.i >= 0 && m.i < 4 && !answers.has(p.id)) { answers.set(p.id, { i: m.i, left: Math.max(0, t) }); host.beep(440, .06, 'triangle', .1); host.pad(p.id, { type: 'wait', title: 'Locked in', text: cur.a[m.i] }); }
    },
    key(k) { if (phase === 'over' && k === 'ok') start(); },
  };
}
