/**
 * Languages and layout: only the chosen languages appear (each tagged with its lang); Urdu alone is right-to-left with
 * no Latin in the app's own labels; English or Urdu only (no Roman Urdu); "Translate to English" gives Urdu + English; nothing scrolls sideways on a
 * 375 px phone with the largest text; dark mode and text size take effect.
 *   node tests/e2e/i18n.cjs
 * Signed in as the demo new mother. Deletes only the chat it creates.
 */
const { PrismaClient } = require("@prisma/client");
const { BASE, DEMO, launchBrowser, userPage, sleep, reporter } = require("./helpers.cjs");

const prisma = new PrismaClient();
const r = reporter("Languages & layout");
const QUESTION = "What toys help a 6 month old baby learn? (i18n test)";
const tid = (id) => `[data-testid='${id}']`;
const go = async (page, p) => { await page.goto(`${BASE}${p}`, { waitUntil: "networkidle2", timeout: 120000 }); await sleep(900); };
/** The lang attributes the app's own text uses inside an element. */
// (not the name "Bloom 21" at the top of the PC's side menu: it is written in English in every language)
const langsIn = (page, sel) => page.$$eval(`${sel} [lang]:not([data-testid='side-home'] *)`, (els) => [...new Set(els.map((e) => e.getAttribute("lang")))].sort());

(async () => {
  const { browser, close } = await launchBrowser();
  const startedAt = new Date();
  const mother = await prisma.user.findUnique({ where: { phone: DEMO.newMother } });
  const hamza = await prisma.child.findFirst({ where: { name: "Hamza" } });
  try {
    // ---------------------------------------------- English or Urdu, one at a time (user, 2026-12-11: no Roman Urdu on screen)
    // An older cookie with Roman Urdu first ("roman.en") now means Urdu.
    const A = await userPage(browser, DEMO.newMother, { width: 390, height: 844 }, { langs: "roman.en" });
    await go(A.page, "/sage");
    const tabLangs = await langsIn(A.page, tid("tabbar"));
    r.check("An old Roman-Urdu choice shows the app in Urdu: the tab bar is in Urdu only", JSON.stringify(tabLangs) === JSON.stringify(["ur"]), tabLangs.join(", "));
    r.check("…and the page is right-to-left (html lang=ur)", (await A.page.evaluate(() => [document.documentElement.lang, document.documentElement.dir].join(" "))) === "ur rtl");
    r.check("No Roman Urdu anywhere on the screen", (await A.page.$$("[lang='ur-Latn']")).length === 0);
    r.check("The header switch offers EN and اردو only", JSON.stringify(await A.page.$$eval("[data-testid='lang-toggle'] button", (b) => b.map((x) => x.dataset.testid))) === JSON.stringify(["lang-en", "lang-ur"]));

    // Sage, Urdu family: "Translate to English" on → the answer in Urdu with its English translation beside it
    await A.page.$eval(tid("sage-translate-en"), (b) => b.click());
    await A.page.type(tid("sage-input"), QUESTION);
    await A.page.$eval(tid("sage-send"), (b) => b.click());
    const t0 = Date.now();
    const both = await A.page.waitForFunction(() => {
      const a = [...document.querySelectorAll("[data-testid='sage-answer']")].pop();
      return a && a.querySelector("[data-testid='listen-ur']") && a.querySelector("[data-testid='listen-en']") && !a.querySelector("[data-testid='translating']");
    }, { polling: 500, timeout: 240000 }).then(() => true).catch(() => false);
    const ansLangs = both ? await A.page.evaluate(() => {
      const a = [...document.querySelectorAll("[data-testid='sage-answer-text']")].pop();
      return [...new Set([...a.querySelectorAll(".t-block > [lang]")].map((e) => e.getAttribute("lang")))].sort();
    }) : [];
    r.check("'Translate to English' on: Sage answers in Urdu with the English beside it", both && JSON.stringify(ansLangs) === JSON.stringify(["en", "ur"]), `${((Date.now() - t0) / 1000).toFixed(0)} s · ${ansLangs.join(", ") || "only one language"}`);
    const english = both ? await A.page.evaluate(() => [...document.querySelectorAll("[data-testid='sage-answer-text'] .t-block > [lang='en']")].pop()?.innerText || "") : "";
    r.check("…and the English part has no Urdu script in it", english.length > 40 && !/[؀-ۿ]/.test(english), `${english.length} chars`);
    // An English family: no translate switch at all
    const E = await userPage(browser, DEMO.newMother, { width: 390, height: 844 }, { langs: "en" });
    await go(E.page, "/sage");
    r.check("English family: no 'Translate to English' switch, English only", !(await E.page.$(tid("sage-translate-en"))) && JSON.stringify(await langsIn(E.page, tid("tabbar"))) === JSON.stringify(["en"]));

    // ---------------------------------------------- Urdu only
    const U = await userPage(browser, DEMO.newMother, { width: 390, height: 844 }, { langs: "ur" });
    for (const p of ["/sage", "/community", "/child", "/doctors", "/settings"]) {
      await go(U.page, p);
      const dir = await U.page.evaluate(() => [document.documentElement.lang, document.documentElement.dir].join(" "));
      // The app's own labels: tab bar, header buttons and the page title (names of people and hospitals are excluded)
      const latin = await U.page.evaluate(() => {
        const parts = [document.querySelector("[data-testid='tabbar']"), document.querySelector("[data-testid='sos']"), document.querySelector("h1")];
        return parts.map((e) => (e ? e.innerText : "")).join(" ").match(/[A-Za-z]+/g) || [];
      });
      r.check(`Urdu only: ${p} is right-to-left with no Latin in its tabs, buttons or title`, dir === "ur rtl" && latin.length === 0, `${dir}${latin.length ? ` · Latin: ${latin.join(" ")}` : ""}`);
    }

    // ---------------------------------------------- 375 px, largest text, Urdu (the longest lines): nothing scrolls sideways
    const L = await userPage(browser, DEMO.newMother, { width: 375, height: 812 }, { langs: "ur" });
    await L.page.setCookie({ name: "b21_text", value: "140", url: BASE });
    const pages = ["/sage", "/community", "/community/newborn", "/child", `/child/${hamza.id}`, `/child/${hamza.id}?tab=breathing`, `/child/${hamza.id}?tab=reports`,"/child/new", "/doctors", "/settings", "/emergency", "/breathing"];
    const wide = [];
    for (const p of pages) {
      await go(L.page, p);
      const over = await L.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (over > 0) wide.push(`${p} +${over}px`);
    }
    r.check(`At 375 px with the largest text in Urdu, none of ${pages.length} screens scrolls sideways`, wide.length === 0, wide.join(", "));
    r.check("The text-size setting scales the whole app (140% → 23.8 px base)", (await L.page.evaluate(() => getComputedStyle(document.documentElement).fontSize)) === "23.8px");

    // ---------------------------------------------- light by default (user, 2026-12-11), even when the phone is dark
    const N = await userPage(browser, null, { width: 390, height: 844 }, { langs: null });
    await N.page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
    await go(N.page, "/welcome");
    const fresh = await N.page.evaluate(() => [document.documentElement.dataset.theme || "(none)", getComputedStyle(document.documentElement).backgroundColor]);
    r.check("A first visit is in light mode, even when the phone is set to dark", fresh[0] === "light" && fresh[1] !== "rgb(10, 18, 32)", fresh.join(" · "));
    await N.ctx.close();

    // ---------------------------------------------- dark mode
    const D = await userPage(browser, DEMO.newMother, { width: 390, height: 844 });
    await D.page.setCookie({ name: "b21_theme", value: "dark", url: BASE });
    await go(D.page, "/sage");
    // The page colour is on <html> (v2: <body> is transparent so the section glow layer shows through): dark #0A1220.
    const dark = await D.page.evaluate(() => [document.documentElement.dataset.theme, getComputedStyle(document.documentElement).backgroundColor]);
    r.check("Dark mode (chosen in Settings) applies before the page paints", dark[0] === "dark" && dark[1] === "rgb(10, 18, 32)", dark.join(" · "));

    const errs = [A, E, U, L, D].flatMap((x) => x.page.__errors);
    r.check("No page errors", errs.length === 0, errs.slice(0, 2).join(" | "));
  } finally {
    if (mother) {
      const convs = await prisma.conversation.findMany({ where: { userId: mother.id, createdAt: { gte: startedAt }, messages: { some: { role: "user", content: { contains: "(i18n test)" } } } }, select: { id: true } });
      const del = await prisma.conversation.deleteMany({ where: { id: { in: convs.map((c) => c.id) } } });
      console.log(`(cleaned up ${del.count} test conversation)`);
    }
    await prisma.$disconnect();
    await close();
    r.done();
  }
})().catch((e) => { console.error("TEST CRASHED:", e); process.exit(1); });
