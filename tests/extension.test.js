// Eklentiyi gerçek Chromium'da, sahte yardımcı programla dener. Çalıştırma: node tests/extension.test.js
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const EXTENSION = path.resolve(__dirname, "../extension");
const ID = "kijkombhnnemopihfahiijcmijlngpbk";
const VIEWER = `chrome-extension://${ID}/viewer.html`;
const at = (url) => `${VIEWER}#${encodeURIComponent(url)}`;

(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "acikie-"));
  const hosts = path.join(profile, "NativeMessagingHosts");
  const logFile = path.join(profile, "messages.log");
  process.env.ACIKIE_TEST_LOG = logFile;
  fs.writeFileSync(logFile, "");
  const messages = () => fs.readFileSync(logFile, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const waitFor = async (test, what) => {
    for (let i = 0; i < 60; i++) {
      const found = messages().find((m, i) => test(m, i));
      if (found) return found;
      await new Promise((r) => setTimeout(r, 50));
    }
    assert.fail(`Beklenen mesaj gelmedi: ${what}\n${JSON.stringify(messages(), null, 1)}`);
  };

  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium", headless: true, viewport: null,
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`, "--window-size=1200,800"],
  });
  context.setDefaultTimeout(6000);
  const errors = [];
  context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  const step = async (name, run) => { await run(); console.log("✓", name); };

  try {
    const page = await context.newPage();

    await step("onaysız site yardımcı programı başlatmaz", async () => {
      await page.goto(at("http://192.168.1.108/"));
      await page.getByText("192.168.1.108 IE ile açılsın mı?").waitFor();
      assert.equal(messages().length, 0);
      if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, "onay.png") });
    });

    await step("yardımcı program yoksa kurulum mesajı gösterir", async () => {
      await page.getByRole("button", { name: "Onayla ve aç" }).click();
      await page.getByText("Yardımcı program bulunamadı").waitFor();
      if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, "kurulum-yok.png") });
    });

    fs.mkdirSync(hosts, { recursive: true });
    for (const name of ["com.acikie.host", "com.acikie.host64"]) fs.writeFileSync(path.join(hosts, `${name}.json`), JSON.stringify({
      name, description: "test", type: "stdio",
      path: path.join(__dirname, "fake-host.py"), allowed_origins: [`chrome-extension://${ID}/`],
    }));

    await step("onaylı siteyi açar, konumu ve görünürlüğü bildirir", async () => {
      await page.getByRole("button", { name: "Yeniden dene" }).click();
      const open = await waitFor((m) => m.type === "open", "open");
      assert.equal(open.url, "http://192.168.1.108/");
      assert.equal(open.ieMode, 11);
      assert.deepEqual(open.allowedHosts, ["192.168.1.108"]);
      const b = await waitFor((m) => m.type === "bounds", "bounds");
      const real = await page.evaluate(() => {
        const r = document.getElementById("stage").getBoundingClientRect();
        return { y: r.top, w: r.width, vw: innerWidth, vh: innerHeight, h: r.height };
      });
      assert.ok(b.y > 30 && b.x === 0 && b.y + b.height === real.vh, JSON.stringify({ b, real }));
      assert.equal(b.viewportWidth, real.vw);
      assert.equal((await waitFor((m) => m.type === "visibility", "visibility")).visible, true);
      await page.waitForFunction(() => document.title.startsWith("Başlık"));
    });

    await step("sekme değişince gizler, dönünce gösterir", async () => {
      const other = await context.newPage();
      await other.bringToFront();
      await waitFor((m) => m.type === "visibility" && !m.visible, "gizle");
      await page.bringToFront();
      await waitFor((m, i) => m.type === "visibility" && m.visible && messages().slice(0, i).some((x) => x.type === "visibility" && !x.visible), "göster");
      await other.close();
    });

    await step("aynı sitede adres çubuğu yeni işlem açmadan gezinir", async () => {
      await page.fill("#address", "192.168.1.108/sayfa2");
      await page.press("#address", "Enter");
      await waitFor((m) => m.type === "navigate" && m.url === "http://192.168.1.108/sayfa2", "navigate");
      await page.waitForFunction(() => !document.getElementById("back").disabled);
      await page.click("#back");
      await waitFor((m) => m.type === "back", "back");
      assert.equal(messages().filter((m) => m.type === "open").length, 1);
    });

    await step("engellenen site bildirilir, IE alanı aşağı kayar, onaylanınca açılır", async () => {
      const before = messages().filter((m) => m.type === "bounds").at(-1);
      await page.fill("#address", "192.168.1.108/dis-link");
      await page.press("#address", "Enter");
      await page.getByText("Onaylı olmayan site engellendi: baska.test").waitFor();
      await waitFor((m) => m.type === "bounds" && m.y > before.y, "kaymış konum");
      if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, "engel.png") });
      await page.getByRole("button", { name: "Onayla ve aç" }).click();
      await waitFor((m) => m.type === "allow" && m.host === "baska.test", "allow");
      await waitFor((m) => m.type === "navigate" && m.url === "http://baska.test/x", "navigate");
    });

    await step("engellenen sayfa içeriği onaylanınca sayfa yenilenir", async () => {
      const url = "http://192.168.1.108/dis-betik";
      await page.fill("#address", url);
      await page.press("#address", "Enter");
      await page.getByRole("button", { name: "Onayla ve yenile" }).click();
      await waitFor((m) => m.type === "allow" && m.host === "cdn.test", "allow");
      await waitFor((m, i) => m.type === "navigate" && m.url === url && messages().slice(0, i).some((x) => x.host === "cdn.test"), "yenileme");
      assert.ok(!messages().some((m) => m.url === "http://cdn.test/a.js"));
      await page.click("#notice-close");
    });

    await step("IE sürümü değişince yeni işlem açılır, eskisi kapanır", async () => {
      const first = messages().find((m) => m.type === "open").pid;
      await page.selectOption("#mode", "8");
      await waitFor((m) => m.type === "open" && m.ieMode === 8 && m.pid !== first, "IE8 open");
      await waitFor((m) => m.type === "eof" && m.pid === first, "eski işlem eof");
    });

    await step("çökme sonrası yeniden açma düğmesi çıkar", async () => {
      await page.fill("#address", "baska.test/cokme");
      await page.press("#address", "Enter");
      await page.getByText("IE penceresi kapandı").waitFor();
    });

    await step("ayarlar sayfasından onay kaldırılır", async () => {
      const options = await context.newPage();
      await options.goto(`chrome-extension://${ID}/options.html`);
      const row = options.getByRole("row", { name: /baska\.test/ });
      await row.getByRole("button", { name: "Kaldır" }).click();
      await row.waitFor({ state: "detached" });
      if (process.env.SHOTS) await options.screenshot({ path: path.join(process.env.SHOTS, "siteler.png") });
      await options.goto(at("http://baska.test/"));
      await options.getByText("baska.test IE ile açılsın mı?").waitFor();
    });

    // Yönlendirme ilk gezinmeyi iptal ettiği için waitForURL kullanılamıyor.
    const arrives = async (p, url) => {
      for (let i = 0; i < 80 && p.url() !== url; i++) await p.waitForTimeout(50);
      assert.equal(p.url(), url);
    };
    const site = (host) => page.evaluate(async (h) => (await chrome.storage.local.get("sites")).sites[h], host);
    const type = async (p, url) => { await p.fill("#address", url); await p.press("#address", "Enter"); };
    const count = (test) => messages().filter(test).length;

    await step("eklenti kurulu değilse yardım gösterir, susturulabilir", async () => {
      await page.goto(at("http://192.168.1.108/eklenti-yok"));
      await page.getByText("eklentisi (ActiveX) bilgisayarda kurulu değil").waitFor();
      await page.getByRole("button", { name: "Nasıl kurulur?" }).click();
      assert.equal(await page.locator("#help-file").textContent(), "IE_Plugins.exe");
      if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, "yardim.png") });
      await page.click("#help-close");
      await page.reload();
      await page.getByRole("button", { name: "Bir daha gösterme" }).click();
      await page.locator("#notice").waitFor({ state: "hidden" }); // Kaydedildi.
      await page.reload();
      await page.waitForFunction(() => document.title.startsWith("Başlık"));
      await page.waitForTimeout(300);
      assert.equal(await page.locator("#notice").isVisible(), false);
    });

    await step("cihaz bildirimi adres içermez", async () => {
      await page.click("#help-toggle");
      const href = await page.evaluate(() => { const a = document.getElementById("help-report"); a.addEventListener("click", (e) => e.preventDefault()); a.click(); return a.href; });
      assert.match(href, /template=cihaz\.yml/);
      assert.ok(!href.includes("192.168"), href);
      await page.click("#help-close");
    });

    await step("eklenti 64 bit ise tek tıkla 64 bit programa geçer", async () => {
      const before = count((m) => m.type === "open");
      await type(page, "192.168.1.108/diger-bit");
      await page.getByRole("button", { name: "64 bit ile aç" }).click();
      await page.waitForFunction(() => document.getElementById("bits").value === "64");
      for (let i = 0; i < 40 && count((m) => m.type === "open") === before; i++) await page.waitForTimeout(50);
      assert.equal((await site("192.168.1.108")).bits, 64);
      assert.equal(count((m) => m.type === "open"), before + 1);
    });

    await step("betik hatasında sıradaki IE sürümünü önerir", async () => {
      await page.selectOption("#mode", "11");
      await type(page, "192.168.1.108/hatali"); // Site şu an 64 bit: önce 32 bit önerilmeli.
      await page.getByRole("button", { name: "32 bit ile aç" }).click();
      await page.getByText("3 betik hatası").waitFor();
      await page.getByRole("button", { name: "IE 9 ile dene" }).click();
      await page.getByRole("button", { name: "IE 8 ile dene" }).waitFor();
      assert.equal((await site("192.168.1.108")).ieMode, 9);
      await page.getByRole("button", { name: "Sorun yok" }).click();
      await page.locator("#notice").waitFor({ state: "hidden" });
      assert.deepEqual((await site("192.168.1.108")).quiet, ["plugin", "health"]);
    });

    await step("onaylı adres normal sekmede yazılınca AcikIE'de açılır", async () => {
      const p = await context.newPage();
      await p.goto("http://192.168.1.108/canli").catch(() => {});
      await arrives(p, at("http://192.168.1.108/canli"));
      await p.close();
    });

    await step("'Normal sekmede aç' ve kapatılan otomatik açma yönlendirmez", async () => {
      const [normal] = await Promise.all([context.waitForEvent("page"), page.click("#chrome")]);
      await normal.waitForTimeout(1500);
      assert.ok(!normal.url().startsWith("chrome-extension:"), normal.url());
      await normal.close();
      const options = await context.newPage();
      await options.goto(`chrome-extension://${ID}/options.html`);
      await options.getByLabel("192.168.1.108 otomatik açılsın").uncheck();
      await options.waitForTimeout(200);
      const p = await context.newPage();
      await p.goto("http://192.168.1.108/canli").catch(() => {});
      await p.waitForTimeout(800);
      assert.ok(!p.url().startsWith(`chrome-extension://${ID}`), p.url());
      await p.close();
      await options.close();
    });

    await step("onaysız adres normal sekmede yönlendirilmez", async () => {
      const p = await context.newPage();
      await p.goto("http://192.168.1.77/").catch(() => {});
      await p.waitForTimeout(500);
      assert.ok(!p.url().startsWith(`chrome-extension://${ID}`), p.url());
      await p.close();
    });

    await step("cihaz eklenir, adlandırılır ve listeden portuyla açılır", async () => {
      const options = await context.newPage();
      await options.goto(`chrome-extension://${ID}/options.html`);
      await options.fill("#add-name", "Depo kamerası");
      await options.fill("#add-address", "10.0.0.5:8080/giris");
      await options.getByRole("button", { name: "Ekle" }).click();
      await options.getByLabel("192.168.1.108 için isim").fill("Ev DVR");
      await options.getByLabel("192.168.1.108 için isim").press("Tab");
      await options.getByLabel("Ev DVR otomatik açılsın").waitFor();
      if (process.env.SHOTS) await options.screenshot({ path: path.join(process.env.SHOTS, "cihazlar.png") });
      const popup = await context.newPage();
      await popup.setViewportSize({ width: 300, height: 360 });
      await popup.goto(`chrome-extension://${ID}/popup.html`);
      assert.deepEqual(await popup.locator("#devices strong").allTextContents(), ["Depo kamerası", "Ev DVR"]);
      if (process.env.SHOTS) await popup.screenshot({ path: path.join(process.env.SHOTS, "liste.png") });
      const [opened] = await Promise.all([context.waitForEvent("page"), popup.getByRole("button", { name: /Depo kamerası/ }).click()]);
      await arrives(opened, at("http://10.0.0.5:8080/giris"));
      await opened.close();
      await options.close();
    });

    await step("motor meşgulse adres yeni işlemde açılır", async () => {
      const p = await context.newPage();
      const before = count((m) => m.type === "open");
      await p.goto(at("http://192.168.1.108/x"));
      await p.waitForFunction(() => !document.getElementById("refresh").disabled);
      await type(p, "192.168.1.108/mesgul");
      for (let i = 0; i < 60 && count((m) => m.type === "open") < before + 2; i++) await p.waitForTimeout(50);
      assert.equal(messages().filter((m) => m.type === "open").at(-1).url, "http://192.168.1.108/mesgul");
      await p.close();
    });

    await step("kısayollar: yeni sekme, sekme kapatma", async () => {
      const p = await context.newPage();
      const [created] = await Promise.all([context.waitForEvent("page"), p.goto(at("http://192.168.1.108/kisayol-new-tab"))]);
      await created.close();
      await Promise.all([p.waitForEvent("close"), type(p, "192.168.1.108/kisayol-close-tab")]);
    });

    await step("http dışı adres açılmaz, sayfa hatası yok", async () => {
      const p = await context.newPage();
      await p.goto(at("file:///C:/Windows/"));
      assert.equal(await p.locator("#panel").isVisible(), false);
      assert.deepEqual(errors, []);
    });
  } finally {
    await context.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e); process.exit(1); });
