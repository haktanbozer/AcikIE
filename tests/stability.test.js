// Kararlılık ve kaynak kullanımı: kilitlenme, çökme, eşzamanlı sekmeler, bellek, ölçekleme, Edge.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { ID, SHOTS, sleep, probe, reports, waitReport, hostWindow, checkAligned, launch, step, start, finish, crash, getStage } = require("./windows-lib");

const ps = (command) => execFileSync("powershell", ["-NoProfile", "-Command", command], { encoding: "utf8" }).trim();
const hosts = () => JSON.parse(ps("ConvertTo-Json -Compress -InputObject @(Get-Process AcikIE.Host -ErrorAction SilentlyContinue | Select-Object Id, @{n='cpu';e={$_.TotalProcessorTime.TotalMilliseconds}}, @{n='mb';e={[math]::Round($_.PrivateMemorySize64/1MB,1)}}, HandleCount)") || "[]");
const viewer = (url) => `chrome-extension://${ID}/viewer.html#${encodeURIComponent(url)}`;
const approve = (page, sites) => page.evaluate((s) => chrome.storage.local.set({ sites: s }), sites);

(async () => {
  const port = await start();
  const base = `http://127.0.0.1:${port}`;
  const go = async (page, pathname) => {
    const from = reports.length;
    await page.fill("#address", base + pathname);
    await page.press("#address", "Enter");
    return from;
  };

  let context = await launch();
  let page = await context.newPage();
  await page.goto(viewer("x:"));
  await approve(page, { "127.0.0.1": { ieMode: 11 } });

  await step("Aynı anda açılan sekmeler kendi IE sürümünü alır", async () => {
    const modes = { "127.0.0.2": 7, "127.0.0.3": 8, "127.0.0.4": 9, "127.0.0.5": 10, "127.0.0.6": 11 };
    await approve(page, Object.fromEntries([["127.0.0.1", { ieMode: 11 }], ...Object.entries(modes).map(([h, ieMode]) => [h, { ieMode }])]));
    for (let round = 1; round <= 3; round++) {
      const from = reports.length;
      const tabs = await Promise.all(Object.keys(modes).map(() => context.newPage()));
      await Promise.all(tabs.map((t, i) => t.goto(viewer(`http://${Object.keys(modes)[i]}:${port}/kim`))));
      for (let t = 0; t < 250 && reports.slice(from).filter((r) => r.ad === "kim").length < 5; t++) await sleep(100);
      const got = Object.fromEntries(reports.slice(from).filter((r) => r.ad === "kim").map((r) => r.veri.split("|")));
      await Promise.all(tabs.map((t) => t.close()));
      assert.deepEqual(got, Object.fromEntries(Object.entries(modes).map(([h, m]) => [h, String(m)])), `tur ${round}`);
    }
  });

  await step("Geç yanıt veren cihaz da kendi IE sürümünü alır", async () => {
    const from = reports.length;
    const slow = await context.newPage();
    await slow.goto(viewer(`http://127.0.0.2:${port}/gec`));
    await sleep(1500);
    const fast = await context.newPage();
    await fast.goto(viewer(`http://127.0.0.6:${port}/kim`));
    assert.equal(await waitReport("kim", from), "127.0.0.6|11");
    assert.equal(await waitReport("gec", from), "7");
    assert.equal(await slow.locator("#back").isDisabled(), true, "Boş belge geçmişe eklendi");
    await slow.close();
    await fast.close();
  });

  await page.bringToFront();
  await page.goto("about:blank");
  await page.goto(viewer(base + "/"));
  await waitReport("ana");

  await step("Boştayken işlemci kullanımı düşük", async () => {
    await sleep(3000);
    const [a] = hosts(); await sleep(8000); const [b] = hosts();
    const percent = (b.cpu - a.cpu) / 80;
    assert.ok(percent < 2, `%${percent}`);
    return `%${percent.toFixed(2)} işlemci, ${b.mb} MB`;
  });

  await step("Uzun gezinmede bellek birikmez", async () => {
    const visit = async (n) => { for (let i = 0; i < n; i++) await waitReport(i % 2 ? "ana" : "activex", await go(page, i % 2 ? "/" : "/activex")); };
    await visit(30); const [a] = hosts();
    await visit(80); const [b] = hosts();
    assert.ok(b.mb - a.mb < 25 && b.HandleCount - a.HandleCount < 200, JSON.stringify({ a, b }));
    return `${a.mb} -> ${b.mb} MB, tutamaç ${a.HandleCount} -> ${b.HandleCount}`;
  });

  await step("Eklenti kilitlenince Chrome kullanılabilir kalır", async () => {
    await page.bringToFront();
    await page.evaluate(() => { document.getElementById("options").addEventListener("mousedown", () => { window.tiklandi = Date.now(); }); chrome.runtime.openOptionsPage = () => {}; });
    const { owner } = hostWindow(probe("list"));
    const chrome = probe("list").find((w) => w.hwnd === owner);
    const target = await page.evaluate(() => { const r = document.getElementById("options").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, h: innerHeight }; });
    const click = async () => {
      await page.evaluate(() => { window.tiklandi = 0; });
      const ms = probe("responsive", "-Window", owner, "-X", Math.round(chrome.clientX + target.x), "-Y", Math.round(chrome.clientBottom - target.h + target.y));
      await sleep(700);
      return { ms, clicked: await page.evaluate(() => Boolean(window.tiklandi)) };
    };
    const normal = await click();
    assert.ok(normal.clicked, "Kilit yokken de tıklama ulaşmıyor, test hatalı: " + JSON.stringify({ normal, chrome, target }));
    await waitReport("kilit", await go(page, "/kilit"));
    await sleep(1200);
    const { ms, clicked } = await click();
    probe("shot", "-Path", path.join(SHOTS, "kilit.png"));
    assert.ok(ms >= 0 && ms < 500 && clicked, JSON.stringify({ ms, clicked }));
    return `yanıt ${ms} ms, tıklama ulaştı`;
  });

  await step("Kilitli eklentinin sekmesi kapanınca işlem kalmaz", async () => {
    const t = Date.now();
    await page.close();
    while (hosts().length && Date.now() - t < 9000) await sleep(200);
    assert.equal(hosts().length, 0);
    return `${((Date.now() - t) / 1000).toFixed(1)} sn`;
  });

  await step("Çöken eklenti bildirilir, yeniden açılır", async () => {
    page = await context.newPage();
    let from = reports.length;
    await page.goto(viewer(base + "/"));
    await waitReport("ana", from);
    ps("Stop-Process -Name AcikIE.Host -Force");
    from = reports.length;
    await page.getByRole("button", { name: "Yeniden aç" }).click();
    await waitReport("ana", from);
  });
  await context.close();

  for (const [name, options] of [["%125 ölçek", { args: ["--force-device-scale-factor=1.25"] }],
    ["%150 ölçek", { args: ["--force-device-scale-factor=1.5"] }], ["Microsoft Edge", { channel: "msedge" }]]) {
    await step(name, async () => {
      context = await launch(options);
      try {
        page = await context.newPage();
        await page.goto(viewer("x:"));
        await approve(page, { "127.0.0.1": { ieMode: 11 } });
        await waitReport("activex", await go(page, "/activex"));
        await sleep(1000);
        checkAligned(await getStage(page));
        const shot = probe("shot", "-Path", path.join(SHOTS, `${options.channel || "olcek-" + options.args[0].slice(-4)}.png`));
        assert.ok(shot.red > 500, JSON.stringify(shot));
        return `kırmızı nokta ${shot.red}`;
      } finally { await context.close(); }
    });
  }
  for (let round = 1; round <= 5; round++) {
    await step(`DevTools yanda açıkken konum doğru (${round})`, async () => {
      context = await launch({ args: ["--auto-open-devtools-for-tabs"] });
      try {
        page = await context.newPage();
        await page.goto(viewer("x:"));
        await approve(page, { "127.0.0.1": { ieMode: 11 } });
        await waitReport("activex", await go(page, "/activex"), 20000);
        await sleep(1500);
        await page.bringToFront(); // DevTools açılırken tarayıcı ilk sekmeyi öne alabiliyor.
        await sleep(1500);
        const list = probe("list"), host = hostWindow(list), size = await getStage(page);
        const chrome = list.find((w) => w.hwnd === host.owner);
        const detail = JSON.stringify({ host, chrome, size });
        assert.ok(chrome.clientW - size.width > 100, "DevTools yanda açılmadı: " + detail);
        assert.ok(host.visible && Math.abs(host.x - chrome.clientX) <= 1 && host.w === size.width
          && host.h === size.height && Math.abs(host.y + host.h - chrome.clientBottom) <= 1, detail);
      } finally { await context.close(); }
    });
  }
  finish();
})().catch(crash);
