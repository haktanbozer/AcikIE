// Derin denetim: klavye, pencereler arası taşıma, açılış yarışı, sızıntılar ve uzun süreli çalışma.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { ID, sleep, probe, reports, waitReport, hostWindow, checkAligned, launch, step, start, finish, crash, getStage } = require("./windows-lib");

const SOAK_MINUTES = Number(process.env.SOAK_MINUTES || 5);
const stats = () => JSON.parse(execFileSync("powershell", ["-NoProfile", "-Command",
  "ConvertTo-Json -Compress -InputObject @(Get-Process AcikIE.Host -ErrorAction SilentlyContinue | Select-Object Id, @{n='cpu';e={$_.TotalProcessorTime.TotalMilliseconds}}, @{n='mb';e={[math]::Round($_.PrivateMemorySize64/1MB,1)}}, HandleCount)"], { encoding: "utf8" }).trim() || "[]");
const viewer = (url) => `chrome-extension://${ID}/viewer.html#${encodeURIComponent(url)}`;

(async () => {
  const port = await start();
  const base = `http://127.0.0.1:${port}`;
  const context = await launch();
  const page = await context.newPage();
  const go = async (pathname) => {
    const from = reports.length;
    await page.fill("#address", base + pathname);
    await page.press("#address", "Enter");
    return from;
  };
  await page.goto(viewer("x:"));
  await page.evaluate(() => chrome.storage.local.set({ sites: { "127.0.0.1": { ieMode: 11 }, "127.0.0.2": { ieMode: 11 } } }));

  const open = async (tab, limit) => {
    const from = reports.length;
    const t = Date.now();
    try {
      await tab.goto(viewer(base + "/"));
      await waitReport("ana", from, limit);
      return Date.now() - t;
    } finally { await tab.close(); } // Takılırsa sonraki adımları etkilemesin.
  };
  await step("Bilgisayardaki ilk açılış", async () => `${await open(await context.newPage(), 60000)} ms`);

  await step("Arka planda açılan sekme yüklenir, öne gelince görünür", async () => {
    for (let i = 0; i < 5; i++) {
      const from = reports.length;
      const [tab] = await Promise.all([context.waitForEvent("page"),
        page.evaluate((url) => chrome.tabs.create({ url, active: false }), viewer(base + "/"))]);
      try {
        await waitReport("ana", from, 10000);
        assert.ok(!hostWindow(probe("list"))?.visible, "Arka plandaki sekme ekranı kaplıyor");
        await tab.bringToFront();
        await sleep(700);
        checkAligned(await getStage(tab));
      } finally { await tab.close(); }
    }
  });

  await step("Açılış süresi", async () => {
    const times = [];
    for (let i = 0; i < 5; i++) {
      times.push(await open(await context.newPage(), 20000));
    }
    const median = [...times].sort((a, b) => a - b)[2];
    assert.ok(median < 3000, String(times));
    return `ortanca ${median} ms (sırayla ${times.join(", ")})`;
  });

  await page.bringToFront();
  await go("/form");
  await waitReport("form");

  await step("Klavye: kullanıcı adı, Tab, parola, Enter", async () => {
    await sleep(500);
    const host = hostWindow(probe("list"));
    probe("responsive", "-Window", host.owner, "-X", host.x + 80, "-Y", host.y + 32);
    await sleep(400);
    const from = reports.length;
    probe("type", "-Text", "admin{BACKSPACE}n2{TAB}gizli5{ENTER}");
    assert.equal(await waitReport("girdi", from, 6000), "admin2|gizli5");
    await sleep(500);
    assert.ok(!page.url().includes("gizli5"), "Parola sekme adresine (Chrome geçmişine) yazıldı: " + page.url());
  });

  await step("IE alanından Chrome'un adres çubuğuna geçince yazı Chrome'a gider", async () => {
    await page.evaluate(() => { document.getElementById("address").value = ""; });
    const host = hostWindow(probe("list"));
    probe("responsive", "-Window", host.owner, "-X", host.x + 300, "-Y", host.y - 22);
    await sleep(400);
    probe("type", "-Text", "deneme7");
    await sleep(400);
    assert.match(await page.inputValue("#address"), /deneme7/);
  });

  await step("Açılırken adres değiştirilirse son adres kazanır", async () => {
    const lost = [];
    for (let i = 0; i < 6; i++) {
      const tab = await context.newPage();
      const from = reports.length;
      await tab.goto(viewer(base + "/"));
      await tab.waitForFunction(() => !document.getElementById("refresh").disabled);
      await tab.fill("#address", `http://127.0.0.1:${port}/kim`);
      await tab.press("#address", "Enter");
      await sleep(2500);
      const last = reports.slice(from).filter((r) => r.ad === "ana" || r.ad === "kim").at(-1)?.ad;
      if (last !== "kim") lost.push(`${i}:${last}`);
      await tab.close();
    }
    assert.deepEqual(lost, []);
  });

  await step("Sekme, odağı geç gelen başka pencereye taşınınca birlikte gider", async () => {
    await page.bringToFront();
    const before = hostWindow(probe("list")).owner;
    await page.evaluate(async () => {
      const me = await chrome.tabs.getCurrent();
      const other = await chrome.windows.create({ url: "about:blank", left: 90, top: 70, width: 820, height: 560, focused: false });
      await chrome.windows.update(me.windowId, { focused: true });
      await new Promise((r) => setTimeout(r, 500));
      await chrome.tabs.move(me.id, { windowId: other.id, index: -1 });
      await chrome.tabs.update(me.id, { active: true });
      setTimeout(() => chrome.windows.update(other.id, { focused: true }), 700);
    });
    await sleep(3000);
    const host = checkAligned(await getStage(page));
    assert.notEqual(host.owner, before, "IE alanı eski pencerede kaldı");
  });

  await step("Sekme, hiç odaklanmayan pencereye taşınınca da bulunur", async () => {
    const before = hostWindow(probe("list")).owner;
    await page.evaluate(async () => {
      const me = await chrome.tabs.getCurrent();
      const other = await chrome.windows.create({ url: "about:blank", left: 40, top: 50, width: 820, height: 560, focused: false });
      await chrome.windows.update(me.windowId, { focused: true });
      await new Promise((r) => setTimeout(r, 500));
      await chrome.tabs.move(me.id, { windowId: other.id, index: -1 });
      await chrome.tabs.update(me.id, { active: true });
    });
    await sleep(2500);
    const host = checkAligned(await getStage(page));
    assert.notEqual(host.owner, before);
    await page.evaluate(async () => { const me = await chrome.tabs.getCurrent(); await chrome.windows.update(me.windowId, { focused: true }); });
    await sleep(500);
  });

  await step("Hızlı boyutlandırma sonrası konum doğru", async () => {
    probe("resize", "-Window", hostWindow(probe("list")).owner);
    await sleep(800);
    checkAligned(await getStage(page));
  });

  await step("Hızlı sekme geçişi (40 kez) sonrası konum doğru", async () => {
    const other = await context.newPage();
    for (let i = 0; i < 20; i++) { await other.bringToFront(); await sleep(30); await page.bringToFront(); await sleep(30); }
    await other.close();
    await sleep(800);
    checkAligned(await getStage(page));
  });

  await step("F11 tam ekranda konum doğru", async () => {
    const id = await page.evaluate(async () => { const w = await chrome.windows.getCurrent(); await chrome.windows.update(w.id, { state: "fullscreen" }); return w.id; });
    try { await sleep(1500); checkAligned(await getStage(page)); }
    finally { await page.evaluate((w) => chrome.windows.update(w, { state: "normal" }), id); await sleep(1000); }
    checkAligned(await getStage(page));
  });

  const [{ Id: pid }] = stats();
  await step("Açılır pencereler sızıntı yapmaz (40 kez)", async () => {
    const cycle = async (n) => { for (let i = 0; i < n; i++) { await waitReport("popkisa", await go("/popkisa")); await sleep(350); } await sleep(1000); };
    await cycle(10); const a = { ...stats()[0], ...probe("gui", "-X", pid) };
    await cycle(30); const b = { ...stats()[0], ...probe("gui", "-X", pid) };
    const open = probe("list").filter((w) => w.process === "AcikIE.Host" && w.visible && w.w > 100).length;
    const note = `${a.mb} -> ${b.mb} MB, tutamaç ${a.HandleCount} -> ${b.HandleCount}, GDI ${a.gdi} -> ${b.gdi}, USER ${a.user} -> ${b.user}`;
    assert.equal(open, 1, "Açık kalan pencere var; " + note);
    assert.ok(b.mb - a.mb < 20 && b.gdi - a.gdi < 60 && b.user - a.user < 60, note);
    return note;
  });

  await step("Gizli sekmede işlemci kullanımı", async () => {
    await waitReport("activex", await go("/activex"));
    const other = await context.newPage();
    await sleep(2000);
    const [a] = stats(); await sleep(10000); const [b] = stats();
    await other.close();
    await page.bringToFront();
    assert.ok((b.cpu - a.cpu) / 100 < 1);
    return `%${((b.cpu - a.cpu) / 100).toFixed(2)}`;
  });

  await step(`Uzun süreli çalışma (${SOAK_MINUTES} dk, sürekli yenileme)`, async () => {
    const samples = [];
    const end = Date.now() + SOAK_MINUTES * 60000;
    let next = 0, visits = 0;
    while (Date.now() < end) {
      await waitReport(visits % 2 ? "ana" : "activex", await go(visits % 2 ? "/" : "/activex"));
      visits++;
      if (Date.now() >= next) {
        const s = stats();
        assert.equal(s.length, 1);
        samples.push({ ...s[0], ...probe("gui", "-X", pid) });
        next = Date.now() + 30000;
      }
      await sleep(100);
    }
    checkAligned(await getStage(page));
    const mid = samples[Math.floor(samples.length / 2)], last = samples.at(-1);
    const note = `${visits} sayfa; MB ${samples.map((s) => s.mb).join(" ")}; tutamaç ${samples[0].HandleCount} -> ${last.HandleCount}; GDI ${samples[0].gdi} -> ${last.gdi}; USER ${samples[0].user} -> ${last.user}`;
    assert.ok(last.mb - mid.mb < 15 && last.gdi - mid.gdi < 60 && last.user - mid.user < 60, note);
    return note;
  });

  await context.close();
  finish();
})().catch(crash);
