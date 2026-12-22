import { IE_MODES, getSites, isWebUrl, parseUserUrl, saveSite } from "./sites.js";

const HOST_NAME = "com.acikie.host";
const $ = (id) => document.getElementById(id);
const stage = $("stage");

let port = null;
let ready = false;
let currentUrl = "";
let blocked = null; // { url, content }: content ise sayfanın içindeki çerçeve veya betik.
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
  hidePanel();
  setUrl(url);
  const ieMode = sites[hostname].ieMode;
  // IE sürümü işlem başına sabittir; sürüm değişiyorsa yeni işlem gerekir.
  if (port && Number($("mode").value) === ieMode && ready) {
    send({ type: "allow", host: hostname });
    send({ type: "navigate", url });
    return;
  }
  $("mode").value = String(ieMode);
  connect(url, ieMode, Object.keys(sites));
}

function connect(url, ieMode, allowedHosts) {
  disconnect();
  const current = chrome.runtime.connectNative(HOST_NAME);
  port = current;
  current.onMessage.addListener((message) => {
    if (port === current) onHostMessage(message);
  });
  current.onDisconnect.addListener(() => {
    const reason = chrome.runtime.lastError?.message ?? "";
    if (port === current) onHostLost(reason);
  });
  send({ type: "open", url, ieMode, allowedHosts });
  sendBounds();
  send({ type: "visibility", visible });
  updateButtons({});
}

function onHostMessage(message) {
  switch (message.type) {
    case "ready":
      ready = true;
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
window.addEventListener("resize", sendBounds);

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
  $("panel-action").textContent = action;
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
      await saveSite(hostname, { ieMode: Number($("mode").value) });
      await openInIe(url);
    });
}

function showNotice(text, allow = false) {
  $("notice-text").textContent = text;
  $("notice-allow").hidden = !allow;
  $("notice").hidden = false; // Üst çubuk büyür, ResizeObserver IE alanını aşağı kaydırır.
}

function hideNotice() {
  $("notice").hidden = true;
}

function showBlocked({ url, content }) {
  // Ana gezinme engeli, aynı anda gelen içerik engelinden önemlidir.
  if (content && blocked && !blocked.content && !$("notice").hidden) return;
  blocked = { url, content };
  $("notice-allow").textContent = content ? "Onayla ve yenile" : "Onayla ve aç";
  if (isWebUrl(url)) showNotice(`Onaylı olmayan site engellendi: ${new URL(url).hostname}`, true);
  else showNotice(`Desteklenmeyen bağlantı engellendi: ${url.slice(0, 80)}`);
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
  if (currentUrl) chrome.tabs.create({ url: currentUrl });
};
$("notice-close").onclick = hideNotice;
$("notice-allow").onclick = async () => {
  const { url, content } = blocked;
  const { hostname } = new URL(url);
  await saveSite(hostname, {});
  send({ type: "allow", host: hostname });
  await openInIe(content ? currentUrl : url);
};
$("mode").onchange = async () => {
  if (!currentUrl) return;
  const { hostname } = new URL(currentUrl);
  if (!Object.hasOwn(await getSites(), hostname)) return; // Onay verilince kaydedilir.
  await saveSite(hostname, { ieMode: Number($("mode").value) });
  disconnect();
  await openInIe(currentUrl);
};

for (const mode of IE_MODES) $("mode").add(new Option(`IE ${mode}`, String(mode)));

const tab = await chrome.tabs.getCurrent();
tabId = tab.id;
windowId = tab.windowId;
visible = tab.active;

const initial = decodeURIComponent(location.hash.slice(1));
if (isWebUrl(initial)) await openInIe(initial);
else $("address").focus();
