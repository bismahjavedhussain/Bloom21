/**
 * Cut text at large text sizes: every screen, in English and Urdu, at the largest text size on a small phone (and the
 * 112% case the owner reported, 2026-12-13: "Automatic" ran under "Light" in Settings → Display). Fails when any visible
 * text spills out of its box, is clipped by a parent, runs off the screen, has a word split across lines (its box is
 * too narrow), or when an input's placeholder or a select's value is wider than the field. A word of 14+ characters
 * ("(ophthalmologist)") may break: at 140% a small phone's line holds about 16, so breaking is the right fallback.
 *   node tests/e2e/textfit.cjs            140% at 360 px (EN, UR) + 112% at 480 px (EN) + the PC layout: 140% at 1024 px (EN, UR), 100% at 1366 px (UR)
 *   node tests/e2e/textfit.cjs --full     125/140% at 360 and 412 px, 112% at 480 px, 100% at 320 px, EN and UR
 * Deliberate snippets carry data-snippet (the community list's two-line message preview) and are skipped.
 */
const { BASE, DEMO, launchBrowser, userPage, sleep, reporter, scanPage } = require("./helpers.cjs");

const full = process.argv.includes("--full");
const COMBOS = full
  ? [["140", 360], ["125", 360], ["140", 412], ["125", 412], ["112", 480], ["100", 320]].flatMap(([s, w]) => [[s, w, "en"], [s, w, "ur"]])
  : [["140", 360, "en"], ["140", 360, "ur"], ["112", 480, "en"], ["140", 1024, "en"], ["140", 1024, "ur"], ["100", 1366, "ur"]];

async function settle(page) {
  try { await page.waitForNetworkIdle({ idleTime: 500, timeout: 15000 }); } catch { /* streaming pages */ }
  await page.evaluate(() => document.fonts?.ready);
  await sleep(700);
}

(async () => {
  const r = reporter("Text fits at large sizes");
  const { browser, close } = await launchBrowser();
  try {
    const probe = await userPage(browser, DEMO.newMother, { width: 412, height: 900 });
    await probe.page.goto(`${BASE}/community`, { waitUntil: "networkidle2", timeout: 120000 });
    const group = await probe.page.$eval('a[href^="/community/"]', (a) => a.getAttribute("href")).catch(() => null);
    await probe.page.goto(`${BASE}/child`, { waitUntil: "networkidle2", timeout: 120000 });
    const child = await probe.page.$$eval('a[href^="/child/"]', (as) => as.map((a) => a.getAttribute("href")).find((h) => /^\/child\/[^/?]+$/.test(h))).catch(() => null);
    await probe.ctx.close();

    const family = ["/sage", "/community", group, "/child", child, child && `${child}?tab=breathing`, child && `${child}/heart`, child && `${child}?tab=reports`, child && `${child}?tab=appointments`,
      "/child/new", "/doctors", "/emergency", "/settings", "/breathing", "/voice-check", "/privacy", "/delete-account"].filter(Boolean);
    // signed out: also a forgotten PIN and the pages the recovery emails open (lib/recovery.ts)
    const plans = [[DEMO.newMother, family], [null, ["/welcome", "/join", "/forgot-pin", "/reset-pin", "/verify-email"]], [DEMO.admin, ["/admin"]]];

    for (const [size, width, lang] of COMBOS) {
      for (const [phone, paths] of plans) {
        const { ctx, page } = await userPage(browser, phone, { width, height: 860 }, { langs: lang });
        await page.setCookie({ name: "b21_text", value: size, url: BASE });
        for (const p of paths) {
          let issues;
          try {
            await page.goto(`${BASE}${p}`, { waitUntil: "domcontentloaded", timeout: 120000 });
            await settle(page);
            issues = await page.evaluate(scanPage);
            if (p === "/sage") { // the quick settings panel too
              await page.click('[data-testid="account"]');
              await sleep(600);
              issues.push(...(await page.evaluate(scanPage)).map((i) => `quick settings: ${i}`));
              await page.keyboard.press("Escape");
            }
          } catch (e) { issues = [`could not check: ${e.message}`]; }
          const unique = [...new Set(issues)];
          r.check(`${size}% · ${width}px · ${lang} · ${p.replace(/c[a-z0-9]{20,}/, ":id")}: no cut text`, unique.length === 0, unique.slice(0, 4).join(" | ") + (unique.length > 4 ? ` (+${unique.length - 4} more)` : ""));
        }
        await ctx.close();
      }
    }
  } finally {
    await close();
    r.done();
  }
})();
