import { BITS, IE_MODES, getSites, homeUrl, isWebUrl, parseUserUrl, quietSite, saveSite } from "./sites.js";

const HOST_NAMES = { 32: "com.acikie.host", 64: "com.acikie.host64" };
const REPORT_URL = "https://github.com/haktanbozer/AcikIE/issues/new";
const $ = (id) => document.getElementById(id);
const stage = $("stage");

let port = null;
let session = null; // Çalışan programın { ieMode, bits } ayarı; işlem başına sabittir.
let ready = false;
let ieFocused = false; // Klavye odağı IE alanında mı?
let currentUrl = "";
let tabId = null;
let visible = false;

// --- Yardımcı program bağlantısı ---

function send(message) {
  port?.postMessage(message);
}

function disconnect() {
  const old = port;
  port = null;
  ready = false;
  old?.disconnect(); // Kendi kapattığımız bağlantı onDisconnect tetiklemez.
}

async function openInIe(url) {
  const { hostname } = new URL(url);
  const sites = await getSites();
  if (!Object.hasOwn(sites, hostname)) {
    askApproval(url, hostname);
    return;
  }
  hideNotice();
  setUrl(url);
  const { ieMode, bits } = sites[hostname];
  if (port && ready && session.ieMode === ieMode && session.bits === bits) {
    hidePanel();
    send({ type: "allow", host: hostname });
    send({ type: "navigate", url });
    return;
  }
  $("mode").value = String(ieMode);
  $("bits").value = String(bits);
  showPanel("IE başlatılıyor…", "Bilgisayar açıldıktan sonraki ilk açılış biraz sürebilir.");
  connect(url, { ieMode, bits }, Object.keys(sites));
}

function connect(url, settings, allowedHosts) {
  disconnect();
  const current = chrome.runtime.connectNative(HOST_NAMES[settings.bits]);
  port = current;
  session = settings;
  current.onMessage.addListener((message) => {
    if (port === current) onHostMessage(message);
  });
  current.onDisconnect.addListener(() => {
    const reason = chrome.runtime.lastError?.message ?? "";
    if (port === current) onHostLost(reason);
  });
  send({ type: "open", url, ieMode: settings.ieMode, allowedHosts });
  sendBounds();
  send({ type: "visibility", visible });
  send({ type: "fullscreen", on: document.body.classList.contains("full") });
  updateButtons({});
}

function onHostMessage(message) {
  switch (message.type) {
    case "ready":
      ready = true;
      hidePanel();
      $("refresh").disabled = false;
      break;
    case "title":
      document.title = message.text || currentUrl;
      break;
    case "state":
      if (isWebUrl(message.url)) setUrl(message.url, false);
      updateButtons(message);
      break;
    case "blocked":
      showBlocked(message);
      break;
    case "focus":
      ieFocused = message.on;
      break;
    case "health":
      showHealth(message);
      break;
    case "shortcut":
      runShortcut(message.name);
      break;
    case "busy":
      // IE'nin uyarı penceresi motoru kilitliyor. Kullanıcı zaten başka adres istedi; temiz başlat.
      disconnect();
      openInIe(message.url);
      break;
    case "closed":
      chrome.tabs.remove(tabId);
      break;
    case "error":
      showNotice(message.message);
      break;
  }
}

function onHostLost(reason) {
  const wasReady = ready;
  // Çöken programın odağı başka bir uygulamaya geçebiliyor; kullanıcı tarayıcıda kalsın.
  if (ieFocused) chrome.windows.update(windowId, { focused: true });
  ieFocused = false;
  port = null;
  ready = false;
  updateButtons({});
  $("refresh").disabled = true;
  if (wasReady) {
    showPanel("IE penceresi kapandı",
      "Sayfadaki eklenti (ActiveX) çökmüş olabilir. Diğer sekmeler etkilenmez.",
      "Yeniden aç", () => openInIe(currentUrl));
  } else {
    showPanel("Yardımcı program bulunamadı",
      "AcikIE yardımcı programı bu bilgisayarda kurulu değil ya da başlatılamadı. " +
      "install.cmd dosyasını yönetici olarak çalıştırıp yeniden deneyin." + (reason ? ` (${reason})` : ""),
      "Yeniden dene", () => openInIe(currentUrl));
  }
}

// --- Konum ---

function sendBounds() {
  const box = stage.getBoundingClientRect();
  const dpr = window.devicePixelRatio;
  const px = (value) => Math.round(value * dpr);
  send({
    type: "bounds",
    x: px(box.left), y: px(box.top),
    width: px(box.right) - px(box.left), height: px(box.bottom) - px(box.top),
    viewportWidth: px(window.innerWidth), viewportHeight: px(window.innerHeight),
    zoom: Math.round(dpr * 100),
  });
}

function setVisible(value) {
  visible = value;
  send({ type: "visibility", visible });
}

new ResizeObserver(sendBounds).observe(stage);
window.addEventListener("resize", () => {
  sendBounds();
  syncFullscreen();
});

// visibilityState kullanılmıyor: Chrome, üstü başka bir pencereyle kaplanınca da "hidden"
// bildirir ve IE alanı gereksiz yere kaybolup geri gelirdi.
let windowId = null;
chrome.tabs.onActivated.addListener((info) => {
  if (info.tabId === tabId) {
    windowId = info.windowId;
    sendBounds();
    setVisible(true);
  } else if (info.windowId === windowId) {
    setVisible(false);
  }
});

chrome.tabs.onAttached.addListener((id, info) => {
  if (id !== tabId) return;
  windowId = info.newWindowId;
  send({ type: "rehost", title: document.title });
});

// --- Arayüz ---

function setUrl(url, typed = true) {
  currentUrl = url;
  if (document.activeElement !== $("address")) $("address").value = url;
  // Sekme yenilenince aynı sayfa açılsın. Bu adres Chrome geçmişine yazılır; bazı cihazlar parolayı
  // adresle gönderdiği için sayfanın kendi gittiği adreslerin sorgu kısmı saklanmaz.
  const kept = new URL(url);
  kept.username = kept.password = "";
  if (!typed) kept.search = kept.hash = "";
  history.replaceState(null, "", "#" + encodeURIComponent(kept.href));
}

function updateButtons(state) {
  $("back").disabled = !state.canGoBack;
  $("forward").disabled = !state.canGoForward;
}

function showPanel(title, text, action, handler) {
  $("panel-title").textContent = title;
  $("panel-text").textContent = text;
  $("panel-action").hidden = !action;
  $("panel-action").textContent = action ?? "";
  $("panel-action").onclick = handler;
  $("panel").hidden = false;
}

function hidePanel() {
  $("panel").hidden = true;
}

function askApproval(url, hostname) {
  disconnect(); // Onay paneli IE penceresinin altında kalmasın.
  updateButtons({});
  $("refresh").disabled = true;
  setUrl(url);
  document.title = hostname;
  showPanel(`${hostname} IE ile açılsın mı?`,
    "IE motoru ve ActiveX eklentileri, bilgisayarınızda sizin yetkinizle program çalıştırabilir. " +
    "Yalnızca tanıdığınız cihaz ve siteleri onaylayın.",
    "Onayla ve aç", async () => {
      await saveSite(hostname, { ieMode: Number($("mode").value), bits: Number($("bits").value), home: homeUrl(url) });
      await openInIe(url);
    });
}

// Aynı anda tek bildirim görünür; önemlisi (küçük sayı) ötekinin yerini alır.
const PRIORITY = { blocked: 0, error: 0, content: 1, plugin: 2, health: 3 };
let noticeKind = null;

function showNotice(text, kind = "error", actions = []) {
  if (noticeKind && PRIORITY[kind] > PRIORITY[noticeKind]) return;
  noticeKind = kind;
  $("notice-text").textContent = text;
  $("notice-actions").replaceChildren(...actions.map(([label, run]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.onclick = run;
    return button;
  }));
  $("notice").hidden = false; // Üst çubuk büyür, ResizeObserver IE alanını aşağı kaydırır.
}

function hideNotice() {
  noticeKind = null;
  $("notice").hidden = true;
}

/** content: sayfanın içindeki çerçeve veya betik; değilse ana gezinme. */
function showBlocked({ url, content }) {
  if (!isWebUrl(url)) {
    showNotice(`Desteklenmeyen bağlantı engellendi: ${url.slice(0, 80)}`);
    return;
  }
  const { hostname } = new URL(url);
  showNotice(`Onaylı olmayan site engellendi: ${hostname}`, content ? "content" : "blocked", [
    [content ? "Onayla ve yenile" : "Onayla ve aç", async () => {
      // Yalnızca içerik için onaylanan sunucu (ör. betik deposu) normal sekmede açılınca yönlendirilmesin.
      const known = Object.hasOwn(await getSites(), hostname);
      await saveSite(hostname, known ? {} : content ? { auto: false, content: true } : { home: homeUrl(url) });
      send({ type: "allow", host: hostname });
      await openInIe(content ? currentUrl : url);
    }],
  ]);
}

// --- Sayfa ipuçları ---

let health = null;

async function showHealth(message) {
  if (!isWebUrl(message.url)) return;
  health = message;
  const { hostname } = new URL(message.url);
  const site = (await getSites())[hostname];
  if (!site || health !== message) return;
  if (message.file) $("help-file").textContent = message.file;
  if (["plugin", "health"].includes(noticeKind)) hideNotice(); // Önceki sayfanın ipucu.

  const mute = (topic) => ["Bir daha gösterme", async () => { await quietSite(hostname, topic); hideNotice(); }];
  if (message.otherBits && !message.missing) {
    showNotice(`Bu sayfanın eklentisi ${message.otherBits} bit olarak kurulu.`, "plugin", [
      [`${message.otherBits} bit ile aç`, () => change({ bits: message.otherBits })]]);
  } else if (site.bits === 64 && (message.missing || message.asks || message.blank || message.errors > 0)) {
    // Kamera eklentilerinin neredeyse hepsi 32 bit; 64 bitte sorun varsa önce onu dene.
    showNotice("Sayfa 64 bitte düzgün açılmadı. Çoğu kameranın eklentisi 32 bittir.", "plugin", [
      ["32 bit ile aç", () => change({ bits: 32 })]]);
  } else if ((message.missing || message.asks) && !site.quiet.includes("plugin")) {
    showNotice(message.missing ? "Bu sayfanın kamera eklentisi (ActiveX) bilgisayarda kurulu değil."
      : `Sayfa eklenti kurulmasını istiyor: ${message.file}`, "plugin", [
      ["Nasıl kurulur?", () => { hideNotice(); $("help").hidden = false; }], mute("plugin")]);
  } else if ((message.blank || message.errors > 0) && !site.quiet.includes("health")) {
    const next = nextMode(site.ieMode);
    showNotice((message.blank ? "Sayfa boş görünüyor." : `Sayfada ${message.errors} betik hatası oluştu.`)
      + " Bozuksa başka bir IE sürümü deneyin.", "health", [
      [`IE ${next} ile dene`, () => change({ ieMode: next })],
      ["Sorun yok", async () => { await quietSite(hostname, "health"); hideNotice(); }]]);
  }
}

/** Eski cihazlarda en sık işe yarayan sıra. */
function nextMode(mode) {
  const order = [11, 9, 8, 7, 10];
  return order[(order.indexOf(mode) + 1) % order.length];
}

$("help-toggle").onclick = () => { $("help").hidden = !$("help").hidden; };
$("help-close").onclick = () => { $("help").hidden = true; };
$("help-download").onclick = () => {
  if (!currentUrl) return;
  // Yalnızca cihazın kendisinden indir; sayfadaki bağlantı başka bir siteye gidiyorsa kullanıcıya bırak.
  const device = new URL(currentUrl);
  const link = health?.link && new URL(health.link).hostname === device.hostname ? health.link : null;
  openNormally(link ?? `${device.origin}/${health?.file || "IE_Plugins.exe"}`);
};
$("help-report").onclick = () => {
  // Adres veya cihaz adı eklenmez; kayıt herkese açık olur.
  const query = new URLSearchParams({ template: "cihaz.yml", "ie-surumu": `IE ${$("mode").value}`, bit: `${$("bits").value} bit`,
    surum: chrome.runtime.getManifest().version });
  $("help-report").href = `${REPORT_URL}?${query}`;
};

// --- Tam ekran ve kısayollar ---

let stateBeforeFullscreen = "normal";

async function setFullscreen(on) {
  const { state } = await chrome.windows.get(windowId);
  if (on === (state === "fullscreen")) return;
  if (on) stateBeforeFullscreen = state;
  await chrome.windows.update(windowId, { state: on ? "fullscreen" : stateBeforeFullscreen });
  await syncFullscreen();
}

/** Kullanıcı F11 ile girip çıkmış da olabilir; tek doğru kaynak pencerenin kendi durumu. */
async function syncFullscreen() {
  const on = (await chrome.windows.get(windowId)).state === "fullscreen";
  if (on === document.body.classList.contains("full")) return;
  document.body.classList.toggle("full", on);
  $("fullscreen").title = on ? "Tam ekrandan çık (Esc)" : "Tam ekran (F11)";
  if (on) {
    document.activeElement?.blur(); // Odak veya fare çubukta kalırsa çubuk gizlenmez.
    $("header").classList.remove("open");
  }
  send({ type: "fullscreen", on });
}

// :hover kullanılmıyor: tam ekran düğmesine basıldığında fare zaten çubuğun üstündedir.
$("header").addEventListener("pointerenter", () => $("header").classList.add("open"));
$("header").addEventListener("pointerleave", () => $("header").classList.remove("open"));

const isFullscreen = () => document.body.classList.contains("full");
$("fullscreen").onclick = () => setFullscreen(!isFullscreen());
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && isFullscreen()) setFullscreen(false);
});

/** IE alanı odaktayken basılan tarayıcı kısayolları yardımcı programdan gelir. */
async function runShortcut(name) {
  const tabs = await chrome.tabs.query({ windowId });
  const index = tabs.findIndex((t) => t.id === tabId);
  const activate = (target) => target && chrome.tabs.update(target.id, { active: true });
  const number = /^tab-(\d)$/.exec(name)?.[1];
  if (number) return activate(number === "9" ? tabs.at(-1) : tabs[number - 1]);
  switch (name) {
    case "new-tab": return chrome.tabs.create({ windowId });
    case "close-tab": return chrome.tabs.remove(tabId);
    case "new-window": return chrome.windows.create({});
    case "next-tab": return activate(tabs[(index + 1) % tabs.length]);
    case "previous-tab": return activate(tabs.at(index - 1));
    case "address":
      if (isFullscreen()) await setFullscreen(false);
      $("address").focus();
      return $("address").select();
    case "fullscreen": return setFullscreen(!isFullscreen());
    case "exit-fullscreen": return setFullscreen(false);
  }
}

function openNormally(url) {
  return chrome.runtime.sendMessage({ type: "open-normal", url });
}

$("bar").addEventListener("submit", (event) => {
  event.preventDefault();
  const url = parseUserUrl($("address").value);
  if (!url) {
    showNotice("Geçerli bir http veya https adresi yazın.");
    return;
  }
  $("address").blur();
  openInIe(url);
});
$("back").onclick = () => send({ type: "back" });
$("forward").onclick = () => send({ type: "forward" });
$("refresh").onclick = () => send({ type: "refresh" });
$("options").onclick = () => chrome.runtime.openOptionsPage();
$("chrome").onclick = () => {
  if (currentUrl) openNormally(currentUrl);
};
$("notice-close").onclick = hideNotice;

/** Açık sitenin ayarını değiştirip sayfayı yeni ayarla açar. */
async function change(settings) {
  if (!currentUrl) return;
  const { hostname } = new URL(currentUrl);
  if (!Object.hasOwn(await getSites(), hostname)) return; // Onay verilince kaydedilir.
  await saveSite(hostname, settings);
  await openInIe(currentUrl);
}
$("mode").onchange = () => change({ ieMode: Number($("mode").value) });
$("bits").onchange = () => change({ bits: Number($("bits").value) });

for (const mode of IE_MODES) $("mode").add(new Option(`IE ${mode}`, String(mode)));
for (const bits of BITS) $("bits").add(new Option(`${bits} bit`, String(bits)));

const tab = await chrome.tabs.getCurrent();
tabId = tab.id;
windowId = tab.windowId;
visible = tab.active;
await syncFullscreen();

window.addEventListener("hashchange", () => {
  const url = decodeURIComponent(location.hash.slice(1));
  if (isWebUrl(url)) openInIe(url);
});
const initial = decodeURIComponent(location.hash.slice(1));
if (isWebUrl(initial)) await openInIe(initial);
else $("address").focus();
