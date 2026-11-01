const FILES = ['core.js', 'scene.js', 'content.js'];
const idFor = origin => 'eq-' + origin.replace(/[^a-z0-9]/gi, '_');

async function enable(origins) {
  for (const origin of origins) {
    const id = idFor(origin);
    const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [id] });
    if (!existing.length) {
      await chrome.scripting.registerContentScripts([
        { id, matches: [origin], js: FILES, runAt: 'document_idle', persistAcrossSessions: true },
      ]);
    }

    for (const tab of await chrome.tabs.query({ url: origin })) {
      chrome.scripting.executeScript({ target: { tabId: tab.id }, files: FILES }).catch(() => {});
    }
  }
}

async function disable(origins) {
  const ids = origins.map(idFor);
  const existing = await chrome.scripting.getRegisteredContentScripts({ ids });
  if (existing.length) await chrome.scripting.unregisterContentScripts({ ids: existing.map(s => s.id) });
}

chrome.runtime.onInstalled.addListener(async () => {
  const scripts = await chrome.scripting.getRegisteredContentScripts();
  if (scripts.length) await chrome.scripting.updateContentScripts(scripts.map(s => ({ id: s.id, js: FILES })));
  for (const s of scripts) {
    for (const tab of await chrome.tabs.query({ url: s.matches })) {
      chrome.scripting.executeScript({ target: { tabId: tab.id }, files: FILES }).catch(() => {});
    }
  }
});

chrome.permissions.onAdded.addListener(p => p.origins && enable(p.origins));
chrome.permissions.onRemoved.addListener(p => p.origins && disable(p.origins));
chrome.runtime.onMessage.addListener(msg => {
  if (msg.type === 'enable') enable([msg.origin]);
  if (msg.type === 'disable') chrome.permissions.remove({ origins: [msg.origin] });
});
