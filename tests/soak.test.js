// Uzun izleme: sürekli çizen ActiveX açık kalırken bellek, tutamaç, kare hızı ve konum izlenir.
const assert = require("node:assert/strict");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { ID, SHOTS, sleep, probe, reports, waitReport, hostWindow, checkAligned, launch, step, start, finish, crash, getStage } = require("./windows-lib");

const MINUTES = Number(process.env.SOAK_MINUTES || 60);
const stats = () => JSON.parse(execFileSync("powershell", ["-NoProfile", "-Command",
  "ConvertTo-Json -Compress -InputObject @(Get-Process AcikIE.Host -ErrorAction SilentlyContinue | Select-Object Id, @{n='cpu';e={$_.TotalProcessorTime.TotalSeconds}}, @{n='mb';e={[math]::Round($_.PrivateMemorySize64/1MB,1)}}, HandleCount)"], { encoding: "utf8" }).trim() || "[]");

(async () => {
  const base = `http://127.0.0.1:${await start()}`;
  const context = await launch();
  const page = await context.newPage();
  await page.goto(`chrome-extension://${ID}/viewer.html#${encodeURIComponent("x:")}`);
  await page.evaluate(() => chrome.storage.local.set({ sites: { "127.0.0.1": { ieMode: 11 } } }));
  await page.fill("#address", base + "/video");
  await page.press("#address", "Enter");
  await waitReport("video");

  await step(`${MINUTES} dakika canlı izleme`, async () => {
    const samples = [];
    const began = Date.now();
    for (let minute = 1; minute <= MINUTES; minute++) {
      await sleep(began + minute * 60000 - Date.now());
      const s = stats();
      assert.equal(s.length, 1, `${minute}. dakikada işlem sayısı ${s.length}`);
      const frames = Number(reports.filter((r) => r.ad === "kare").at(-1).veri);
      samples.push({ ...s[0], ...probe("gui", "-X", s[0].Id), frames });
      if (minute % 5 === 0) {
        // Kullanıcı gibi: başka sekmeye geç, dön, pencereyi taşı.
        const other = await context.newPage();
        await sleep(1500);
        await other.close();
        await page.bringToFront();
        await sleep(800);
        const host = checkAligned(await getStage(page));
        const chrome = probe("list").find((w) => w.hwnd === host.owner);
        probe("move", "-Window", host.owner, "-X", chrome.x + (minute % 10 ? 15 : -15), "-Y", chrome.y);
        await sleep(500);
        checkAligned(await getStage(page));
        console.log(`${minute}. dk: ${JSON.stringify(samples.at(-1))}`);
      }
    }
    probe("shot", "-Path", path.join(SHOTS, "uzun-izleme.png"));
    const early = samples[Math.floor(samples.length / 4)], last = samples.at(-1);
    const seconds = (Date.now() - began) / 1000;
    const every = samples.filter((_, i) => i % Math.ceil(samples.length / 12) === 0).map((s) => s.mb).join(" ");
    const note = `MB ${every} son ${last.mb}; tutamaç ${early.HandleCount} -> ${last.HandleCount}; GDI ${early.gdi} -> ${last.gdi}; USER ${early.user} -> ${last.user}; ${(last.frames / seconds).toFixed(1)} kare/sn; işlemci %${(last.cpu / seconds * 100).toFixed(1)}`;
    assert.ok(last.mb - early.mb < 20 && last.HandleCount - early.HandleCount < 200 && last.gdi - early.gdi < 50 && last.user - early.user < 50, note);
    return note;
  });
  await context.close();
  finish();
})().catch(crash);
