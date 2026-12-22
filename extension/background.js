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

// Karar gecikirse sayfa bir an normal sekmede de yüklenir; bu yüzden listeler bellekte hazır tutulur.
let sites = null;
let bypass = null;
const loaded = Promise.all([
  getSites().then((value) => { sites = value; }),
  chrome.storage.session.get(null).then((value) => { bypass = value; }),
]);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.sites) getSites().then((value) => { sites = value; });
});

function setBypass(tabId, hostname) {
  const key = bypassKey(tabId);
  if (hostname) {
    bypass[key] = hostname;
    return chrome.storage.session.set({ [key]: hostname });
  }
  delete bypass[key];
  return chrome.storage.session.remove(key);
}

function redirectIfDevice({ tabId, url }) {
  const { hostname } = new URL(url);
  const skipped = bypass[bypassKey(tabId)];
  if (skipped === hostname) return;
  if (skipped) setBypass(tabId, null);
  if (Object.hasOwn(sites, hostname) && sites[hostname].auto) {
    chrome.tabs.update(tabId, { url: viewerUrl(url) }).catch(() => {}); // Sekme kapanmış olabilir.
  }
}

chrome.webNavigation.onBeforeNavigate.addListener((details) => {
  if (details.frameId !== 0 || (details.documentLifecycle ?? "active") !== "active" || !isWebUrl(details.url)) return;
  if (sites && bypass) redirectIfDevice(details);
  else loaded.then(() => redirectIfDevice(details));
});

chrome.tabs.onRemoved.addListener((tabId) => loaded.then(() => setBypass(tabId, null)));

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message.type !== "open-normal" || !isWebUrl(message.url)) return false;
  (async () => {
    const tab = await chrome.tabs.create({ url: "about:blank", index: sender.tab ? sender.tab.index + 1 : undefined });
    await loaded;
    await setBypass(tab.id, new URL(message.url).hostname);
    await chrome.tabs.update(tab.id, { url: message.url });
    reply(true);
  })();
  return true; // Yanıt sonra gelecek.
});
