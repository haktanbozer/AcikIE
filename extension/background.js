import { getSites, isWebUrl, viewerUrl } from "./sites.js";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "open-link",
      title: "Bağlantıyı IE ile aç",
      contexts: ["link"],
      targetUrlPatterns: ["http://*/*", "https://*/*"],
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "open-link" && isWebUrl(info.linkUrl)) {
    chrome.tabs.create({ url: viewerUrl(info.linkUrl), index: tab ? tab.index + 1 : undefined });
  }
});

// --- Otomatik açma ---
// "Normal sekmede aç" denen sekmeler o siteden ayrılana kadar yönlendirilmez: { "bypass-<sekme>": sunucu }

const bypassKey = (tabId) => `bypass-${tabId}`;

chrome.webNavigation.onBeforeNavigate.addListener(async (details) => {
  if (details.frameId !== 0 || (details.documentLifecycle ?? "active") !== "active" || !isWebUrl(details.url)) return;
  const { hostname } = new URL(details.url);
  const key = bypassKey(details.tabId);
  const bypass = (await chrome.storage.session.get(key))[key];
  if (bypass === hostname) return;
  if (bypass) await chrome.storage.session.remove(key);
  const sites = await getSites();
  if (Object.hasOwn(sites, hostname) && sites[hostname].auto) {
    chrome.tabs.update(details.tabId, { url: viewerUrl(details.url) }).catch(() => {}); // Sekme kapanmış olabilir.
  }
});

chrome.tabs.onRemoved.addListener((tabId) => chrome.storage.session.remove(bypassKey(tabId)));

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message.type !== "open-normal" || !isWebUrl(message.url)) return false;
  (async () => {
    const tab = await chrome.tabs.create({ url: "about:blank", index: sender.tab ? sender.tab.index + 1 : undefined });
    await chrome.storage.session.set({ [bypassKey(tab.id)]: new URL(message.url).hostname });
    await chrome.tabs.update(tab.id, { url: message.url });
    reply(true);
  })();
  return true; // Yanıt sonra gelecek.
});
