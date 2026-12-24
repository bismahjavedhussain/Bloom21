/**
 * A website on a PC, an app on a phone (user, 2026-12-25). The same pages, laid out for the window they are opened in:
 * from 1024px the sections are a menu at the side, pages have columns and sheets are dialogs in the middle; below that,
 * the phone layout with the tab bar at the bottom. Read-only: it opens pages and changes nothing.
 *   node tests/e2e/pc-layout.cjs
 * Text that is cut or runs over at large sizes is checked in textfit.cjs (PC widths included).
 */
const { BASE, DEMO, launchBrowser, userPage, sleep, reporter } = require("./helpers.cjs");

const r = reporter("PC and phone layouts");
const tid = (id) => `[data-testid='${id}']`;
const J = JSON.stringify;
const box = (page, sel) => page.$eval(sel, (e) => { const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), right: Math.round(b.right), bottom: Math.round(b.bottom) }; }).catch(() => null);
const shown = (page, sel) => page.$eval(sel, (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden").catch(() => false);
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const inner = (page) => page.evaluate(() => ({ w: document.documentElement.clientWidth, h: innerHeight }));
const open = async (page, path) => { await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2", timeout: 120000 }); await sleep(600); };
/** The tab links: one under the other (a menu) or one beside the other (a tab bar)? */
const tabs = (page) => page.$$eval("[data-testid^='tab-']", (els) => {
  const b = els.map((e) => e.getBoundingClientRect());
  return { n: b.length, column: b.every((x, i) => !i || x.top >= b[i - 1].bottom - 1), row: b.every((x) => Math.abs(x.top - b[0].top) < 3) };
});

(async () => {
  const { browser, close } = await launchBrowser();
  try {
    const { page } = await userPage(browser, DEMO.newMother, { width: 1366, height: 768 });
    await open(page, "/child");
    const child = await page.$$eval(tid("child-card"), (as) => new URL(as[as.length - 1].href).pathname).catch(() => null);
    await open(page, "/community");
    const group = await page.$eval("[data-testid^='group-']", (a) => new URL(a.href).pathname).catch(() => null);

    // ---------------------------------------------------------------- PC: every page
    const PAGES = [["/sage", "sage"], ["/community", "community"], [group, "community"], ["/child", "child"], [child, "child"], [`${child}?tab=breathing`, "child"], [`${child}?tab=reports`, "child"],
      [`${child}?tab=appointments`, "child"], ["/child/new", "child"], ["/doctors", "doctors"], ["/emergency", null], ["/settings", null], ["/breathing", null], ["/privacy", null], ["/delete-account", null]];
    for (const [path, tab] of PAGES) {
      await open(page, path);
      const v = await inner(page), nav = await box(page, tid("tabbar")), t = await tabs(page), main = await box(page, "#main"), side = await sideways(page);
      const current = tab ? await page.$eval(tid(`tab-${tab}`), (e) => e.getAttribute("aria-current")).catch(() => null) : "page";
      // the bar is see-through until something is under it (a group chat opens at its newest message, so it is solid there)
      const washed = await page.$eval(tid("page-bar"), (e) => e.hasAttribute("data-solid") && window.scrollY < 1).catch(() => false);
      const name = path.replace(/c[a-z0-9]{20,}/, ":id");
      r.check(`PC ${name}: the menu is at the side, top to bottom, and the page fills the rest`,
        !!nav && nav.x === 0 && nav.y === 0 && Math.abs(nav.h - v.h) <= 1 && nav.w >= 200 && nav.w <= 300 && t.n === 4 && t.column && main.x >= nav.right - 1 && main.right >= v.w - 2 && side <= 0 && current === "page" && !washed,
        J({ nav, main, tabs: t, side, current, barSolidAtTop: washed }));
    }
    r.check("The menu has Bloom 21's name at the top and Settings at the end", await shown(page, tid("side-home")) && await shown(page, tid("side-settings")));

    // ---------------------------------------------------------------- PC: columns, dialogs, the message box
    await open(page, "/doctors");
    const appts = await box(page, "section[aria-labelledby='appts-title']"), found = await box(page, tid("doctor-results"));
    r.check("PC Doctors: the hospitals and the family's appointments are side by side", !!appts && !!found && found.right <= appts.x && appts.y < 300, J({ appts, found }));
    const h1 = await box(page, "h1"), acct = await box(page, tid("account"));
    r.check("…and the title shares the row with the language toggle, SOS and the account button", !!h1 && !!acct && h1.y < acct.bottom && h1.right < acct.x, J({ h1, acct }));
    await page.evaluate(() => window.scrollTo(0, 400));
    await sleep(500);
    r.check("…which turn into a solid bar once the page is scrolled", await page.$eval(tid("page-bar"), (e) => e.hasAttribute("data-solid")));

    await open(page, "/emergency");
    const call = await box(page, tid("call-1122"));
    r.check("PC Emergency: the 1122 button is on the first screen", !!call && call.y > 0 && call.bottom < 768, J(call));

    await open(page, "/sage");
    const pill = await box(page, tid("sage-composer"));
    r.check("PC Sage: the message box is at the bottom of the window", !!pill && pill.bottom <= 768 && pill.bottom >= 768 - 24, J(pill));

    await open(page, child);
    await page.$eval(tid("child-share"), (b) => b.click());
    await page.waitForSelector("[role='dialog']", { timeout: 8000 });
    await sleep(500);
    const dlg = await box(page, "[role='dialog']");
    const v = await inner(page);
    r.check("PC: a sheet opens as a dialog in the middle of the window", !!dlg && Math.abs(dlg.x + dlg.w / 2 - v.w / 2) <= 12 && dlg.w <= 640 && dlg.y > 10 && dlg.bottom < v.h - 10, J({ dlg, v }));
    await page.keyboard.press("Escape");
    await sleep(400);
    r.check("…and Esc closes it", !(await page.$("[role='dialog']")));

    // ---------------------------------------------------------------- the same window made narrow, and wide again
    await open(page, "/doctors");
    await page.setViewport({ width: 390, height: 768 });
    await sleep(600);
    const small = await box(page, tid("tabbar")), st = await tabs(page);
    r.check("The same window made narrow: the tab bar at the bottom, no side menu", !!small && small.bottom === 768 && small.w === (await inner(page)).w && st.row && !(await shown(page, tid("side-home"))) && !(await shown(page, tid("side-settings"))) && (await sideways(page)) <= 0, J({ small, st }));
    const pad = await page.evaluate(() => parseFloat(document.documentElement.style.getPropertyValue("--tabbar-h")));
    r.check("…and pages keep room for it", Math.abs(pad - small.h) <= 1, J({ pad, bar: small.h }));
    await page.setViewport({ width: 1366, height: 768 });
    await sleep(600);
    r.check("…made wide again: the side menu is back", (await tabs(page)).column && await shown(page, tid("side-home")));

    // ---------------------------------------------------------------- other window sizes
    for (const [w, h, what] of [[1024, 700, "a small laptop"], [1920, 1080, "a big screen"]]) {
      await page.setViewport({ width: w, height: h });
      for (const path of ["/sage", "/community", child, "/doctors", "/settings"]) {
        await open(page, path);
        const nav = await box(page, tid("tabbar")), t = await tabs(page), side = await sideways(page);
        r.check(`${what} (${w}px) ${path.replace(/c[a-z0-9]{20,}/, ":id")}: side menu, nothing runs off the window`, !!nav && nav.h >= h - 1 && t.column && side <= 0, J({ nav, side }));
      }
    }
    await page.setViewport({ width: 820, height: 1100 });
    await open(page, "/child");
    const tab = await box(page, tid("app-frame")), tbar = await box(page, tid("tabbar"));
    r.check("A tablet: a centred page with the tab bar at the bottom", !!tab && tab.w === 720 && Math.abs(tab.x + tab.w / 2 - (await inner(page)).w / 2) <= 1 && tbar.bottom === 1100 && (await tabs(page)).row, J({ tab, tbar }));
    await page.setViewport({ width: 844, height: 390 });
    await open(page, "/sage");
    r.check("A phone on its side keeps the phone layout", (await tabs(page)).row && !(await shown(page, tid("side-home"))) && (await sideways(page)) <= 0);

    // ---------------------------------------------------------------- Urdu: mirrored
    const ur = await userPage(browser, DEMO.newMother, { width: 1366, height: 768 }, { langs: "ur" });
    for (const path of ["/sage", "/community", child, "/doctors"]) {
      await open(ur.page, path);
      const nav = await box(ur.page, tid("tabbar")), main = await box(ur.page, "#main"), vw = (await inner(ur.page)).w;
      r.check(`PC in Urdu ${path.replace(/c[a-z0-9]{20,}/, ":id")}: the menu is on the right`, !!nav && nav.right === vw && nav.x > vw / 2 && main.right <= nav.x + 1 && (await sideways(ur.page)) <= 0, J({ nav, main }));
    }
    const uo = await box(ur.page, tid("helper-orb"));
    r.check("…and the Sage button in the bottom-left corner", !!uo && uo.x < 40 && uo.bottom > 768 - 40, J(uo));

    // ---------------------------------------------------------------- signed out
    const out = await userPage(browser, null, { width: 1366, height: 768 });
    for (const path of ["/welcome", "/join", "/join?have=1", "/forgot-pin"]) {
      await open(out.page, path);
      const brand = await box(out.page, tid("brand-side")), form = await box(out.page, ".onboarding > main");
      r.check(`PC ${path}: Bloom 21 on one half, the form on the other`, !!brand && !!form && brand.x === 0 && brand.w > 450 && form.x >= brand.right - 1 && form.w > 400 && brand.h >= 768 && (await sideways(out.page)) <= 0, J({ brand, form }));
    }
    await open(out.page, "/emergency");
    r.check("PC /emergency without an account: no menu, 1122 on the first screen", !(await out.page.$(tid("tabbar"))) && ((await box(out.page, tid("call-1122")))?.bottom || 9999) < 768 && (await sideways(out.page)) <= 0);
    await out.page.setViewport({ width: 390, height: 844 });
    await open(out.page, "/join");
    r.check("Phone /join: the form alone", !(await shown(out.page, tid("brand-side"))) && (await sideways(out.page)) <= 0);

    const errs = [page, ur.page, out.page].flatMap((p) => p.__errors || []);
    r.check("No page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
  } finally {
    await close();
    r.done();
  }
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
