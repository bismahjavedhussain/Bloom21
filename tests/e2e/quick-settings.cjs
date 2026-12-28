/**
 * Quick settings → "All settings": opens Settings, shows that it is working while the page is slow, and gets there even
 * when the browser's request never comes back (owner, 2026-12-28: "doesn't load unless the page is loaded again").
 *   node tests/e2e/quick-settings.cjs
 */
const { BASE, DEMO, launchBrowser, userPage, sleep, reporter } = require("./helpers.cjs");

const r = reporter("Quick settings");
const tid = (id) => `[data-testid='${id}']`;

(async () => {
  const { browser, close } = await launchBrowser();
  try {
    const { page } = await userPage(browser, DEMO.mentor, { width: 1366, height: 768 });
    let mode = "";
    await page.setRequestInterception(true);
    page.on("request", (q) => {
      const inApp = q.url().includes("/settings?_rsc");
      if (inApp && mode === "stuck") return; // never answered
      if (inApp && mode === "slow") return void setTimeout(() => q.continue().catch(() => {}), 2500);
      q.continue().catch(() => {});
    });
    const tap = async (m) => {
      mode = "";
      await page.goto(`${BASE}/doctors`, { waitUntil: "domcontentloaded", timeout: 60000 });
      await sleep(1200);
      mode = m;
      await page.click(tid("account"));
      await page.waitForSelector(tid("qs-all-settings"), { timeout: 10000 });
      await page.click(tid("qs-all-settings"));
      return Date.now();
    };
    const opened = (ms) => page.waitForFunction(() => location.pathname === "/settings" && !!document.querySelector("[data-testid='sign-out']"), { timeout: ms, polling: 100 }).then(() => true).catch(() => false);

    let t = await tap("");
    r.check("'All settings' opens Settings", await opened(10000), `${Date.now() - t} ms`);
    r.check("…and the panel is closed there", !(await page.$(tid("quick-settings"))));

    await tap("slow");
    await sleep(700);
    r.check("While Settings is slow the button shows it is working", !!(await page.$(`${tid("qs-all-settings")}[aria-busy=true] .animate-spin`)));
    r.check("…then Settings opens", await opened(10000));

    t = await tap("stuck");
    const ok = await opened(15000);
    r.check("A request that never comes back: Settings still opens, without a reload by hand", ok, `${Date.now() - t} ms`);
    // leaving for another screen while Settings is stuck: the parent is not pulled away from it later
    await tap("stuck");
    await page.click("a[href='/community']");
    await page.waitForFunction(() => location.pathname === "/community", { timeout: 10000, polling: 100 }).catch(() => {});
    await sleep(6000);
    r.check("Going to another screen meanwhile is not undone", new URL(page.url()).pathname === "/community", page.url().replace(BASE, ""));
    r.check("No page errors", page.__errors.length === 0, page.__errors.slice(0, 2).join(" | "));
  } finally {
    await close();
    r.done();
  }
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
