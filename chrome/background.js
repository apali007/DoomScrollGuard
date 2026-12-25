import { DEFAULT_SETTINGS, choose, formatDuration, newState, peek, tick } from './engine.js';

// One message at a time, so two tabs can't overwrite each other's changes.
let queue = Promise.resolve();

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  queue = queue.then(() => handle(msg, sender)).then(reply, (e) => {
    console.error(e);
    reply(null);
  });
  return true;
});

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') chrome.tabs.create({ url: 'popup.html' });
});

async function handle(msg, sender) {
  const stored = await chrome.storage.local.get(['settings', 'state']);
  const settings = { ...DEFAULT_SETTINGS, ...stored.settings };
  const state = stored.state ?? newState();
  const now = Date.now();

  let shown = null;
  if (settings.sites.includes(msg.site)) {
    if (msg.type === 'choose') {
      const leave = choose(state, settings, msg.action, now);
      if (leave && sender.tab) await chrome.tabs.update(sender.tab.id, { url: 'chrome://newtab/' });
      else shown = peek(state, settings, msg.site, now);
    } else {
      shown = (msg.focused ? tick : peek)(state, settings, msg.focused ? msg : msg.site, now);
    }
    await chrome.storage.local.set({ state });
  }
  if (!shown) return null;
  return { ...shown, duration: formatDuration(shown.activeMs), today: formatDuration(shown.todayMs), goal: formatDuration(shown.goalMs) };
}
