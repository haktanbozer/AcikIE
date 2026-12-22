import { isWebUrl, viewerUrl } from "./sites.js";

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

chrome.action.onClicked.addListener((tab) => {
  const viewer = chrome.runtime.getURL("viewer.html");
  if (tab.url?.startsWith(viewer)) return; // Zaten IE sekmesindeyiz.
  if (isWebUrl(tab.url)) chrome.tabs.update(tab.id, { url: viewerUrl(tab.url) });
  else chrome.tabs.create({ url: viewer }); // Yeni sekme vb.: boş adres çubuğuyla aç.
});
