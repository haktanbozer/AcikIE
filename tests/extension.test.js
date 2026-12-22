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
    fs.writeFileSync(path.join(hosts, "com.acikie.host.json"), JSON.stringify({
      name: "com.acikie.host", description: "test", type: "stdio",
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
      await page.locator("#notice-allow").click();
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
