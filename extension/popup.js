import { byName, getSites, isWebUrl, viewerUrl } from "./sites.js";

const $ = (id) => document.getElementById(id);
const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

if (isWebUrl(tab?.url)) {
  $("current").textContent = `Bu sayfayı IE ile aç: ${new URL(tab.url).hostname}`;
  $("current").hidden = false;
  $("current").onclick = async () => {
    await chrome.tabs.update(tab.id, { url: viewerUrl(tab.url) });
    window.close();
  };
  $("current").focus();
}

const sites = Object.entries(await getSites()).filter(([, site]) => !site.content).sort(byName);
$("empty").hidden = sites.length > 0;
$("devices").replaceChildren(...sites.map(([host, site]) => {
  const item = document.createElement("li");
  const open = document.createElement("button");
  const name = document.createElement("strong");
  const address = document.createElement("small");
  name.textContent = site.name || host;
  address.textContent = site.name ? host : "";
  open.append(name, address);
  open.onclick = async () => {
    await chrome.tabs.create({ url: viewerUrl(site.home) });
    window.close();
  };
  item.append(open);
  return item;
}));

$("manage").onclick = async () => {
  await chrome.runtime.openOptionsPage();
  window.close();
};
