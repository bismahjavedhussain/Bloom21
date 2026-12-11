/**
 * Languages and layout: only the chosen languages appear (each tagged with its lang); Urdu alone is right-to-left with
 * no Latin in the app's own labels; a Sage answer comes in both chosen languages; nothing scrolls sideways on a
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
const langsIn = (page, sel) => page.$$eval(`${sel} [lang]`, (els) => [...new Set(els.map((e) => e.getAttribute("lang")))].sort());

(async () => {
  const { browser, close } = await launchBrowser();
  const startedAt = new Date();
  const mother = await prisma.user.findUnique({ where: { phone: DEMO.newMother } });
  const hamza = await prisma.child.findFirst({ where: { name: "Hamza" } });
  try {
    // ---------------------------------------------- English + Roman Urdu
    const A = await userPage(browser, DEMO.newMother, { width: 390, height: 844 }, { langs: "en.roman" });
    await go(A.page, "/sage");
    const tabLangs = await langsIn(A.page, tid("tabbar"));
    r.check("With English + Roman Urdu, the tab bar uses exactly those two languages", JSON.stringify(tabLangs) === JSON.stringify(["en", "ur-Latn"]), tabLangs.join(", "));
    const tabs = await A.page.$eval(tid("tabbar"), (e) => e.innerText);
    r.check("…every tab shows both (e.g. Child · Bacha, Doctors · Doctor)", /Child[\s\S]*Bacha/.test(tabs) && /Doctors[\s\S]*Doctor/.test(tabs), tabs.replace(/\s+/g, " "));
    r.check("…and a word that is the same in both is shown once (Sage)", (tabs.match(/\bSage\b/g) || []).length === 1);
    r.check("The page language is the first choice (html lang=en, left-to-right)", (await A.page.evaluate(() => [document.documentElement.lang, document.documentElement.dir].join(" "))) === "en ltr");

    // a Sage answer in both languages
    await A.page.type(tid("sage-input"), QUESTION);
    await A.page.$eval(tid("sage-send"), (b) => b.click());
    const t0 = Date.now();
    const both = await A.page.waitForFunction(() => {
      const a = [...document.querySelectorAll("[data-testid='sage-answer']")].pop();
      return a && a.querySelector("[data-testid='listen-en']") && a.querySelector("[data-testid='listen-roman']") && !a.querySelector("[data-testid='translating']");
    }, { polling: 500, timeout: 240000 }).then(() => true).catch(() => false);
    const ansLangs = both ? await A.page.evaluate(() => {
      const a = [...document.querySelectorAll("[data-testid='sage-answer-text']")].pop();
      return [...new Set([...a.querySelectorAll(".t-block > [lang]")].map((e) => e.getAttribute("lang")))].sort();
    }) : [];
    r.check("Sage answers in both chosen languages, side by side (English, then Roman Urdu)", both && JSON.stringify(ansLangs) === JSON.stringify(["en", "ur-Latn"]), `${((Date.now() - t0) / 1000).toFixed(0)} s · ${ansLangs.join(", ") || "only one language"}`);
    const roman = both ? await A.page.evaluate(() => [...document.querySelectorAll("[data-testid='sage-answer-text'] .t-block > [lang='ur-Latn']")].pop()?.innerText || "") : "";
    r.check("…and the Roman Urdu column has no Urdu script in it", roman.length > 40 && !/[؀-ۿ]/.test(roman), `${roman.length} chars`);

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

    // ---------------------------------------------- 375 px, largest text, two languages: nothing scrolls sideways
    const L = await userPage(browser, DEMO.newMother, { width: 375, height: 812 }, { langs: "en.roman" });
    await L.page.setCookie({ name: "b21_text", value: "140", url: BASE });
    const pages = ["/sage", "/community", "/community/newborn", "/child", `/child/${hamza.id}`, `/child/${hamza.id}?tab=breathing`, `/child/${hamza.id}?tab=reports`,"/child/new", "/doctors", "/settings", "/emergency", "/breathing"];
    const wide = [];
    for (const p of pages) {
      await go(L.page, p);
      const over = await L.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (over > 0) wide.push(`${p} +${over}px`);
    }
    r.check(`At 375 px with the largest text and two languages, none of ${pages.length} screens scrolls sideways`, wide.length === 0, wide.join(", "));
    r.check("The text-size setting scales the whole app (140% → 23.8 px base)", (await L.page.evaluate(() => getComputedStyle(document.documentElement).fontSize)) === "23.8px");

    // ---------------------------------------------- dark mode
    const D = await userPage(browser, DEMO.newMother, { width: 390, height: 844 });
    await D.page.setCookie({ name: "b21_theme", value: "dark", url: BASE });
    await go(D.page, "/sage");
    // The page colour is on <html> (v2: <body> is transparent so the section glow layer shows through): dark #0A1220.
    const dark = await D.page.evaluate(() => [document.documentElement.dataset.theme, getComputedStyle(document.documentElement).backgroundColor]);
    r.check("Dark mode (chosen in Settings) applies before the page paints", dark[0] === "dark" && dark[1] === "rgb(10, 18, 32)", dark.join(" · "));

    const errs = [A, U, L, D].flatMap((x) => x.page.__errors);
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
