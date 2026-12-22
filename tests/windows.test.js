// Gerçek Windows + Chromium + kurulu yardımcı program ile uçtan uca test.
// Önce install.ps1 çalıştırılmış ve test ActiveX denetimi (tests/activex) kaydedilmiş olmalı.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { ID, SHOTS, sleep, probe, reports, waitReport, hostWindow, checkAligned, launch, step, start, finish, crash, getStage } = require("./windows-lib");

(async () => {
  const base = `http://127.0.0.1:${await start()}`;
  const context = await launch();
  const page = await context.newPage();
  const stage = () => getStage(page);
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
    if (shot.covered) return "ekran başka pencereyle kaplı, IE penceresinden okundu";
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

  // localhost farklı, 127.0.0.9 aynı IE bölgesinde: motor ikisini farklı yollardan denetler.
  for (const [name, pathname, host] of [["çerçeve", "/frame", "localhost"], ["çerçeve, aynı bölge", "/frame-ip", "127.0.0.9"],
    ["yönlendirme", "/yonlendir", "localhost"], ["yönlendirme, aynı bölge", "/yonlendir-ip", "127.0.0.9"]]) {
    await step(`Onaysız site engellenir (${name})`, async () => {
      const from = await go(pathname);
      await page.getByText(`Onaylı olmayan site engellendi: ${host}`).waitFor({ timeout: 10000 });
      const button = await page.locator("#notice-actions button").first().textContent();
      await sleep(1000);
      assert.ok(!reports.slice(from).some((r) => r.ad === "disarikod"), "Onaysız sayfanın betiği çalıştı");
      if (pathname.startsWith("/frame")) assert.equal(button, "Onayla ve yenile");
      await page.click("#notice-close");
    });
  }

  await step("Onaysız sunucunun betiği onaylanınca çalışır, resmi hep yüklenir", async () => {
    assert.equal(await waitReport("kaynak", await go("/kaynak")), "betik=hayir resim=evet");
    const from = reports.length;
    await page.getByRole("button", { name: "Onayla ve yenile" }).click();
    assert.equal(await waitReport("kaynak", from), "betik=evet resim=evet");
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

  finish();
})().catch(crash);
