// Full screen that survives going from Couch to Netflix and back. A web page alone cannot do that.
chrome.runtime.onMessage.addListener((m, from) => { if (m === 'full' && from.tab) chrome.windows.update(from.tab.windowId, { state: 'fullscreen' }); });
// Just added: refresh Couch pages that are already open, so they notice.
chrome.runtime.onInstalled.addListener(async () => {
  const open = await chrome.tabs.query({ url: 'https://davu1davi.github.io/ipad-tv/*' });
  for (const t of open) chrome.tabs.reload(t.id);
  const setup = open.find(t => t.url?.includes('setup.html')); if (setup) chrome.tabs.update(setup.id, { active: true });
});
