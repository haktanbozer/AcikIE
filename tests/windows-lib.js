// Windows testlerinin ortak araçları: test cihazı (HTTP sunucusu), pencere ölçümü, adım kaydı.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const EXTENSION = process.env.EXTENSION_DIR || "C:\\Program Files (x86)\\AcikIE\\extension";
const ID = "kijkombhnnemopihfahiijcmijlngpbk";
const SHOTS = path.resolve("test-output");
const CLSID = "7A0C1D52-6A53-4E0B-9C5E-2F6C1B7E4D11";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function probe(action, ...args) {
  const out = execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File",
    path.join(__dirname, "probe.ps1"), "-Action", action, ...args.map(String)], { encoding: "utf8" });
  return JSON.parse(out);
}

// --- Test cihazı: sayfalar sonuçlarını /rapor adresine yazar ---
const reports = [];
const report = (name, js) => `<script>
  function yaz(ad, veri) { new Image().src = '/rapor?ad=' + ad + '&veri=' + encodeURIComponent(veri) + '&t=' + (new Date()).getTime(); }
  window.onload = function () { try { yaz('${name}', (function () { ${js} })()); } catch (e) { yaz('${name}', 'HATA ' + e.message); } };
</script>`;
// Eklentiyi hazır olana kadar yoklar; onload anındaki durumu ve hazır olma süresini ayrıca bildirir.
const RETRY = `<script>function dene(son) {
  var c = document.getElementById('cam'), t = new Date().getTime(), ilk = '';
  function bir() { var ad = 'Login'; try { var a = c.Login('kanal1'); ad = 'Bits'; return a + '|' + c.Bits; } catch (e) { return 'HATA ' + ad + ': ' + e.message + ' rs=' + c.readyState; } }
  function yokla() { var s = bir(); if (!ilk) ilk = s; var ms = new Date().getTime() - t;
    if (s.indexOf('HATA') < 0 || ms > 5000) yaz(son, s + '#' + ms + '#' + ilk); else setTimeout(yokla, 50); }
  yokla(); return ilk; }</script>`;
const PAGES = {
  "/": `<!DOCTYPE html><title>Test DVR</title><h1>Test DVR</h1>${report("ana", "return document.documentMode + '|' + navigator.userAgent;")}`,
  "/kim": `<!DOCTYPE html><title>Kim</title>${report("kim", "return location.hostname + '|' + document.documentMode;")}`,
  "/activex": `<title>ActiveX</title><object id="cam" classid="clsid:${CLSID}" width="400" height="200"></object>
    ${report("activex", "return dene('activexson');")}${RETRY}`,
  "/activex64": `<title>ActiveX 64</title><object id="cam" classid="clsid:7A0C1D52-6A53-4E0B-9C5E-2F6C1B7E6411" width="400" height="200"></object>
    ${report("activex64", "return dene('activex64son');")}${RETRY}`,
  "/eksik": `<title>Giriş</title><object classid="clsid:11111111-2222-3333-4444-555555555555" width="10" height="10"></object>
    <p>Please install IE ActiveX: IE_Plugins.exe from CD or download from internet</p>`,
  "/eksik-frame": `<title>Giriş</title><iframe src="/uyari" width="500"></iframe>`,
  "/uyari": `<p>Please install IE ActiveX: IE_Plugins.exe from CD or download from internet</p>`,
  "/uyarikutusu": `<title>Uyarı</title><script>window.onload = function () { setTimeout(function () { alert("dikkat"); }, 100); };</script>`,
  "/betikle": `<title>Betikle</title><body><p>Kamera</p><div id="k"></div><script>
    var k = document.getElementById('k');
    k.innerHTML = '<object id="cam" classid="clsid:${CLSID}" width="400" height="200"></object>';
    window.onload = function () { try { yaz('betikle', document.getElementById('cam').Login('x')); } catch (e) { k.innerHTML = ''; } };
  </script>${"<script>function yaz(ad, veri) { new Image().src = '/rapor?ad=' + ad + '&veri=' + veri + '&t=' + (new Date()).getTime(); }</script>"}`,
  "/bos": `<title>Boş</title><body></body>`,
  "/popup": `<title>Popup açan</title>${report("popup", "var w = window.open('/pencere', 'kayit', 'width=400,height=300'); return w ? 'acildi' : 'yok';")}
    <script>function geri(x) { yaz('opener', x); }</script>`,
  "/pencere": `<title>Kayıt izleme</title><script>window.onload = function () { window.opener.geri('merhaba'); setTimeout(function () { window.close(); }, 6000); };</script>`,
  "/frame": `<title>Çerçeve</title><iframe src="http://localhost:PORT/disari"></iframe>`,
  "/kilit": `<title>Kilitlenen</title><object id="cam" classid="clsid:${CLSID}" width="400" height="200"></object>
    ${report("kilit", "setTimeout(function () { document.getElementById('cam').Hang(12000); }, 500); return 'basladi';")}`,
  "/frame-ip": `<title>Çerçeve</title><iframe src="http://127.0.0.9:PORT/disari"></iframe>`,
  "/kaynak": `<title>Kaynak</title><script src="http://localhost:PORT/dis.js"></script><img id="r" src="http://localhost:PORT/dis.gif">
    ${report("kaynak", "return 'betik=' + (window.disBetik ? 'evet' : 'hayir') + ' resim=' + (document.getElementById('r').width === 7 ? 'evet' : 'hayir');")}`,
  "/form": `<title>Giriş</title><body style="margin:0"><form action="/girdi"><input id="k" name="k" style="position:absolute;left:20px;top:20px;width:200px">
    <input type="password" name="p" style="position:absolute;left:20px;top:60px;width:200px"><input type="submit" style="position:absolute;top:100px"></form>${report("form", "return 'hazir';")}`,
  "/popkisa": `<title>P</title>${report("popkisa", "window.open('/kapan', '_blank', 'width=300,height=200'); return 1;")}`,
  "/kapan": `<title>K</title><script>window.onload = function () { setTimeout(function () { window.close(); }, 100); };</script>`,
  "/video": `<title>Canlı</title><object id="cam" classid="clsid:${CLSID}" width="600" height="360"></object>
    ${report("video", "var c = document.getElementById('cam'); c.Play(); setInterval(function () { yaz('kare', c.Frames); }, 10000); return 'basladi';")}`,
  "/gec": `<!DOCTYPE html><title>Geç</title>${report("gec", "return document.documentMode;")}`,
  "/betikhatasi": `<title>Betik hatası</title><script>olmayanFonksiyon();</script>${report("betik", "return 'devam';")}`,
};
const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/rapor") {
    reports.push({ ad: url.searchParams.get("ad"), veri: url.searchParams.get("veri") });
    res.writeHead(204).end();
  } else if (url.pathname === "/girdi") {
    reports.push({ ad: "girdi", veri: `${url.searchParams.get("k")}|${url.searchParams.get("p")}` });
    res.end("tamam");
  } else if (url.pathname === "/disari") {
    reports.push({ ad: "disari", veri: req.headers.host });
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(`<body>disari<script>new Image().src = 'http://127.0.0.1:${server.address().port}/rapor?ad=disarikod&veri=calisti';</script>`);
  } else if (url.pathname === "/dis.js") {
    res.writeHead(200, { "Content-Type": "text/javascript" }).end("window.disBetik = 1;");
  } else if (url.pathname === "/dis.gif") {
    const gif = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
    gif[6] = 7; // Mantıksal genişlik: yüklendiği, boş resim ölçüsünden ayırt edilsin.
    res.writeHead(200, { "Content-Type": "image/gif" }).end(gif);
  } else if (url.pathname === "/yonlendir" || url.pathname === "/yonlendir-ip") {
    const target = url.pathname === "/yonlendir" ? "localhost" : "127.0.0.9";
    res.writeHead(302, { Location: `http://${target}:${server.address().port}/disari` }).end();
  } else if (url.pathname === "/parola") {
    const ok = req.headers.authorization === "Basic " + Buffer.from("admin:12345").toString("base64");
    if (ok) reports.push({ ad: "parola", veri: "girildi" });
    res.writeHead(ok ? 200 : 401, { "WWW-Authenticate": 'Basic realm="DVR"' }).end();
  } else if (PAGES[url.pathname]) {
    // "/gec": geç yanıt veren cihaz.
    setTimeout(() => {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(PAGES[url.pathname].replaceAll("PORT", server.address().port));
    }, url.pathname === "/gec" ? 4000 : 0);
  } else res.writeHead(404).end();
});

async function waitReport(ad, from = 0, ms = 20000) {
  for (let t = 0; t < ms; t += 100) {
    const found = reports.slice(from).find((r) => r.ad === ad);
    if (found) return found.veri;
    await sleep(100);
  }
  assert.fail(`'${ad}' raporu gelmedi. Gelenler: ${JSON.stringify(reports.slice(from))}`);
}

const hostWindow = (list) => list.find((w) => w.process.startsWith("AcikIE.Host") && w.title === "AcikIE" && w.w > 100);

/**
 * IE penceresi, eklentinin ayırdığı alanla çakışıyor ve Chrome'un üstünde mi? Yer, Chrome penceresinin
 * alt kenarından hesaplanır; programın kullandığı iç pencere sekme taşınınca yanlış bildirebiliyor.
 */
function checkAligned(stage) {
  const list = probe("list"); // Üstten alta sıralı.
  const host = hostWindow(list);
  assert.ok(host?.visible, "IE penceresi görünmüyor: " + JSON.stringify(list));
  const chrome = list.find((w) => w.hwnd === host.owner);
  assert.ok(chrome, "Chrome penceresi bulunamadı: " + JSON.stringify(list));
  const gap = {
    left: host.x - chrome.clientX - (chrome.clientW - stage.width) / 2,
    bottom: host.y + host.h - chrome.clientBottom + (chrome.clientW - stage.width) / 2, // Edge kenar boşluğu width: host.w - stage.width, height: host.h - stage.height,
  };
  for (const [k, v] of Object.entries(gap)) assert.ok(Math.abs(v) <= 1, `Konum kaymış (${k}=${v}): ${JSON.stringify({ host, chrome, stage })}`);
  assert.ok(list.indexOf(host) < list.indexOf(chrome), "IE penceresi Chrome'un arkasında");
  return host;
}

async function launch(options = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "acikie-"));
  return chromium.launchPersistentContext(profile, {
    ...(process.env.BROWSER_PATH && !options.channel
      ? { executablePath: process.env.BROWSER_PATH } : { channel: options.channel || "chromium" }), headless: false, viewport: null,
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`, "--window-size=900,620", "--window-position=20,20", ...(options.args || [])],
  });

}

// Bir adım bozulsa da devam et: tek çalıştırmada tüm sorunlar görünsün.
const failures = [];
const step = async (name, run) => {
  try {
    const note = await run();
    console.log(`✓ ${name}${note ? ` (${note})` : ""}`);
    if (note && process.env.GITHUB_ACTIONS) console.log(`::notice title=${name}::${note}`);
  } catch (e) {
    failures.push(name);
    console.log(`✗ ${name}\n${e.stack}`);
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=${name}::${e.message.slice(0, 1500).replace(/%/g, "%25").replace(/\r?\n/g, "%0A")}`);
    try { console.log(JSON.stringify(probe("list").filter((w) => w.process === "AcikIE.Host" && w.visible))); } catch {}
    try { probe("shot", "-Path", path.join(SHOTS, `hata-${failures.length}.png`)); } catch {}
  }
};


async function start() {
  fs.mkdirSync(SHOTS, { recursive: true });
  await new Promise((r) => server.listen(0, r));
  return server.address().port;
}

function finish() {
  server.close();
  server.closeAllConnections();
  console.log(failures.length ? `\n${failures.length} adım başarısız: ${failures.join(", ")}` : "\nTüm adımlar geçti.");
  process.exit(failures.length ? 1 : 0);
}

function crash(e) {
  console.error(e);
  console.log(`::error title=Test çalışmadı::${String(e.message).slice(0, 1500).replace(/\r?\n/g, "%0A")}`);
  process.exit(1);
}

const getStage = (page) => page.evaluate(() => {
  const r = document.getElementById("stage").getBoundingClientRect();
  return { width: Math.round(r.width * devicePixelRatio), height: Math.round(r.height * devicePixelRatio) };
});

module.exports = { ID, SHOTS, sleep, probe, reports, waitReport, hostWindow, checkAligned, launch, step, start, finish, crash, getStage };
