// Onaylı siteler:
// { "192.168.1.108": { ieMode: 11, bits: 32, auto: true, name: "Depo", home: "http://192.168.1.108:8080/",
//                      quiet: ["plugin", "health"] } }
// content: cihaz değil; başka bir sayfanın betik veya çerçeve kaynağı olarak onaylanmış sunucu.
// auto: adrese normal sekmede gidilince AcikIE'de açılır. quiet: "bir daha gösterme" denen ipuçları.
export const IE_MODES = [11, 10, 9, 8, 7];
export const BITS = [32, 64];
const DEFAULTS = { ieMode: 11, bits: 32, auto: true, name: "", home: "", quiet: [], content: false };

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

/** Cihaz listesinde saklanacak adres: port ve yol kalır; parola ve sorgu saklanmaz. */
export function homeUrl(url) {
  const { origin, pathname } = new URL(url);
  return origin + pathname;
}

export async function getSites() {
  const { sites } = await chrome.storage.local.get({ sites: {} });
  // Eski sürümlerde kaydedilen sitelerde yeni alanlar yok.
  return Object.fromEntries(Object.entries(sites).map(([host, site]) =>
    [host, { ...DEFAULTS, ...site, home: site.home || `http://${host}/` }]));
}

/** Aynı anda iki sekmeden verilen onaylar birbirini ezmesin diye sıraya konur. */
function change(edit) {
  return navigator.locks.request("sites", async () => {
    const { sites } = await chrome.storage.local.get({ sites: {} });
    edit(sites);
    await chrome.storage.local.set({ sites });
  });
}

export async function saveSite(host, settings) {
  await change((sites) => { sites[host] = { ...DEFAULTS, ...sites[host], ...settings }; });
}

/** Bir ipucunu bu sitede bir daha gösterme. */
export async function quietSite(host, topic) {
  await change((sites) => {
    if (sites[host]) sites[host].quiet = [...new Set([...(sites[host].quiet ?? []), topic])];
  });
}

export async function removeSite(host) {
  await change((sites) => { delete sites[host]; });
}

export function byName([hostA, a], [hostB, b]) {
  return (a.name || hostA).localeCompare(b.name || hostB, "tr", { numeric: true });
}
