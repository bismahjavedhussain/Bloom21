/**
 * Offline mode (installed PWA), end to end, on the PRODUCTION build. The service worker only runs in production.
 *   npm run prod:test       (terminal 1: builds into .next-prod and serves http://localhost:3001)
 *   npm run test:offline    (terminal 2)
 * Simulates a parent losing the connection: both the page and the service worker are taken offline.
 * Signed in as the demo new mother. It only deletes the records it created itself.
 */
process.env.E2E_BASE = process.env.E2E_BASE || "http://localhost:3001";
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, launchBrowser, userPage, sleep, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const r = reporter("Offline mode");
const T0 = new Date();
const TAPS = 27; // a distinctive count, so the clean-up can only ever match this test's breathing record
const QUESTION = "Mera beta 9 mahine ka hai, usay baithna kaise sikhayein? (offline test)";

const tid = (id) => `[data-testid='${id}']`;
/** Click by test id through the DOM. */
const press = async (page, id) => (await page.waitForSelector(tid(id), { timeout: 15000 })).evaluate((b) => b.click());
const has = (page, text) => page.evaluate((t) => document.body.innerText.includes(t), text);
const waitText = (page, text, ms = 15000) =>
  page.waitForFunction((t) => document.body.innerText.includes(t), { polling: 500, timeout: ms }, text).then(() => true).catch(() => false);

/** Take the page AND the service worker offline (puppeteer's offline mode alone does not cover the worker). */
const swSessions = new Map();
async function setOffline(browser, page, offline) {
  await page.setOfflineMode(offline);
  for (const t of browser.targets()) {
    if (t.type() !== "service_worker") continue;
    let s = swSessions.get(t);
    if (!s) { s = await t.createCDPSession(); await s.send("Network.enable"); swSessions.set(t, s); }
    await s.send("Network.emulateNetworkConditions", { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  }
}

/** Navigate. Returns "ok", or the browser's own error when nothing could be shown (Chrome's offline page). */
async function visit(page, path) {
  try {
    await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await sleep(1200); // hydration
    return "ok";
  } catch (e) {
    return `browser error: ${String(e.message || e).split("\n")[0].slice(0, 70)}`;
  }
}

async function ask(page, text) {
  const ta = await page.waitForSelector(tid("sage-input"), { timeout: 15000 });
  await ta.click();
  await ta.type(text);
  await page.keyboard.press("Enter");
}

async function cachedPaths(page) {
  return page.evaluate(async () => {
    const out = [];
    for (const k of await caches.keys()) {
      const c = await caches.open(k);
      for (const req of await c.keys()) out.push({ cache: k, path: new URL(req.url).pathname });
    }
    return out;
  });
}

/** Paths of saved pages whose HTML contains any of the given words. */
async function pagesMentioning(page, words) {
  return page.evaluate(async (ws) => {
    const hits = [];
    for (const k of await caches.keys()) {
      if (!k.includes("pages")) continue;
      const c = await caches.open(k);
      for (const req of await c.keys()) {
        const html = await (await c.match(req)).text();
        if (ws.some((w) => html.includes(w))) hits.push(new URL(req.url).pathname);
      }
    }
    return hits;
  }, words);
}

(async () => {
  try { const res = await fetch(`${BASE}/`); if (!res.ok) throw new Error(String(res.status)); }
  catch { console.error(`No production server at ${BASE}. Start it first with: npm run prod:test`); process.exit(1); }

  const { browser, close } = await launchBrowser();
  const mother = await prisma.user.findUnique({ where: { phone: DEMO.newMother } });
  try {
    const P = await userPage(browser, DEMO.newMother);
    const page = P.page;

    // ---------------------------------------------------------------- online: install
    await visit(page, "/");
    const controlled = await page.waitForFunction(() => !!navigator.serviceWorker?.controller, { polling: 500, timeout: 20000 }).then(() => true).catch(() => false);
    r.check("The service worker installs and takes control", controlled);
    await sleep(3000); // let install-time caching finish
    await visit(page, "/community/newborn"); // a group the parent has opened before
    await page.waitForSelector(tid("community-input"), { timeout: 30000 }).catch(() => null);
    await visit(page, "/sage");

    // ---------------------------------------------------------------- offline
    await setOffline(browser, page, true);
    const probe = await visit(page, "/join");
    r.check("Test validity: the service worker is really offline too", !(probe === "ok" && (await page.$(tid("join-phone")))));

    const home = await visit(page, "/emergency");
    r.check("Emergency help opens offline, with the danger signs", home === "ok" && (await has(page, "Go to hospital immediately")), home);
    r.check("…and the 1122 call button", await page.evaluate(() => !!document.querySelector("a[href='tel:1122']")));
    r.check("An offline banner says what still works", await waitText(page, "You're offline", 5000));
    const start = await visit(page, "/");
    r.check("The start page (/) opens Sage offline", start === "ok" && !!(await page.$(tid("sage-input"))), start);
    const legacy = await visit(page, "/assistant");
    r.check("The old start address (/assistant, from before the rename) opens Sage offline too", legacy === "ok" && !!(await page.$(tid("sage-input"))), legacy);

    const asst = await visit(page, "/sage");
    r.check("Sage opens offline", asst === "ok" && !!(await page.$(tid("sage-input"))), asst);
    if (await page.$(tid("sage-input"))) {
      await ask(page, "bachay ke hont neelay hain aur saans bohat tez hai");
      const alert = await page.waitForSelector(tid("sage-emergency"), { timeout: 8000 }).then((el) => el.evaluate((e) => e.innerText)).catch(() => "");
      r.check("Danger signs typed offline still get the emergency instructions at once", alert.includes("1122"), alert ? "" : "no emergency card");
      await ask(page, QUESTION);
      r.check("An ordinary question offline is saved and clearly marked (no endless spinner)", await waitText(page, "Waiting for internet", 8000));
    } else {
      r.check("Danger signs typed offline still get the emergency instructions at once", false, "assistant did not open");
      r.check("An ordinary question offline is saved and clearly marked (no endless spinner)", false, "assistant did not open");
    }

    const br = await visit(page, "/breathing");
    const brOk = br === "ok" && (await has(page, "How old is the child"));
    r.check("The breathing check opens offline", brOk, br);
    if (brOk) {
      await press(page, "band-1"); // under 2 months
      await press(page, "danger-chest_indrawing");
      r.check("A danger sign gives the emergency message offline", await waitText(page, "This is an emergency", 5000));
      await page.evaluate(() => sessionStorage.clear());
      await visit(page, "/breathing");
      await press(page, "band-6"); // 2–11 months
      await press(page, "breath-none");
      await press(page, "mode-live");
      await press(page, "breath-live-start");
      const tap = await page.waitForSelector(tid("breath-tap"));
      for (let i = 0; i < TAPS; i++) { await tap.evaluate((b) => b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))); await sleep(40); }
      await page.evaluate(() => { const real = Date.now.bind(Date); Date.now = () => real() + 61000; }); // test only: skip to the end of the minute
      await page.waitForFunction(() => { const b = document.querySelector("[data-testid='breath-see-result']"); return b && !b.disabled; }, { polling: 300, timeout: 10000 }).catch(() => null);
      await press(page, "breath-see-result");
      const result = await waitText(page, "below the fast-breathing limit", 10000);
      r.check("Counting breaths works fully offline and gives the result", result);
      r.check("…and says it is kept until back online", await waitText(page, "The result is saved and added to the record", 5000));
    }

    const cm = await visit(page, "/community/newborn");
    const msgs = cm === "ok" ? await page.$$eval("[data-post-id]", (els) => els.length) : 0;
    r.check("A group opened before can still be read offline", cm === "ok" && msgs > 0, `${msgs} messages shown`);
    const input = await page.$(tid("community-input"));
    if (input) {
      await input.type("offline test message");
      const send = await page.waitForSelector(tid("community-send"), { timeout: 5000 }).catch(() => null);
      if (send) await send.evaluate((b) => b.click());
      r.check("Posting offline gives a clear message", await waitText(page, "offline", 6000) || await waitText(page, "Could not reach", 1000));
    } else r.check("Posting offline gives a clear message", false, "composer not shown");

    const reg = await visit(page, "/doctors"); // personal (appointments), so never saved for offline
    r.check("A page that needs internet shows a helpful offline page, not a browser error", reg === "ok" && (await has(page, "1122")) && /offline/i.test(await page.evaluate(() => document.body.innerText)), reg);
    const errs = [...page.__errors];

    // ---------------------------------------------------------------- back online
    await setOffline(browser, page, false);
    await visit(page, "/sage");
    r.check("Back online, the offline banner goes away", !(await has(page, "You're offline")));
    const answered = await page.waitForFunction((q) => {
      const t = document.body.innerText;
      return t.includes(q) && !t.includes("Waiting for internet") && /(baith|sahara|sit|بیٹھ)/i.test(t.split(q).pop() || "");
    }, { polling: 1000, timeout: 150000 }, QUESTION.slice(0, 30)).then(() => true).catch(() => false);
    r.check("The question saved offline is sent automatically and answered", answered);
    let synced = null;
    for (let i = 0; i < 20 && !synced; i++) {
      synced = await prisma.breathCheck.findFirst({ where: { userId: mother?.id, tapBpm: TAPS, createdAt: { gte: T0 } } });
      if (!synced) await sleep(1000);
    }
    r.check("The breathing result saved offline reaches the health record once back online", !!synced && synced.result === "not_fast_by_count", synced ? synced.result : "not synced");

    const cached = await cachedPaths(page);
    const leaks = cached.filter((c) => c.path.startsWith("/api/") || /^\/(admin|child|doctors|settings|join|welcome|my|login|register)(\/|$)/.test(c.path));
    r.check("Live data and private pages are never put in the offline cache", cached.length > 0 && leaks.length === 0, leaks.map((l) => l.path).join(", "));
    // Shared phones: after signing out, no cached page may still show this family's details.
    const personal = ["Fatima", "Hamza"]; // the demo mother's name (account) and her baby's name (Sage's child picker)
    const before = await pagesMentioning(page, personal);
    await page.evaluate(() => fetch("/api/auth/logout", { method: "POST", redirect: "manual" }).catch(() => null)); // what Settings → Sign out sends
    await sleep(4000); // the worker clears the pages and re-saves signed-out copies
    const after = await pagesMentioning(page, personal);
    const stillCached = (await cachedPaths(page)).filter((c) => c.cache.includes("pages")).map((c) => c.path);
    r.check("While signed in, the saved pages do contain the family's details (so the next check means something)", before.length > 0, before.join(", "));
    r.check("Signing out removes the family's details from every saved page", after.length === 0, after.length ? `still in: ${after.join(", ")}` : `signed-out copies kept: ${stillCached.join(", ") || "none"}`);
    r.check("…and pages only that person opened are gone (here a group chat)", !stillCached.includes("/community/newborn"));
    r.check("No page crashes while offline", errs.length === 0, errs.slice(0, 2).join(" | "));
  } finally {
    // Clean up only what this test created.
    if (mother) {
      const bc = await prisma.breathCheck.deleteMany({ where: { userId: mother.id, tapBpm: TAPS, createdAt: { gte: T0 } } });
      const convs = await prisma.conversation.findMany({ where: { userId: mother.id, createdAt: { gte: T0 }, messages: { some: { role: "user", content: { contains: "(offline test)" } } } }, select: { id: true } });
      const cv = await prisma.conversation.deleteMany({ where: { id: { in: convs.map((c) => c.id) } } });
      console.log(`(cleaned up ${bc.count} breathing record and ${cv.count} conversation)`);
    }
    await prisma.$disconnect();
    await close();
    r.done();
  }
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
