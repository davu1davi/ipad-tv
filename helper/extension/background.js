// Full screen that survives going from Couch to Netflix and back. A web page alone cannot do that.
// Turned off from the phone, it stays off until turned on again or Chrome is restarted.
async function size(tab, flip) {
  const { small } = await chrome.storage.session.get('small'), w = await chrome.windows.get(tab.windowId);
  const on = flip ? w.state !== 'fullscreen' : !small;
  if (flip) await chrome.storage.session.set({ small: !on });
  if (on !== (w.state === 'fullscreen')) { if (on) await chrome.windows.update(w.id, { state: 'fullscreen' }); else { await chrome.windows.update(w.id, { state: 'normal' }); await chrome.windows.update(w.id, { state: 'maximized' }).catch(() => {}); } }
}
// Chrome keeps a page silent until someone has pressed something on it. This tells Chrome that someone did, on their phone.
// It is the only thing the debugger permission is used for: it runs nothing on the page and lets go at once.
async function touch(tab) {
  const t = { tabId: tab.id }; await chrome.debugger.attach(t, '1.3');
  try { await chrome.debugger.sendCommand(t, 'Runtime.evaluate', { expression: '0', userGesture: true }); } finally { await chrome.debugger.detach(t).catch(() => {}); }
}
chrome.runtime.onMessage.addListener((m, from, reply) => {
  if (!from.tab || from.frameId) return;
  const job = m === 'full' ? size(from.tab) : m === 'window' ? size(from.tab, true) : m === 'touch' ? touch(from.tab) : null;
  if (job) { job.then(() => reply(true), () => reply(false)); return true; }
});
// Just added: refresh Couch pages that are already open, so they notice.
chrome.runtime.onInstalled.addListener(async () => {
  const open = await chrome.tabs.query({ url: 'https://davu1davi.github.io/ipad-tv/*' });
  for (const t of open) chrome.tabs.reload(t.id);
  const setup = open.find(t => t.url?.includes('setup.html')); if (setup) chrome.tabs.update(setup.id, { active: true });
});
