/**
 * Breathing check, end to end (signed-in parent): upload → count from the replay → result → survives a reload;
 * and "I can't count" never gives a reassuring result.
 *   E2E_VIDEO=<path to a ~60 s chest video> node tests/e2e/breathing.cjs
 * Without E2E_VIDEO it uses the first video of the respiratory-rate dataset if it is on this machine.
 */
const fs = require("node:fs");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, launchBrowser, userPage, sleep, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const r = reporter("Breathing check");

function findVideo() {
  if (process.env.E2E_VIDEO && fs.existsSync(process.env.E2E_VIDEO)) return process.env.E2E_VIDEO;
  const root = "D:/MBZUAI app/Project research/Video Dataset for Respiratory Rate Counting in Chi/Video Files";
  if (!fs.existsSync(root)) return null;
  for (const site of fs.readdirSync(root)) for (const id of fs.readdirSync(path.join(root, site))) {
    const f = fs.readdirSync(path.join(root, site, id)).find((x) => x.endsWith(".mp4"));
    if (f) return path.join(root, site, id, f);
  }
  return null;
}
const tid = (id) => `[data-testid='${id}']`;
/** Click by test id through the DOM (no mouse coordinates). */
const press = async (page, id) => (await page.waitForSelector(tid(id), { timeout: 30000 })).evaluate((b) => b.click());
/** How far (px) the "continue without counting" button moves while the replay loads. It must stay put, or taps miss. */
async function buttonShiftWhileVideoLoads(page) {
  return page.evaluate(async () => {
    const y = () => {
      const b = document.querySelector("[data-testid='breath-cant-count']");
      return b ? b.getBoundingClientRect().top + window.scrollY : null;
    };
    const first = y();
    const t0 = Date.now();
    while ((document.querySelector("video")?.readyState || 0) < 1 && Date.now() - t0 < 15000) await new Promise((res) => setTimeout(res, 50));
    await new Promise((res) => setTimeout(res, 300));
    const last = y();
    return first == null || last == null ? null : Math.abs(last - first);
  });
}

async function toCounting(page, video, measure = false) {
  await page.goto(`${BASE}/breathing`, { waitUntil: "networkidle0", timeout: 120000 });
  await page.evaluate(() => sessionStorage.clear());
  await page.reload({ waitUntil: "networkidle0" });
  await sleep(800); // let React attach its handlers
  await press(page, "band-6"); // 2–11 months
  await page.waitForSelector(tid("breath-danger"));
  await press(page, "breath-none");
  await press(page, "mode-upload");
  const input = await page.waitForSelector('input[type="file"][accept="video/*"]');
  await input.uploadFile(video);
  await page.waitForSelector(tid("breath-count"), { timeout: 30000 });
  const shift = measure ? await buttonShiftWhileVideoLoads(page) : null;
  // Like a parent, wait until the replay has loaded before tapping anything below it.
  await page.waitForFunction(() => (document.querySelector("video")?.readyState || 0) >= 1, { polling: 200, timeout: 30000 });
  return shift;
}

(async () => {
  const video = findVideo();
  if (!video) { console.log("No test video — set E2E_VIDEO to a chest video. Skipping."); return; }
  const { browser, close } = await launchBrowser();
  const startedAt = new Date();
  try {
    const { page } = await userPage(browser, DEMO.mentor, { width: 520, height: 1300 });

    // danger sign → emergency immediately
    await page.goto(`${BASE}/breathing`, { waitUntil: "networkidle0" });
    await page.evaluate(() => sessionStorage.clear());
    await page.reload({ waitUntil: "networkidle0" });
    await sleep(800);
    await press(page, "band-1"); // under 2 months
    await page.waitForSelector(tid("breath-danger"));
    await press(page, "danger-chest_indrawing");
    const em = await page.waitForSelector(tid("breath-emergency"), { timeout: 5000 }).then((e) => e.evaluate((x) => x.innerText)).catch(() => "");
    r.check("A danger sign gives the emergency message at once, with a 1122 button", em.includes("This is an emergency") && !!(await page.$(`${tid("breath-emergency")} a[href='tel:1122']`)));

    // count from the replay
    const shift = await toCounting(page, video, true);
    r.check("The buttons under the replay don't jump when the video loads (so taps don't miss)", shift != null && shift < 2, `moved ${shift} px`);
    await press(page, "breath-start-counting");
    await page.waitForFunction(() => { const v = document.querySelector("video"); return v && !v.paused && v.currentTime > 0; }, { timeout: 30000 });
    await page.evaluate(() => { document.querySelector("video").playbackRate = 8; }); // test speed only
    const tap = await page.waitForSelector(tid("breath-tap"));
    for (let i = 0; i < 40; i++) { await tap.evaluate((b) => b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))); await sleep(60); }
    await page.waitForSelector(tid("breath-bpm"), { timeout: 60000 });
    const counted = await page.$eval(tid("breath-bpm"), (e) => (e.innerText.match(/(\d+) breaths \/ minute/) || [])[1]);
    r.check("Counting from the replay gives breaths per minute in VIDEO time (slow-motion safe)", counted === "40", `${counted}/min for 40 taps over the 1-minute clip`);
    await press(page, "breath-see-result");
    await page.waitForFunction(() => document.body.innerText.includes("What was measured"), { timeout: 180000 });
    const text = await page.evaluate(() => document.body.innerText);
    r.check("40/min at 6 months gives 'below the fast-breathing limit'", text.includes("below the fast-breathing limit"));
    r.check("The result never says 'normal'", !/\bnormal\b/i.test(text));
    r.check("The result is saved to the parent's record", text.includes("Saved to the child"));

    // survives a reload
    await page.reload({ waitUntil: "networkidle0" });
    await sleep(1000);
    r.check("The result survives a page reload", await page.evaluate(() => document.body.innerText.includes("restored after the page reloaded")));

    // can't count
    await toCounting(page, video);
    await press(page, "breath-cant-count");
    await page.waitForFunction(() => document.body.innerText.includes("What was measured"), { timeout: 180000 });
    const t2 = await page.evaluate(() => document.body.innerText);
    r.check("Without a count the result is never reassuring (asks to count, or says fast)", /Please count the breaths|Fast breathing/.test(t2) && !t2.includes("below the fast-breathing limit"));
    r.check("No page errors", page.__errors.length === 0, page.__errors.slice(0, 2).join(" | "));
  } finally {
    const u = await prisma.user.findUnique({ where: { phone: DEMO.mentor } });
    const del = await prisma.breathCheck.deleteMany({ where: { userId: u.id, createdAt: { gte: startedAt } } });
    console.log(`(cleaned up ${del.count} test checks)`);
    await prisma.$disconnect();
    await close();
    r.done();
  }
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
