// Onaylı siteler: { "192.168.1.108": { ieMode: 11 } }
export const IE_MODES = [11, 10, 9, 8, 7];

export function isWebUrl(url) {
  try {
    return ["http:", "https:"].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

/** Kullanıcının yazdığını adrese çevirir: "192.168.1.108" -> "http://192.168.1.108/". */
export function parseUserUrl(text) {
  const value = text.trim();
  if (!value) return null;
  // Eski cihazların çoğu https desteklemediği için varsayılan http.
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `http://${value}`;
  return isWebUrl(candidate) ? new URL(candidate).href : null;
}

export function viewerUrl(url) {
  return chrome.runtime.getURL("viewer.html") + "#" + encodeURIComponent(url);
}

export async function getSites() {
  return (await chrome.storage.local.get({ sites: {} })).sites;
}

/** Aynı anda iki sekmeden verilen onaylar birbirini ezmesin diye sıraya konur. */
function change(edit) {
  return navigator.locks.request("sites", async () => {
    const sites = await getSites();
    edit(sites);
    await chrome.storage.local.set({ sites });
  });
}

export async function saveSite(host, settings) {
  await change((sites) => { sites[host] = { ieMode: 11, ...sites[host], ...settings }; });
}

export async function removeSite(host) {
  await change((sites) => { delete sites[host]; });
}
