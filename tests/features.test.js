// 0.4 özellikleri gerçek Windows'ta: 64 bit ActiveX, eksik eklenti, kısayollar, tam ekran, otomatik açma.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { ID, SHOTS, sleep, probe, reports, waitReport, checkAligned, launch, step, start, finish, crash, getStage } = require("./windows-lib");

const viewer = (url) => `chrome-extension://${ID}/viewer.html#${encodeURIComponent(url)}`;
const hostOf = () => probe("list").find((w) => w.process.startsWith("AcikIE.Host") && w.title === "AcikIE" && w.w > 100);

(async () => {
  const base = `http://127.0.0.1:${await start()}`;
  const context = await launch();
  const page = await context.newPage();
  const go = async (pathname) => {
    const from = reports.length;
    await page.fill("#address", base + pathname);
    await page.press("#address", "Enter");
    return from;
  };
  const reset = () => page.evaluate(() => chrome.storage.local.set({ sites: { "127.0.0.1": { ieMode: 11 } } }));
  const clickIe = async () => {
    const host = hostOf();
    probe("responsive", "-Window", host.owner, "-X", host.x + 420, "-Y", host.y + 300);
    await sleep(400);
  };
  await page.goto(viewer("x:"));
  await reset();

  await step("64 bit eklenti algılanır, tek tıkla 64 bitte çalışır ve görünür", async () => {
    await go("/activex64");
    const button = page.getByRole("button", { name: "64 bit ile aç" });
    await button.waitFor({ timeout: 40000 }); // Bilgisayardaki ilk açılış yavaş olabilir.
    const from = reports.length;
    await button.click();
    const result = await waitReport("activex64son", from);
    assert.match(result, /^baglandi:kanal1\|64#/);
    await sleep(800);
    assert.equal(hostOf().process, "AcikIE.Host64");
    checkAligned(await getStage(page));
    assert.ok(probe("shot", "-Path", path.join(SHOTS, "activex64.png")).red > 200);
    return result;
  });

  await step("64 bitte 32 bit eklenti için 32 bit önerilir", async () => {
    await go("/activex");
    const button = page.getByRole("button", { name: "32 bit ile aç" });
    await button.waitFor({ timeout: 15000 });
    const from = reports.length;
    await button.click();
    const result = await waitReport("activexson", from);
    assert.match(result, /^baglandi:kanal1\|32#/);
    await sleep(2800);
    assert.equal(await page.locator("#notice").isVisible(), false, await page.locator("#notice-text").textContent());
    return result;
  });

  await step("64 bitte betikle yazılıp kaldırılan 32 bit eklenti de tanınır", async () => {
    await page.selectOption("#bits", "64");
    await sleep(1500);
    await go("/betikle");
    await page.getByText("eklentisi 32 bit olarak kurulu").waitFor({ timeout: 15000 });
    const from = reports.length;
    await page.getByRole("button", { name: "32 bit ile aç" }).click();
    assert.equal(await waitReport("betikle", from), "baglandi:x");
  });

  await step("64 bitte bozuk sayfada önce 32 bit önerilir", async () => {
    await page.selectOption("#bits", "64");
    await sleep(1500);
    await go("/betikhatasi");
    await page.getByRole("button", { name: "32 bit ile aç" }).click({ timeout: 15000 });
    await page.getByRole("button", { name: "IE 9 ile dene" }).waitFor({ timeout: 15000 });
    await reset();
    await waitReport("form", await go("/form"));
  });

  await step("IE uyarı penceresi açıkken yeni adres anlaşılır bildirim verir veya açılır", async () => {
    await go("/uyarikutusu");
    await sleep(1500);
    const from = await go("/form");
    const told = page.getByText("IE bir uyarı penceresi gösteriyor").waitFor({ timeout: 8000 }).then(() => "bildirdi", () => "");
    const opened = waitReport("form", from, 8000).then(() => "açıldı", () => "");
    const result = (await told) || (await opened);
    assert.ok(result);
    // Uyarıyı kapat, aynı adres artık açılmalı.
    if (result === "bildirdi") {
      const box = probe("list").find((w) => w.process.startsWith("AcikIE.Host") && w.visible && w.cls === "#32770");
      assert.ok(box, "Uyarı penceresi bulunamadı");
      probe("responsive", "-Window", box.hwnd, "-X", box.x + 40, "-Y", box.y + 12);
      probe("type", "-Text", "{ENTER}");
      await sleep(600);
      await waitReport("form", await go("/form"));
    }
    return result;
  });

  await step("Kurulu olmayan eklenti ve istenen dosya algılanır", async () => {
    await go("/eksik");
    await page.getByText("eklentisi (ActiveX) bilgisayarda kurulu değil").waitFor({ timeout: 15000 });
    await page.getByRole("button", { name: "Nasıl kurulur?" }).click();
    assert.equal(await page.locator("#help-file").textContent(), "IE_Plugins.exe");
    await sleep(600);
    checkAligned(await getStage(page));
    probe("shot", "-Path", path.join(SHOTS, "yardim.png"));
    await page.click("#help-close");
  });

  await step("Çerçeve içindeki kurulum uyarısı algılanır", async () => {
    await go("/eksik-frame");
    await page.getByText("Sayfa eklenti kurulmasını istiyor: IE_Plugins.exe").waitFor({ timeout: 15000 });
  });

  await step("Betik hatasında başka IE sürümü önerilir ve uygulanır", async () => {
    await go("/betikhatasi");
    const button = page.getByRole("button", { name: "IE 9 ile dene" });
    await button.waitFor({ timeout: 15000 });
    const from = reports.length;
    await button.click();
    await waitReport("betik", from);
    assert.equal(await page.inputValue("#mode"), "9");
    await reset();
  });

  await step("Boş sayfa algılanır", async () => {
    await go("/bos");
    await page.getByText("Sayfa boş görünüyor").waitFor({ timeout: 15000 });
  });

  await waitReport("form", await go("/form"));
  await sleep(500);

  await step("Ctrl+T yeni sekme açar, yazılanlar tarayıcıya gider", async () => {
    await clickIe();
    const [tab] = await Promise.all([context.waitForEvent("page", { timeout: 6000 }), Promise.resolve(probe("type", "-Text", "^t"))]);
    await sleep(800);
    assert.equal(hostOf().visible, false, "IE alanı yeni sekmenin üstünde kaldı");
    assert.equal(probe("foreground"), hostOf().owner, "Odak tarayıcıya geçmedi");
    await tab.close();
    await page.bringToFront();
    await sleep(600);
    checkAligned(await getStage(page));
  });

  await step("Ctrl+Tab sekme değiştirir, Ctrl+L adres çubuğunu seçer", async () => {
    const other = await context.newPage();
    await page.bringToFront();
    await sleep(600);
    await clickIe();
    probe("type", "-Text", "^{TAB}");
    await sleep(800);
    assert.equal(hostOf().visible, false);
    await other.close();
    await page.bringToFront();
    await sleep(600);
    await clickIe();
    probe("type", "-Text", "^l");
    await sleep(400);
    probe("type", "-Text", "yeni7");
    await sleep(400);
    assert.equal(await page.inputValue("#address"), "yeni7");
  });

  await step("AltGr karakterleri ve normal yazı sayfada kalır", async () => {
    await waitReport("form", await go("/form"));
    await sleep(500);
    const host = hostOf();
    probe("responsive", "-Window", host.owner, "-X", host.x + 80, "-Y", host.y + 32);
    await sleep(400);
    const tabs = context.pages().length;
    const from = reports.length;
    probe("type", "-Text", "ab^%tcd{TAB}x{ENTER}"); // Ctrl+Alt+T = AltGr+T: sekme açmamalı.
    assert.match(await waitReport("girdi", from, 6000), /^ab.*cd\|x$/);
    assert.equal(context.pages().length, tabs);
  });

  await step("Odak IE alanındayken sürüm değişimi ve çökme tarayıcıyı arkaya atmaz", async () => {
    for (const [name, act] of [["sürüm", () => page.selectOption("#mode", "9")], ["çökme", () => execFileSync("taskkill", ["/F", "/IM", "AcikIE.Host.exe"])]]) {
      await waitReport("form", await go("/form"));
      await sleep(400);
      await clickIe();
      const { owner } = hostOf();
      act();
      await sleep(2000);
      const list = probe("list"), front = probe("foreground");
      const ok = front === owner || list.some((w) => w.hwnd === front && w.owner === owner);
      assert.ok(ok, `${name}: öndeki pencere ${front}, tarayıcı ${owner}`);
    }
    await reset();
    await page.getByRole("button", { name: "Yeniden aç" }).click();
    await sleep(1500);
  });

  await step("Tam ekran: çubuk gizlenir, Esc ile çıkılır", async () => {
    await waitReport("activex", await go("/activex"));
    await sleep(500);
    await page.click("#fullscreen");
    await sleep(1800);
    assert.equal(await page.evaluate(() => document.getElementById("header").getBoundingClientRect().height), 5);
    const size = await getStage(page);
    const host = checkAligned(size);
    const screen = probe("shot", "-Path", path.join(SHOTS, "tam-ekran.png"));
    assert.ok(host.w === screen.width && host.h >= screen.height - 8, JSON.stringify({ host, screen }));
    probe("responsive", "-Window", host.owner, "-X", 600, "-Y", 500);
    await sleep(400);
    probe("type", "-Text", "{ESC}");
    await sleep(1800);
    const after = checkAligned(await getStage(page));
    assert.ok(after.h < host.h - 50, "Tam ekrandan çıkılmadı");
  });

  await step("F11 IE alanı odaktayken çalışır", async () => {
    await clickIe();
    probe("type", "-Text", "{F11}");
    await sleep(1800);
    assert.equal(await page.evaluate(() => document.body.classList.contains("full")), true);
    probe("type", "-Text", "{F11}");
    await sleep(1800);
    assert.equal(await page.evaluate(() => document.body.classList.contains("full")), false);
    checkAligned(await getStage(page));
  });

  await step("Onaylı adres normal sekmede yazılınca IE ile açılır", async () => {
    const tab = await context.newPage();
    const from = reports.length;
    await tab.goto(base + "/").catch(() => {});
    const agents = () => reports.slice(from).filter((r) => r.ad === "ana").map((r) => (/Trident/.test(r.veri) ? "IE" : "tarayıcı"));
    for (let i = 0; i < 100 && !agents().includes("IE"); i++) await sleep(100);
    assert.ok(agents().includes("IE"), String(agents()));
    await tab.close();
    return `yükleyenler: ${agents()}`;
  });

  await step("'Normal sekmede aç' IE'ye geri dönmez", async () => {
    await page.bringToFront();
    const from = await go("/");
    await waitReport("ana", from);
    const second = reports.length;
    await page.click("#chrome");
    assert.match(await waitReport("ana", second), /Chrome/);
  });

  await step("Ctrl+W yalnızca IE sekmesini kapatır", async () => {
    await page.bringToFront();
    await sleep(600);
    await clickIe();
    const tabs = context.pages().length;
    await Promise.all([page.waitForEvent("close", { timeout: 6000 }), Promise.resolve(probe("type", "-Text", "^w"))]);
    await sleep(800);
    assert.equal(context.pages().length, tabs - 1);
  });

  await context.close();
  finish();
})().catch(crash);
