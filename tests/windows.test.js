// Gerçek Windows + Chromium + kurulu yardımcı program ile uçtan uca test.
// Önce install.ps1 çalıştırılmış ve test ActiveX denetimi (tests/activex) kaydedilmiş olmalı.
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
const PAGES = {
  "/": `<!DOCTYPE html><title>Test DVR</title><h1>Test DVR</h1>${report("ana", "return document.documentMode + '|' + navigator.userAgent;")}`,
  "/activex": `<title>ActiveX</title><object id="cam" classid="clsid:${CLSID}" width="400" height="200"></object>
    ${report("activex", "var c = document.getElementById('cam'); return c.Login('kanal1') + '|' + c.Bits;")}`,
  "/popup": `<title>Popup açan</title>${report("popup", "var w = window.open('/pencere', 'kayit', 'width=400,height=300'); return w ? 'acildi' : 'yok';")}
    <script>function geri(x) { yaz('opener', x); }</script>`,
  "/pencere": `<title>Kayıt izleme</title><script>window.onload = function () { window.opener.geri('merhaba'); setTimeout(function () { window.close(); }, 6000); };</script>`,
  "/frame": `<title>Çerçeve</title><iframe src="http://localhost:PORT/disari"></iframe>`,
  "/betikhatasi": `<title>Betik hatası</title><script>olmayanFonksiyon();</script>${report("betik", "return 'devam';")}`,
};
const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/rapor") {
    reports.push({ ad: url.searchParams.get("ad"), veri: url.searchParams.get("veri") });
    res.writeHead(204).end();
  } else if (url.pathname === "/disari") {
    reports.push({ ad: "disari", veri: req.headers.host });
    res.end("disari");
  } else if (url.pathname === "/yonlendir") {
    res.writeHead(302, { Location: `http://localhost:${server.address().port}/disari` }).end();
  } else if (url.pathname === "/parola") {
    const ok = req.headers.authorization === "Basic " + Buffer.from("admin:12345").toString("base64");
    if (ok) reports.push({ ad: "parola", veri: "girildi" });
    res.writeHead(ok ? 200 : 401, { "WWW-Authenticate": 'Basic realm="DVR"' }).end();
  } else if (PAGES[url.pathname]) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(PAGES[url.pathname].replace("PORT", server.address().port));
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

const hostWindow = (list) => list.find((w) => w.process === "AcikIE.Host" && w.title === "AcikIE" && w.w > 100);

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
    bottom: host.y + host.h - chrome.clientBottom, width: host.w - stage.width, height: host.h - stage.height,
  };
  for (const [k, v] of Object.entries(gap)) assert.ok(Math.abs(v) <= 1, `Konum kaymış (${k}=${v}): ${JSON.stringify({ host, chrome, stage })}`);
  assert.ok(list.indexOf(host) < list.indexOf(chrome), "IE penceresi Chrome'un arkasında");
  return host;
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "acikie-"));
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium", headless: false, viewport: null,
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`, "--window-size=900,620", "--window-position=20,20"],
  });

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

  const page = await context.newPage();
  const stage = () => page.evaluate(() => {
    const r = document.getElementById("stage").getBoundingClientRect();
    return { width: Math.round(r.width * devicePixelRatio), height: Math.round(r.height * devicePixelRatio) };
  });
  const go = async (pathname) => {
    const from = reports.length;
    await page.fill("#address", base + pathname);
    await page.press("#address", "Enter");
    return from;
  };

  await step("Sayfa IE 11 motoruyla açılır", async () => {
    await page.goto(`chrome-extension://${ID}/viewer.html#${encodeURIComponent(base + "/")}`);
    await page.getByRole("button", { name: "Onayla ve aç" }).click();
    const veri = await waitReport("ana");
    assert.match(veri, /^11\|.*Trident\/7/);
    await page.waitForFunction(() => document.title === "Test DVR");
    return veri;
  });

  await step("IE alanı sekmede doğru yerde", async () => {
    await sleep(500);
    const host = checkAligned(await stage());
    probe("shot", "-Path", path.join(SHOTS, "sayfa.png"));
    return `${host.w}x${host.h}`;
  });

  await step("Pencere taşınınca IE alanı takip eder", async () => {
    const host = hostWindow(probe("list"));
    const times = probe("track", "-Window", host.owner);
    assert.ok(times.length > 0 && times.every((t) => t >= 0 && t < 400), JSON.stringify(times));
    const sorted = [...times].sort((a, b) => a - b);
    return `ortanca ${sorted[sorted.length >> 1]} ms, en çok ${sorted.at(-1)} ms`;
  });

  await step("Sekme değişince gizlenir, dönünce gelir", async () => {
    const other = await context.newPage();
    await other.bringToFront();
    await sleep(600);
    assert.equal(hostWindow(probe("list")).visible, false);
    await other.close();
    await page.bringToFront();
    await sleep(600);
    checkAligned(await stage());
  });

  await step("Simge durumunda gizlenir, geri gelir", async () => {
    const { owner } = hostWindow(probe("list"));
    probe("minimize", "-Window", owner);
    await sleep(600);
    assert.equal(hostWindow(probe("list")).visible, false);
    probe("restore", "-Window", owner);
    await sleep(1000);
    checkAligned(await stage());
  });

  await step("Sekme yeni pencereye taşınınca birlikte gider", async () => {
    const before = hostWindow(probe("list")).owner;
    await context.newPage(); // Eski pencere kapanmasın.
    await page.evaluate(async () => {
      const tab = await chrome.tabs.getCurrent();
      await chrome.windows.create({ tabId: tab.id, left: 80, top: 60, width: 850, height: 600, focused: true });
    });
    await sleep(2000);
    const host = checkAligned(await stage());
    assert.notEqual(host.owner, before);
    probe("shot", "-Path", path.join(SHOTS, "tasinan-sekme.png"));
  });

  await step("32 bit ActiveX yüklenir, betikten çağrılır ve ekranda görünür", async () => {
    const from = await go("/activex");
    const veri = await waitReport("activex", from);
    assert.equal(veri, "baglandi:kanal1|32");
    await sleep(500);
    const shot = probe("shot", "-Path", path.join(SHOTS, "activex.png"));
    assert.ok(shot.red > 200, "Denetim ekranda görünmüyor: " + JSON.stringify(shot));
  });

  await step("window.open penceresi açılır ve ana sayfaya ulaşır", async () => {
    const from = await go("/popup");
    assert.equal(await waitReport("popup", from), "acildi");
    assert.equal(await waitReport("opener", from), "merhaba");
    const popup = probe("list").find((w) => w.process === "AcikIE.Host" && w.visible && w.title.includes("Kayıt izleme"));
    assert.ok(popup, "Pencere görünmüyor");
    await sleep(7000);
    assert.ok(!probe("list").some((w) => w.visible && w.title.includes("Kayıt izleme")), "window.close çalışmadı");
  });

  await step("Betik hatası pencere açmaz", async () => {
    const from = await go("/betikhatasi");
    assert.equal(await waitReport("betik", from), "devam");
  });

  await step("Onaysız siteye çerçeve engellenir", async () => {
    const from = await go("/frame");
    await page.getByText("Onaylı olmayan site engellendi: localhost").waitFor({ timeout: 10000 });
    assert.ok(!reports.slice(from).some((r) => r.ad === "disari"));
    await page.click("#notice-close");
  });

  await step("Onaysız siteye yönlendirme engellenir", async () => {
    await go("/yonlendir");
    await page.getByText("Onaylı olmayan site engellendi: localhost").waitFor({ timeout: 10000 });
    await page.click("#notice-close");
  });

  for (const mode of [10, 9, 8, 7]) {
    await step(`IE ${mode} modu`, async () => {
      if (mode === 10) {
        const from = await go("/");
        await waitReport("ana", from);
      }
      const from = reports.length;
      await page.selectOption("#mode", String(mode));
      const veri = await waitReport("ana", from);
      assert.equal(veri.split("|")[0], String(mode), veri);
    });
  }

  await step("Parola penceresi (Basic) çıkar", async () => {
    await go("/parola");
    await sleep(4000);
    const shot = probe("shot", "-Path", path.join(SHOTS, "parola.png"));
    return `ekran ${shot.width}x${shot.height}; görüntü: parola.png`;
  });

  await step("Tarayıcı kapanınca yardımcı program kalmaz", async () => {
    await context.close();
    await sleep(4000);
    const left = execFileSync("tasklist", ["/FI", "IMAGENAME eq AcikIE.Host.exe", "/NH"], { encoding: "utf8" });
    assert.ok(!left.includes("AcikIE.Host"), left);
  });

  server.close();
  server.closeAllConnections();
  console.log(failures.length ? `\n${failures.length} adım başarısız: ${failures.join(", ")}` : "\nTüm adımlar geçti.");
  process.exit(failures.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  console.log(`::error title=Test çalışmadı::${String(e.message).slice(0, 1500).replace(/\r?\n/g, "%0A")}`);
  process.exit(1);
});
