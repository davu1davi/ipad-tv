// Joins v3/js/link.js and helper.src.js into the one file Safari's Userscripts extension needs: node helper/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const at = p => new URL(p, import.meta.url);
const link = readFileSync(at('../v3/js/link.js'), 'utf8').split('// ---- A remote: talks to one TV ----')[0].replace(/^export /gm, '');
const src = readFileSync(at('helper.src.js'), 'utf8'), raw = 'https://raw.githubusercontent.com/davu1davi/ipad-tv/main/helper/couch.user.js';
const hosts = src.match(/const HOSTS = \[(.*?)\]/)[1].match(/[\w.]+\.\w+/g).filter(h => !['apple.com', 'amazon.com'].includes(h));
const match = ['https://raw.githack.com/davu1davi/ipad-tv/*', 'https://davu1davi.github.io/ipad-tv/*', ...hosts.map(h => `https://*.${h}/*`), 'https://tv.apple.com/*', 'https://www.amazon.com/gp/video/*'];
writeFileSync(at('couch.user.js'), `// ==UserScript==
// @name         Couch
// @description  Lets the Couch phone remote control Netflix and other streaming sites in Safari on this iPad.
// @version      1.2.0
${match.map(m => `// @match        ${m}`).join('\n')}
// @grant        GM.getValue
// @grant        GM.setValue
// @inject-into  content
// @run-at       document-end
// @updateURL    ${raw}
// @downloadURL  ${raw}
// ==/UserScript==
(() => {
'use strict';
${link}
${src}
})();
`);

// The same thing for a Safari bookmark, which needs no extension.
writeFileSync(at('live.js'), `(() => {
'use strict';
if (window.__couchLive && !document.documentElement.dataset.couchMark) return; window.__couchLive = 1; // tapped twice
const BOOKMARK = 1;
${link}
${src}
})();
`);
